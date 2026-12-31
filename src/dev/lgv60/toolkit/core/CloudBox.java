package dev.lgv60.toolkit.core;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

/** Turns a saved backup into one locked file for Google Drive or any other place, and back again. */
public final class CloudBox {
    public static final String EXT = ".v60safe";

    private CloudBox() {}

    /** what is a partition backup folder, or one app backup file. */
    public static void send(File what, OutputStream to, Safe.Key key, Job job) throws IOException {
        File[] files = what.isDirectory() ? what.listFiles() : new File[] {what};
        if (files == null) throw new Fail("E_FOLDER", what.getName());
        String top = what.isDirectory() ? what.getName() + "/" : "Apps/";
        long total = 0, done = 0;
        for (File f : files) if (f.isFile()) total += f.length();
        ZipOutputStream z = new ZipOutputStream(Safe.lock(to, key));
        z.setLevel(what.isDirectory() ? 3 : 0);
        byte[] b = new byte[Io.BUF];
        for (File f : files) {
            if (!f.isFile() || f.getName().endsWith(".part")) continue;
            z.putNextEntry(new ZipEntry(top + f.getName()));
            FileInputStream in = new FileInputStream(f);
            try {
                int n;
                while ((n = in.read(b)) > 0) {
                    job.check();
                    try { z.write(b, 0, n); } catch (IOException e) { throw new Fail("E_CLOUD_WRITE"); }
                    done += n;
                    job.emit("bytes", "name", f.getName(), "dev", "", "done", done, "size", total, "all", done, "total", total);
                }
            } finally { Io.close(in); }
            z.closeEntry();
        }
        try { z.close(); } catch (IOException e) { throw new Fail("E_CLOUD_WRITE"); }
    }

    /** Unlocks a file made by send() into root. Returns the folder or app file it created. */
    public static File get(InputStream from, Safe.Key key, String password, File root, long size, Job job) throws IOException {
        InputStream safe = Safe.open(from, key, password);
        ZipInputStream z = new ZipInputStream(safe);
        File work = new File(root, ".v60get");
        wipe(work);
        if (!work.mkdirs()) throw new Fail("E_FOLDER", root.getName());
        try {
            byte[] b = new byte[Io.BUF];
            long done = 0;
            String top = null;
            int count = 0;
            ZipEntry e;
            while ((e = z.getNextEntry()) != null) {
                String[] p = e.getName().split("/");
                if (p.length != 2 || !p[0].matches("[A-Za-z0-9 ._-]{1,80}") || p[0].startsWith(".") || p[1].isEmpty() || p[1].startsWith(".") || p[1].contains("\0") || top != null && !top.equals(p[0])) throw new Fail("E_NOT_SAFE");
                top = p[0];
                FileOutputStream o = new FileOutputStream(new File(work, p[1]));
                try {
                    int n;
                    while ((n = z.read(b)) > 0) {
                        job.check();
                        try { o.write(b, 0, n); } catch (IOException x) { throw new Fail("E_WRITE", p[1]); }
                        done += n;
                        job.emit("bytes", "name", p[1], "dev", "", "done", done, "size", Math.max(done, size), "all", done, "total", Math.max(done, size));
                    }
                } finally { Io.close(o); }
                count++;
            }
            // Read to the very end: only then is it certain that nothing was cut off.
            while (safe.read(b) > 0) { }
            if (count == 0) throw new Fail("E_NOT_SAFE");
            if (top.equals("Apps")) {
                File one = work.listFiles()[0], dir = new File(root, "Apps");
                String ext = one.getName().endsWith(AppPack.EXT) ? AppPack.EXT : one.getName().endsWith(DataPack.EXT) ? DataPack.EXT : null;
                if (ext == null) throw new Fail("E_NOT_SAFE");
                if (!dir.isDirectory() && !dir.mkdirs()) throw new Fail("E_FOLDER", "Apps");
                File to = free(dir, one.getName().substring(0, one.getName().length() - ext.length()), ext);
                if (!one.renameTo(to)) throw new Fail("E_WRITE", to.getName());
                return to;
            }
            File to = free(root, top, "");
            if (!work.renameTo(to)) throw new Fail("E_WRITE", to.getName());
            return to;
        } catch (java.util.zip.ZipException e) { throw new Fail("E_SAFE_DAMAGED");
        } finally { wipe(work); }
    }

    static File free(File dir, String name, String ext) {
        File f = new File(dir, name + ext);
        for (int i = 2; f.exists(); i++) f = new File(dir, name + "-" + i + ext);
        return f;
    }

    private static void wipe(File d) {
        File[] f = d.listFiles();
        if (f != null) for (File x : f) x.delete();
        d.delete();
    }
}
