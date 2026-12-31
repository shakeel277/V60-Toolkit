package dev.lgv60.toolkit.core;

import java.io.BufferedOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.security.MessageDigest;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Saves partitions to a folder, and checks and packs saved backups. */
public final class Backup {
    public static final String INFO = "backup.json";
    private static final long SPARE = 64L * 1024 * 1024;

    private Backup() {}

    /** Reads every partition once, writes it, then reads the saved file again to prove it matches. */
    public static JSONObject save(Shell sh, Phone ph, List<Part> parts, File dir, long now, String kind, Job job) throws IOException, JSONException {
        long total = 0;
        for (Part p : parts) total += p.size;
        if (!dir.isDirectory() && !dir.mkdirs()) throw new Fail("E_FOLDER", dir.getPath());
        if (dir.getUsableSpace() < total + SPARE) throw new Fail("E_SPACE", Long.toString(total + SPARE));

        JSONArray saved = new JSONArray();
        JSONArray failed = new JSONArray();
        StringBuilder sums = new StringBuilder();
        long before = 0;
        for (int i = 0; i < parts.size(); i++) {
            Part p = parts.get(i);
            job.check();
            job.emit("part_start", "name", p.name, "dev", p.dev, "index", i, "count", parts.size());
            try {
                JSONObject one = saveOne(sh, p, dir, before, total, job);
                saved.put(one);
                sums.append(one.getString("sha256")).append("  ").append(one.getString("file")).append('\n');
                job.emit("part_ok", "name", p.name, "dev", p.dev, "blank", one.getBoolean("blank"));
            } catch (Fail f) {
                if (f.code.equals("E_CANCELLED") || f.code.equals("E_WRITE")) throw f;
                failed.put(p.name);
                job.emit("part_fail", "name", p.name, "dev", p.dev, "code", f.code);
            }
            before += p.size;
        }
        JSONObject info = new JSONObject()
            .put("format", 1).put("kind", kind).put("time", now)
            .put("model", ph.model).put("device", ph.device).put("android", ph.release).put("slot", ph.slot)
            .put("chipId", ph.chipId).put("serialId", ph.serialId)
            .put("parts", saved).put("failed", failed);
        Io.writeText(new File(dir, "SHA256SUMS.txt"), sums.toString());
        Io.writeText(new File(dir, INFO), info.toString(1));
        if (saved.length() == 0) throw new Fail("E_NOTHING_SAVED");
        return info;
    }

    private static JSONObject saveOne(Shell sh, Part p, File dir, long before, long total, Job job) throws IOException, JSONException {
        if (p.size <= 0) throw new Fail("E_READ", p.name);
        String fileName = p.name.replaceAll("[^A-Za-z0-9._-]", "_") + ".img";
        File out = new File(dir, fileName);
        if (out.exists()) out = new File(dir, fileName = p.name.replaceAll("[^A-Za-z0-9._-]", "_") + "_" + p.dev + ".img");
        File tmp = new File(dir, fileName + ".part");
        MessageDigest m = Io.sha();
        boolean blank = true;
        long done = 0;
        Shell.Proc proc = sh.start("dd if=" + Phone.path(p) + " bs=1048576 2>/dev/null");
        boolean ok = false;
        try {
            InputStream in = proc.out();
            FileOutputStream o = new FileOutputStream(tmp);
            try {
                byte[] b = new byte[Io.BUF];
                int first = -1, n;
                long shown = 0;
                while ((n = in.read(b)) > 0) {
                    job.check();
                    if (first < 0) first = b[0];
                    if (blank) for (int i = 0; i < n; i++) if (b[i] != (byte) first) { blank = false; break; }
                    m.update(b, 0, n);
                    try { o.write(b, 0, n); } catch (IOException e) { throw new Fail("E_WRITE", p.name); }
                    done += n;
                    if (done - shown >= 1 << 20 || done == p.size) {
                        shown = done;
                        job.emit("bytes", "name", p.name, "dev", p.dev, "done", done, "size", p.size, "all", before + done, "total", total);
                    }
                }
                o.getFD().sync();
            } finally { Io.close(o); }
            if (done != p.size) throw new Fail(done == 0 ? "E_READ" : "E_SHORT", p.name);
            String sha = Io.hex(m.digest());
            job.emit("part_check", "name", p.name, "dev", p.dev);
            if (!sha.equals(Io.shaOf(tmp, job))) throw new Fail("E_VERIFY", p.name);
            if (!tmp.renameTo(out)) throw new Fail("E_WRITE", p.name);
            ok = true;
            return new JSONObject().put("name", p.name).put("file", fileName).put("dev", p.dev).put("lun", p.lun)
                .put("size", p.size).put("sha256", sha).put("blank", blank);
        } finally {
            proc.kill();
            if (!ok) tmp.delete();
        }
    }

