package dev.lgv60.toolkit.core;

import java.io.BufferedReader;
import java.io.File;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Writes partitions. Every write is checked by reading the partition back. */
public final class Flash {
    private Flash() {}

    /** Refuses a file that does not belong on the partition. */
    public static void fits(Src src, FileKind kind, Part p) throws Fail {
        if (!Phone.flashable(p)) throw new Fail("E_NOT_ALLOWED", p.name);
        if (kind.kind.equals(FileKind.SPARSE)) throw new Fail("E_SPARSE", src.name);
        if (!kind.kind.equals(FileKind.wanted(p))) throw new Fail("E_WRONG_IMAGE", p.name);
        if (src.size > p.size) throw new Fail("E_TOO_BIG", p.name);
    }

    /**
     * Flashes one image to one or more partitions. With a backup folder, the old contents are saved
     * first and put back by themselves if the check after writing fails.
     */
    public static void image(Shell sh, Phone ph, Src src, List<Part> targets, File backupDir, long now, Job job) throws IOException, JSONException {
        FileKind kind = FileKind.of(src);
        for (Part p : targets) fits(src, kind, p);
        JSONObject saved = null;
        if (backupDir != null) saved = backupFirst(sh, ph, targets, backupDir, now, job);
        job.emit("phase", "phase", "copy");
        String sha = Io.shaOf(src.open(), job);
        String stage = stage(sh, src, sha, "v60_image.img", job);
        try {
            for (Part p : targets) writeOrUndo(sh, p, stage, src.size, sha, backupDir, saved, job);
        } finally {
            sh.run("rm -f " + stage);
        }
    }

    static JSONObject backupFirst(Shell sh, Phone ph, List<Part> targets, File dir, long now, Job job) throws IOException, JSONException {
        job.emit("phase", "phase", "backup");
        JSONObject info = Backup.save(sh, ph, targets, dir, now, "before_flash", job);
        if (info.getJSONArray("failed").length() > 0) throw new Fail("E_BACKUP_FIRST", info.getJSONArray("failed").getString(0));
        return info;
    }

    /** One checked file to one saved partition. */
    static void put(Shell sh, Src src, Part p, File backupDir, JSONObject saved, Job job) throws IOException, JSONException {
        job.emit("phase", "phase", "copy", "name", p.name);
        String sha = Io.shaOf(src.open(), job), stage = stage(sh, src, sha, "v60_load.img", job);
        try { writeOrUndo(sh, p, stage, src.size, sha, backupDir, saved, job); } finally { sh.run("rm -f " + stage); }
    }

    /** Copies the file to the phone that will flash it and checks the copy. */
    static String stage(Shell sh, final Src src, String sha, String name, final Job job) throws IOException {
        String path = sh.tmpDir() + "/" + name;
        sh.put(src.open(), src.size, path, new Shell.Progress() {
            public void at(long done, long total) throws IOException {
                job.check();
                job.emit("bytes", "name", src.name, "dev", "", "done", done, "size", total, "all", done, "total", total);
            }
        });
        if (!sha.equals(sumOf(sh, path, src.size))) { sh.run("rm -f " + path); throw new Fail("E_COPY", src.name); }
        return path;
    }

    /** Hash of the first size bytes of a file or partition on the target, computed here from what it sends back. */
    static String sumOf(Shell sh, String path, long size) throws IOException {
        long blocks = (size + 1048575) / 1048576;
        Shell.Proc p = sh.start("dd if=" + path + " bs=1048576 count=" + blocks + " 2>/dev/null");
        try {
            java.io.InputStream in = p.out();
            java.security.MessageDigest m = Io.sha();
            byte[] b = new byte[Io.BUF];
            long left = size;
            while (left > 0) {
                int n = in.read(b, 0, (int) Math.min(b.length, left));
                if (n <= 0) return "";
                m.update(b, 0, n);
                left -= n;
            }
            return Io.hex(m.digest());
        } finally { p.kill(); }
    }

    static boolean write(Shell sh, Part p, String stage, long size, String sha) throws IOException {
        String d = Phone.path(p);
        sh.run("blockdev --setrw " + d + " 2>/dev/null; true");
        Shell.Result r = sh.run("dd if=" + stage + " of=" + d + " bs=1048576 conv=fsync,notrunc");
        sh.run("sync; blockdev --flushbufs " + d + " 2>/dev/null; echo 3 > /proc/sys/vm/drop_caches; true");
        if (!r.ok()) return false;
        return sha.equals(sumOf(sh, d, size));
    }

