package dev.lgv60.toolkit.core;

import java.io.File;
import java.io.IOException;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Erases user-selected safe partitions (never identity, lock, or critical bootloader partitions)
 * and triggers a standard Android factory reset on rooted local or USB-connected phones.
 */
public final class Erase {
    /** Matches Fastboot.ERASE: partitions that hold no IMEI, theft lock, or primary bootloader code. */
    private static final Set<String> SAFE = new HashSet<String>(Arrays.asList(
        "boot", "init_boot", "vendor_boot", "recovery", "dtbo", "vbmeta", "vbmeta_system",
        "cache", "misc", "system", "system_ext", "product", "vendor", "odm"));

    private Erase() {}

    /** True only when a partition is in the safe erase allowlist and not protected by Loader. */
    public static boolean canErase(Part p) {
        if (p == null || p.size <= 0) return false;
        if (Loader.ownOnly(p) || Loader.ownOnly(new Part(p.base(), "", "", -1, 0))) return false;
        if (Loader.never(p)) return false;
        return SAFE.contains(p.base().toLowerCase(Locale.US));
    }

    /** Shell command that wipes a block device cleanly to zeros (or discards first on huge partitions). */
    static String zeroCommand(Part p) {
        String d = Phone.path(p);
        long bs = p.size % 1048576L == 0 ? 1048576L : p.size % 4096L == 0 ? 4096L : 512L;
        long count = p.size / bs;
        String dd = "dd if=/dev/zero of=" + d + " bs=" + bs + " count=" + count + " conv=fsync";
        return p.size >= 256L * 1024L * 1024L ? "(blkdiscard " + d + " 2>/dev/null || " + dd + ")" : dd;
    }

    /**
     * Erases the chosen safe partitions over a root shell (this phone or rooted ADB target).
     * When backupDir is given, the old contents are saved first so the user can recover.
     */
    public static void partitions(Shell sh, Phone ph, List<Part> targets, File backupDir, long now, Job job) throws IOException, JSONException {
        if (targets.isEmpty()) throw new Fail("E_NOTHING_CHOSEN");
        for (Part p : targets) {
            if (Loader.ownOnly(p) || Loader.ownOnly(new Part(p.base(), "", "", -1, 0))) throw new Fail("E_OWN_ONLY", p.name);
            if (!canErase(p)) throw new Fail("E_ERASE", p.name);
        }
        if (backupDir != null) Flash.backupFirst(sh, ph, targets, backupDir, now, job);
        for (int i = 0; i < targets.size(); i++) {
            Part p = targets.get(i);
            job.check();
            job.emit("part_start", "name", p.name, "dev", p.dev, "index", i, "count", targets.size());
            String go = Flash.still(sh, p);
            job.emit("phase", "phase", "wipe", "name", p.name);
            job.lock(true);
            try {
                String d = Phone.path(p);
                sh.run("blockdev --setrw " + d + " 2>/dev/null; true");
                Shell.Result r = sh.run(zeroCommand(p));
                sh.run("sync; blockdev --flushbufs " + d + " 2>/dev/null; echo 3 > /proc/sys/vm/drop_caches; true");
                if (!r.ok()) {
                    if (!go.isEmpty()) sh.run(go);
                    throw new Fail("E_ERASE_FAILED", p.name);
                }
                job.emit("part_ok", "name", p.name, "dev", p.dev, "blank", true);
            } finally {
                job.lock(false);
            }
        }
    }

    /**
     * Erases the chosen safe partitions on a phone in Fastboot or FastbootD mode.
     * Requires an unlocked bootloader and enforces the same allowlist as Fastboot.erase.
     */
    public static void fastboot(Fastboot f, List<String> names, Job job) throws IOException {
        if (names.isEmpty()) throw new Fail("E_NOTHING_CHOSEN");
        if (f.var("unlocked").equals("no")) throw new Fail("E_BOOT_LOCKED");
        for (String name : names) {
            Part p = new Part(name, "", "", -1, 1);
            if (Loader.ownOnly(p) || Loader.ownOnly(new Part(p.base(), "", "", -1, 1))) throw new Fail("E_OWN_ONLY", name);
            if (!canErase(p)) throw new Fail("E_ERASE", name);
        }
        for (int i = 0; i < names.size(); i++) {
            String name = names.get(i);
            job.check();
            job.emit("part_start", "name", name, "dev", name, "index", i, "count", names.size());
            job.emit("phase", "phase", "wipe", "name", name);
            job.lock(true);
            try {
                for (String line : f.erase(name)) if (!line.isEmpty()) job.emit("line", "text", line);
                job.emit("part_ok", "name", name, "dev", name, "blank", true);
            } finally {
                job.lock(false);
            }
        }
    }

    /**
     * Triggers a standard Android factory reset (data wipe) via recovery command or system broadcast.
     * Requires root (uid 0); non-root ADB/Shizuku cannot hold MASTER_CLEAR or write /cache/recovery/command.
     */
    public static void factoryReset(Shell sh, Job job) throws IOException {
        if (!sh.isRoot()) throw new Fail("E_RESET_NEED_ROOT");
        job.check();
        job.emit("phase", "phase", "wipe", "name", "userdata");
        job.lock(true);
        try {
            Shell.Result prep = sh.run(
                "sync; (mkdir -p /cache/recovery 2>/dev/null || [ -d /cache/recovery ]) && "
                + "printf '%s\\n%s\\n' '--wipe_data' '--reason=V60ToolkitFactoryReset' > /cache/recovery/command && "
                + "chmod 644 /cache/recovery/command 2>/dev/null && sync");
            if (prep.ok()) {
                job.emit("line", "text", "/cache/recovery/command: --wipe_data");
                try { sh.run("reboot recovery || setprop sys.powerctl reboot,recovery"); } catch (IOException ignored) { /* phone is rebooting */ }
                return;
            }
            Shell.Result bc = sh.run(
                "am broadcast -a android.intent.action.FACTORY_RESET -p android --receiver-foreground --es android.intent.extra.REASON V60ToolkitFactoryReset 2>&1 || "
                + "am broadcast -a android.intent.action.MASTER_CLEAR -p android --receiver-foreground --es android.intent.extra.REASON V60ToolkitFactoryReset 2>&1");
            if (!bc.text.isEmpty()) job.emit("line", "text", bc.text);
            if (!bc.ok()) throw new Fail("E_RESET_FAILED", bc.text);
        } finally {
            job.lock(false);
        }
    }
}
