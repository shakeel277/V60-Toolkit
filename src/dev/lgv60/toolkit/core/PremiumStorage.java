package dev.lgv60.toolkit.core;

import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.IOException;
import java.security.MessageDigest;
import java.util.*;
import org.json.JSONArray;
import org.json.JSONObject;

/** Bounded read-only scan of one user-selected storage folder. No deletes, writes, path-following or network. */
public final class PremiumStorage {
    static final long MiB = 1024L * 1024L;
    private static final long LARGE = 100 * MiB;
    private static final long OLD = 30L * 24 * 60 * 60 * 1000;
    private static final int MAX_ENTRIES = 5000;
    private static final int MAX_DEPTH = 10;
    private static final int MAX_GROUPS = 30;
    private static final int MAX_PATHS = 12;
    private static final int MAX_ROWS = 40;
    private static final long MAX_HASH_BYTES = 256 * MiB;
    private static final long MAX_HASH_FILE = 128 * MiB;
    private static final int MAX_HASH_FILES = 100;
    private static final long TIME_NS = 12L * 1000 * 1000 * 1000;

    private PremiumStorage() {}

    static class Item {
        final File file;
        final String path;
        final long size, time;
        Item(File f, String root) {
            file = f;
            path = f.getAbsolutePath().substring(root.length() + 1);
            size = f.length();
            time = f.lastModified();
        }
        JSONObject json() throws Exception { return new JSONObject().put("path", path).put("size", size).put("time", time); }
    }

    static class Dir {
        final File file;
        final int depth;
        Dir(File f, int d) { file = f; depth = d; }
    }

    private static JSONObject sampleFile(String path, long size, long time) throws Exception {
        return new JSONObject().put("path", path).put("size", size).put("time", time);
    }

    /** Explicit examples on side-by-side APK. No filesystem access. */
    public static JSONObject sample(String scope) throws Exception {
        validateScope(scope);
        long time = 1700000000000L;
        JSONArray large = new JSONArray().put(sampleFile("Sample-video.bin", 380 * MiB, time))
            .put(sampleFile("Sample-ROM.zip", 210 * MiB, time));
        JSONArray confirmed = new JSONArray().put(new JSONObject().put("size", 12 * MiB)
            .put("paths", new JSONArray().put("Sample-copy-one.bin").put("Sample-copy-two.bin")).put("count", 2));
        JSONArray potential = new JSONArray().put(new JSONObject().put("size", 210 * MiB)
            .put("paths", new JSONArray().put("Sample-ROM.zip").put("Sample-ROM-copy.zip")).put("count", 2));
        JSONArray old = new JSONArray();
        if ("backups".equals(scope)) old.put(new JSONObject().put("path", "Sample-Backup-2024")
            .put("time", time).put("kind", "folder"));
        return new JSONObject().put("sample", true).put("scope", scope).put("accessible", true)
            .put("scanned", 7).put("bytes", 824 * MiB).put("partial", false).put("hashPartial", true)
            .put("large", large).put("largeCount", large.length()).put("duplicates", confirmed)
            .put("duplicateCount", confirmed.length()).put("candidates", potential).put("candidateCount", potential.length())
            .put("oldBackups", old).put("oldCount", old.length()).put("hashBytes", 24 * MiB);
    }

    private static void validateScope(String scope) {
        if (!"downloads".equals(scope) && !"backups".equals(scope)) throw new IllegalArgumentException("Invalid scan scope");
    }

    /** No hidden folders or symlinks, and no traversal outside canonical root. */
    private static boolean safe(File f, String rootPath) throws IOException {
        String absolute = f.getAbsolutePath();
        return absolute.startsWith(rootPath + File.separator) &&
            f.getCanonicalPath().equals(absolute) && !f.getName().startsWith(".");
    }