    /** The first process's list of what is mounted. Tests use another file. */
    static String mounts = "/proc/1/mountinfo";

    /**
     * Android keeps some partitions, such as drm and persist, open for writing all the time. What it still holds in
     * memory would be written over a freshly flashed image at the next restart. So the partition has to stand still
     * first: read-only, or frozen when a program has a file open in it. Returns the command that lets it go again.
     */
    static String still(Shell sh, Part p) throws IOException {
        String look = "N=$(cat " + Phone.sys + "/class/block/" + p.dev + "/dev 2>/dev/null); [ -n \"$N\" ] && [ -r " + mounts + " ] && while read -r a b n r d o x; do [ \"$n\" = \"$N\" ] || continue; case \"${x##* }\" in rw|rw,*) echo \"$d\"; break;; esac; done < " + mounts + "; true";
        String d = sh.run(look).text.trim();
        if (d.isEmpty()) return "";
        if (!d.matches("/[A-Za-z0-9/_.-]+")) throw new Fail("E_MOUNTED", p.name);
        // The app's own view may not have this folder, so the first process's view is tried as well.
        String all = "sync; for g in '' 'nsenter --mount=/proc/1/ns/mnt --'; do $g ";
        sh.run(all + "mount -o remount,ro " + d + " 2>/dev/null && break; done; true");
        if (sh.run(look).text.trim().isEmpty()) return all + "mount -o remount,rw " + d + " 2>/dev/null && break; done; true";
        if (sh.run("(" + all + "fsfreeze -f " + d + " 2>/dev/null && exit 0; done; exit 1)").ok()) return all + "fsfreeze -u " + d + " 2>/dev/null && break; done; true";
        throw new Fail("E_MOUNTED", p.name);
    }

    private static void writeOrUndo(Shell sh, Part p, String stage, long size, String sha, File dir, JSONObject saved, Job job) throws IOException, JSONException {
        job.check();
        String go = still(sh, p);
        job.emit("phase", "phase", "write", "name", p.name);
        job.lock(true);
        try {
            if (write(sh, p, stage, size, sha)) { job.emit("written", "name", p.name); return; }
            if (saved == null) throw new Fail("E_FLASH_NO_BACKUP", p.name);
            job.emit("phase", "phase", "undo", "name", p.name);
            if (undo(sh, p, dir, saved, job)) { if (!go.isEmpty()) sh.run(go); throw new Fail("E_FLASH_UNDONE", p.name); }
            throw new Fail("E_FLASH_STUCK", p.name);
        } finally { job.lock(false); }
    }