    public static JSONObject info(File dir) throws IOException, JSONException {
        File f = new File(dir, INFO);
        if (!f.isFile()) throw new Fail("E_NO_INFO", dir.getName());
        return new JSONObject(Io.readText(f));
    }

    /** Hashes every file in a backup again. Returns the names that no longer match. */
    public static JSONArray verify(File dir, Job job) throws IOException, JSONException {
        JSONArray parts = info(dir).getJSONArray("parts");
        JSONArray bad = new JSONArray();
        for (int i = 0; i < parts.length(); i++) {
            JSONObject o = parts.getJSONObject(i);
            job.check();
            job.emit("part_start", "name", o.getString("name"), "dev", o.optString("dev"), "index", i, "count", parts.length());
            boolean ok = good(dir, o, job);
            if (!ok) bad.put(o.getString("name"));
            job.emit(ok ? "part_ok" : "part_fail", "name", o.getString("name"), "dev", o.optString("dev"), "code", "E_VERIFY", "blank", false);
        }
        return bad;
    }

    static File fileOf(File dir, JSONObject o) throws JSONException, Fail {
        String n = o.getString("file");
        if (!n.matches("[A-Za-z0-9._-]+") || n.startsWith(".")) throw new Fail("E_NO_INFO", n);
        return new File(dir, n);
    }

    static boolean good(File dir, JSONObject o, Job job) throws IOException, JSONException {
        File f = fileOf(dir, o);
        return f.isFile() && f.length() == o.getLong("size") && Io.shaOf(f, job).equals(o.getString("sha256"));
    }

    public static File zip(File dir, Job job) throws IOException, JSONException {
        info(dir);
        File out = new File(dir.getParentFile(), dir.getName() + ".zip");
        File tmp = new File(out.getPath() + ".part");
        File[] files = dir.listFiles();
        if (files == null) throw new Fail("E_FOLDER", dir.getName());
        long total = 0, done = 0;
        for (File f : files) total += f.length();
        if (dir.getUsableSpace() < total + SPARE) throw new Fail("E_SPACE", Long.toString(total + SPARE));
        boolean ok = false;
        ZipOutputStream z = new ZipOutputStream(new BufferedOutputStream(new FileOutputStream(tmp), Io.BUF));
        try {
            z.setLevel(3);
            byte[] b = new byte[Io.BUF];
            for (File f : files) {
                if (!f.isFile() || f.getName().endsWith(".part")) continue;
                z.putNextEntry(new ZipEntry(dir.getName() + "/" + f.getName()));
                FileInputStream in = new FileInputStream(f);
                try {
                    int n;
                    while ((n = in.read(b)) > 0) {
                        job.check();
                        z.write(b, 0, n);
                        done += n;
                        job.emit("bytes", "name", f.getName(), "dev", "", "done", 0L, "size", 0L, "all", done, "total", total);
                    }
                } finally { Io.close(in); }
                z.closeEntry();
            }
            z.close();
            out.delete();
            if (!tmp.renameTo(out)) throw new Fail("E_WRITE", out.getName());
            ok = true;
            return out;
        } finally {
            if (!ok) { try { z.close(); } catch (IOException ignored) { } tmp.delete(); }
        }
    }

    /** True when the backup was made on this very phone. */
    public static boolean samePhone(JSONObject info, Phone ph) {
        String c = info.optString("chipId"), s = info.optString("serialId");
        if (!c.isEmpty() && !ph.chipId.isEmpty()) return c.equals(ph.chipId);
        return !s.isEmpty() && s.equals(ph.serialId);
    }
}