    private static String rel(File f, String root) { return f.getAbsolutePath().substring(root.length() + 1); }
    private static boolean backupFile(String path) {
        String n = path.toLowerCase(Locale.ROOT);
        return n.endsWith(".v60app") || n.endsWith(".v60data") || n.endsWith(".v60safe");
    }
    private static boolean timeReached(long start) { return System.nanoTime() - start > TIME_NS; }

    public static JSONObject scan(File requested, String scope) throws Exception {
        validateScope(scope);
        return scan(requested, scope, System.currentTimeMillis(), MAX_HASH_BYTES, MAX_HASH_FILE);
    }
    // Package-private limit seam for repeatable JVM tests. Actual caller cannot specify a path or limits.
    static JSONObject scan(File requested, String scope, long now, long hashBudget, long maxHashFile) throws Exception {
        validateScope(scope);
        final File root = requested.getCanonicalFile();
        final String rootPath = root.getAbsolutePath();
        final long begin = System.nanoTime();
        boolean accessible = root.isDirectory() && root.canRead();
        boolean partial = !accessible, hashPartial = false;
        int entries = 0, scanned = 0;
        long bytes = 0;
        List<Item> big = new ArrayList<Item>();
        List<JSONObject> old = new ArrayList<JSONObject>();
        Map<Long, List<Item>> sizes = new HashMap<Long, List<Item>>();
        ArrayDeque<Dir> dirs = new ArrayDeque<Dir>();
        if (accessible) dirs.add(new Dir(root, 0));
        outer: while (!dirs.isEmpty()) {
            if (timeReached(begin) || entries >= MAX_ENTRIES) { partial = true; break; }
            Dir dir = dirs.removeFirst();
            File[] children;
            try { children = dir.file.listFiles(); } catch (RuntimeException ex) { children = null; }
            if (children == null) { partial = true; continue; }
            for (File f : children) {
                if (++entries > MAX_ENTRIES || timeReached(begin)) { partial = true; break outer; }
                try {
                    if (!safe(f, rootPath)) {
                        if (!f.getName().startsWith(".")) partial = true;
                        continue;
                    }
                    if (f.isDirectory()) {
                        if (dir.depth >= MAX_DEPTH) { partial = true; continue; }
                        // Recognize old partition backups without reading backup.json (it can carry private data).
                        if ("backups".equals(scope) && dir.depth == 0) {
                            File marker = new File(f, "backup.json");
                            if (safe(marker, rootPath) && marker.isFile() && marker.lastModified() > 0
                                    && marker.lastModified() < now - OLD) {
                                old.add(new JSONObject().put("path", rel(f, rootPath)).put("kind", "folder").put("time", marker.lastModified()));
                            }
                        }
                        dirs.addLast(new Dir(f, dir.depth + 1));
                    } else if (f.isFile() && f.canRead()) {
                        Item item = new Item(f, rootPath);
                        if (item.path.length() > 512 || item.size < 0) { partial = true; continue; }
                        scanned++;
                        bytes = Long.MAX_VALUE - bytes < item.size ? Long.MAX_VALUE : bytes + item.size;
                        if (item.size >= LARGE) big.add(item);
                        // Empty files are not counted as meaningful duplicates.
                        if (item.size > 0) {
                            List<Item> group = sizes.get(item.size);
                            if (group == null) { group = new ArrayList<Item>(); sizes.put(item.size, group); }
                            group.add(item);
                        }
                        if ("backups".equals(scope) && backupFile(item.path) && item.time > 0 && item.time < now - OLD) {
                            old.add(item.json().put("kind", "file"));
                        }
                    } else partial = true;
                } catch (IOException ex) { partial = true; }
                catch (SecurityException ex) { partial = true; }
            }
        }
        Collections.sort(big, new Comparator<Item>() {
            @Override public int compare(Item a, Item b) { return Long.compare(b.size, a.size); }
        });
        Collections.sort(old, new Comparator<JSONObject>() {
            @Override public int compare(JSONObject a, JSONObject b) { return Long.compare(a.optLong("time"), b.optLong("time")); }
        });
        JSONArray large = new JSONArray(), oldBackups = new JSONArray();
        for (Item x : big) { if (large.length() >= MAX_ROWS) break; large.put(x.json()); }
        for (JSONObject x : old) { if (oldBackups.length() >= MAX_ROWS) break; oldBackups.put(x); }

        // Group by size first; verify duplicates only by complete content SHA-256 over stable files.
        // Oversize/unreadable/budget-limited groups remain same-size candidates, never verified duplicates.
        ArrayList<Long> ordered = new ArrayList<Long>(sizes.keySet());
        Collections.sort(ordered);
        JSONArray duplicates = new JSONArray(), candidates = new JSONArray();
        int duplicateCount = 0, candidateCount = 0, hashFiles = 0;
        long hashBytes = 0;
        for (Long size : ordered) {
            List<Item> same = sizes.get(size);
            if (same.size() < 2) continue;
            Map<String, List<Item>> matches = new HashMap<String, List<Item>>();
            boolean incomplete = false;
            for (Item item : same) {
                if (size > maxHashFile || size > hashBudget - hashBytes || hashFiles >= MAX_HASH_FILES || timeReached(begin)) {
                    incomplete = true; continue;
                }
                hashFiles++;
                // Charge the full expected bytes to the budget even if reading fails halfway.
                hashBytes += size;
                try {
                    String hash = digest(item, rootPath, begin);
                    List<Item> equal = matches.get(hash);
                    if (equal == null) { equal = new ArrayList<Item>(); matches.put(hash, equal); }
                    equal.add(item);
                } catch (IOException ex) { incomplete = true; }
                catch (SecurityException ex) { incomplete = true; }
            }
            for (List<Item> group : matches.values()) if (group.size() > 1) {
                duplicateCount++;
                if (duplicates.length() < MAX_GROUPS) duplicates.put(groupJson(size, group));
            }
            if (incomplete) {
                hashPartial = true; candidateCount++;
                if (candidates.length() < MAX_GROUPS) candidates.put(groupJson(size, same));
            }
        }
        return new JSONObject().put("sample", false).put("scope", scope).put("accessible", accessible)
            .put("scanned", scanned).put("bytes", bytes).put("partial", partial)
            .put("hashPartial", hashPartial).put("large", large).put("largeCount", big.size())
            .put("duplicates", duplicates).put("duplicateCount", duplicateCount)
            .put("candidates", candidates).put("candidateCount", candidateCount)
            .put("oldBackups", oldBackups).put("oldCount", old.size()).put("hashBytes", hashBytes);
    }

    private static JSONObject groupJson(long size, List<Item> group) throws Exception {
        JSONArray paths = new JSONArray();
        for (Item item : group) { if (paths.length() >= MAX_PATHS) break; paths.put(item.path); }
        return new JSONObject().put("size", size).put("count", group.size()).put("paths", paths);
    }

    private static String digest(Item item, String root, long begin) throws Exception {
        File f = item.file;
        if (!safe(f, root) || !f.isFile() || f.length() != item.size || f.lastModified() != item.time)
            throw new IOException("File changed");
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        byte[] b = new byte[64 * 1024];
        long nRead = 0;
        try (InputStream in = new FileInputStream(f)) {
            int n;
            while ((n = in.read(b)) != -1) {
                if (timeReached(begin) || nRead + n > item.size) throw new IOException("Scan limit");
                md.update(b, 0, n); nRead += n;
            }
        }
        if (nRead != item.size || !safe(f, root) || f.length() != item.size || f.lastModified() != item.time)
            throw new IOException("File changed");
        StringBuilder out = new StringBuilder();
        for (byte b0 : md.digest()) out.append(String.format(Locale.ROOT, "%02x", b0 & 255));
        return out.toString();
    }
}