    private static boolean undo(Shell sh, Part p, File dir, JSONObject saved, Job job) throws IOException, JSONException {
        JSONArray a = saved.getJSONArray("parts");
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.getJSONObject(i);
            if (!o.getString("dev").equals(p.dev)) continue;
            Src s = Src.of(Backup.fileOf(dir, o));
            String path = null;
            try {
                path = stage(sh, s, o.getString("sha256"), "v60_undo.img", job);
                for (int t = 0; t < 2; t++) if (write(sh, p, path, s.size, o.getString("sha256"))) return true;
            } catch (IOException e) {
                return false;
            } finally {
                s.close();
                if (path != null) sh.run("rm -f " + path);
            }
        }
        return false;
    }

    /**
     * Puts partitions from a backup back. Only on the phone the backup came from: these partitions
     * hold that phone's IMEI and network identity, and its own bootloader.
     */
    public static void restore(Shell sh, Phone ph, File dir, List<String> names, File safety, long now, Job job) throws IOException, JSONException {
        JSONObject info = Backup.info(dir);
        if (!Backup.samePhone(info, ph)) throw new Fail("E_OTHER_PHONE");
        JSONArray all = info.getJSONArray("parts");
        List<JSONObject> files = new ArrayList<JSONObject>();
        List<Part> targets = new ArrayList<Part>();
        for (int i = 0; i < all.length(); i++) {
            JSONObject o = all.getJSONObject(i);
            if (!names.contains(o.getString("name"))) continue;
            Part p = null;
            for (Part c : ph.parts) if (c.name.equals(o.getString("name")) && c.lun == o.optInt("lun", -1)) p = c;
            if (p == null) throw new Fail("E_NOT_FOUND", o.getString("name"));
            if (p.size != o.getLong("size")) throw new Fail("E_SIZE_CHANGED", p.name);
            job.emit("part_check", "name", p.name, "dev", p.dev);
            if (!Backup.good(dir, o, job)) throw new Fail("E_VERIFY", p.name);
            files.add(o);
            targets.add(p);
        }
        if (targets.isEmpty()) throw new Fail("E_NOTHING_CHOSEN");
        JSONObject saved = backupFirst(sh, ph, targets, safety, now, job);
        for (int i = 0; i < targets.size(); i++) {
            Part p = targets.get(i);
            JSONObject o = files.get(i);
            Src s = Src.of(Backup.fileOf(dir, o));
            String path = null;
            try {
                job.emit("phase", "phase", "copy", "name", p.name);
                path = stage(sh, s, o.getString("sha256"), "v60_restore.img", job);
                writeOrUndo(sh, p, path, s.size, o.getString("sha256"), safety, saved, job);
            } finally {
                s.close();
                if (path != null) sh.run("rm -f " + path);
            }
        }
    }

    /** Runs an AnyKernel3 ZIP the way recovery would, after saving the partitions a kernel ZIP can touch. */
    public static void kernelZip(Shell sh, Phone ph, Src src, File backupDir, long now, Job job) throws IOException, JSONException {
        FileKind kind = FileKind.of(src);
        if (!kind.kind.equals(FileKind.KERNEL_ZIP)) throw new Fail("E_NOT_KERNEL", src.name);
        byte[] runner = new ZipPeek(src).entry("META-INF/com/google/android/update-binary", 4 << 20);
        if (runner == null) throw new Fail("E_NOT_KERNEL", src.name);
        if (!kind.fits(ph.device)) throw new Fail("E_WRONG_DEVICE", kind.devices);
        if (backupDir != null) {
            List<Part> t = new ArrayList<Part>();
            for (String b : new String[] {"boot", "dtbo", "vendor_boot", "init_boot", "vbmeta"}) {
                Part p = ph.find(b + ph.slot, false);
                if (p != null) t.add(p);
            }
            if (t.isEmpty()) throw new Fail("E_NOT_FOUND", "boot" + ph.slot);
            backupFirst(sh, ph, t, backupDir, now, job);
        }
        job.emit("phase", "phase", "copy");
        String zip = stage(sh, src, Io.shaOf(src.open(), job), "v60_kernel.zip", job);
        String work = sh.tmpDir() + "/v60_ak3", bin = sh.tmpDir() + "/v60_update_binary";
        sh.put(new java.io.ByteArrayInputStream(runner), runner.length, bin, null);
        job.check();
        job.emit("phase", "phase", "write", "name", "boot" + ph.slot);
        job.lock(true);
        int code = -1;
        Shell.Proc p = sh.start("rm -rf " + work + "; mkdir -p " + work + "; export AKHOME=" + work + "; cd " + sh.tmpDir()
            + "; sh " + bin + " 3 1 " + zip + " 2>&1; echo \"@@RC=$?\"");
        try {
            BufferedReader r = new BufferedReader(new InputStreamReader(p.out(), "UTF-8"));
            String l;
            while ((l = r.readLine()) != null) {
                if (l.startsWith("@@RC=")) { try { code = Integer.parseInt(l.substring(5).trim()); } catch (NumberFormatException ignored) { } continue; }
                l = l.trim();
                if (l.startsWith("ui_print")) l = l.substring(8).trim();
                if (l.startsWith("progress ")) continue;
                if (!l.isEmpty()) job.emit("line", "text", l);
            }
        } finally {
            p.kill();
            sh.run("rm -rf " + work + " " + zip + " " + bin + "; sync");
            job.lock(false);
        }
        if (code != 0) throw new Fail(backupDir == null ? "E_KERNEL_FAILED" : "E_KERNEL_FAILED_BACKUP", src.name);
    }

    public static List<Part> one(Part p) { return Collections.singletonList(p); }
}
