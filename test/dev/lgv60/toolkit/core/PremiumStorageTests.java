package dev.lgv60.toolkit.core;

import java.io.*;
import java.nio.file.*;
import org.json.*;

public final class PremiumStorageTests {
    private static int checks;
    private static void ok(boolean v, String what) { if (!v) throw new AssertionError(what); checks++; }
    private static void put(File f, String text) throws Exception {
        try (Writer w = new FileWriter(f)) { w.write(text); }
    }
    private static void sparse(File f, long length) throws Exception {
        try (RandomAccessFile out = new RandomAccessFile(f, "rw")) { out.setLength(length); }
    }
    private static void clean(Path p) throws Exception {
        if (!Files.exists(p, LinkOption.NOFOLLOW_LINKS)) return;
        if (Files.isDirectory(p, LinkOption.NOFOLLOW_LINKS)) {
            try (DirectoryStream<Path> children = Files.newDirectoryStream(p)) {
                for (Path q : children) clean(q);
            }
        }
        Files.deleteIfExists(p);
    }
    public static void main(String[] args) throws Exception {
        Path temp = Files.createTempDirectory("premium-storage-tests");
        try {
            File root = new File(temp.toFile(), "V60-Backup");
            ok(root.mkdir(), "sample root");
            File a = new File(root, "a.bin"), b = new File(root, "b.bin"), x = new File(root, "different.bin");
            put(a, "same"); put(b, "same"); put(x, "diff");
            File large = new File(root, "large.zip"), other = new File(root, "large-copy.zip");
            sparse(large, 180 * PremiumStorage.MiB); sparse(other, 180 * PremiumStorage.MiB);
            File dir = new File(root, "backup-old"); ok(dir.mkdir(), "old backup");
            File marker = new File(dir, "backup.json"); put(marker, "PRIVATE MARKER CONTENT");
            File old = new File(root, "archive.v60app"); put(old, "sample APK backup");
            long now = System.currentTimeMillis(), past = now - 40L * 24 * 60 * 60 * 1000;
            ok(marker.setLastModified(past) && old.setLastModified(past), "old timestamp fixtures");
            File hidden = new File(root, ".hidden-file"); put(hidden, "never indexed");
            File outside = new File(temp.toFile(), "outside-secret"); put(outside, "outside");
            Files.createSymbolicLink(new File(root, "link-outside").toPath(), outside.toPath());
            JSONObject r = PremiumStorage.scan(root, "backups", now, 64, 16);
            ok(r.getBoolean("accessible") && !r.getBoolean("sample"), "real selected root");
            ok(r.getInt("largeCount") == 2, "large files detected");
            ok(r.getInt("duplicateCount") == 1, "actual SHA-256 group");
            JSONArray dup = r.getJSONArray("duplicates").getJSONObject(0).getJSONArray("paths");
            ok(dup.length() == 2 && dup.toString().contains("a.bin") && dup.toString().contains("b.bin") && !dup.toString().contains("different.bin"), "same-size different content excluded");
            ok(r.getBoolean("hashPartial") && r.getInt("candidateCount") == 1, "large same-size files remain unverified");
            ok(r.getJSONArray("candidates").getJSONObject(0).getJSONArray("paths").toString().contains("large-copy.zip"), "bounded candidate paths");
            ok(r.getInt("oldCount") == 2 && r.getJSONArray("oldBackups").toString().contains("backup-old"), "old marker and backup file recognized");
            String json = r.toString();
            ok(!json.contains(root.getAbsolutePath()) && !json.contains("outside-secret") && !json.contains(".hidden-file") && !json.contains("PRIVATE MARKER CONTENT"), "relative paths only and exclusions");
            ok(a.exists() && b.exists() && x.exists() && old.exists() && large.exists() && outside.exists() && Files.isSymbolicLink(new File(root, "link-outside").toPath()), "scan never removes files");
            JSONObject limited = PremiumStorage.scan(root, "downloads", now, 0, 16);
            ok(limited.getInt("duplicateCount") == 0 && limited.getBoolean("hashPartial") && limited.getInt("candidateCount") == 2, "zero budget never claims verified duplicates");
            ok(limited.getInt("oldCount") == 0, "backup age shown only in backup scope");
            ok(!PremiumStorage.scan(new File(temp.toFile(), "missing"), "downloads").getBoolean("accessible"), "missing folder honest");
            ok(PremiumStorage.sample("downloads").getBoolean("sample"), "preview is explicit sample");
            boolean rejected = false; try { PremiumStorage.sample("../anything"); } catch (IllegalArgumentException e) { rejected = true; }
            ok(rejected, "invalid scope rejected");
            System.out.println("Premium storage scan: " + checks + " checks passed");
        } finally { clean(temp); }
    }
}
