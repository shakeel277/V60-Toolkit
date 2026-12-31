package dev.lgv60.toolkit.core;

import java.io.File;
import java.io.IOException;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Everyday power-user tools for V60 Toolkit:
 * - Magisk / KernelSU / APatch module enable/disable (bootloop rescue)
 * - In-app live logcat & crash viewer (with IMEI/serial redaction)
 * - V60-Backup storage breakdown and safe cleanup of disposable folders
 * - Real-time charging / USB-C power stats
 * - Download folder scanner for flashable files
 */
public final class Suite {
    private static final Pattern MOD_ID = Pattern.compile("[A-Za-z0-9._-]{1,80}");
    private static final Pattern DIGITS_15 = Pattern.compile("\\b\\d{15}\\b");
    private static final Set<String> CLEANABLE = new HashSet<String>(Arrays.asList("before", "images", "logs", "files"));

    private Suite() {}

    // ---- 1. Magisk / KernelSU / APatch Module Manager ----

    /** Lists installed modules under /data/adb/modules without touching them. */
    public static JSONArray modules(Shell sh) throws IOException, JSONException {
        String cmd = "for d in /data/adb/modules/*; do [ -d \"$d\" ] || continue; "
            + "id=${d##*/}; dis=0; [ -f \"$d/disable\" ] && dis=1; rem=0; [ -f \"$d/remove\" ] && rem=1; "
            + "nm=; vr=; au=; if [ -r \"$d/module.prop\" ]; then "
            + "while IFS='=' read -r k v; do case \"$k\" in name) nm=$v;; version) vr=$v;; author) au=$v;; esac; done < \"$d/module.prop\"; fi; "
            + "printf 'M|%s|%s|%s|%s|%s|%s\\n' \"$id\" \"$dis\" \"$rem\" \"${nm:-$id}\" \"$vr\" \"$au\"; done; true";
        String out = sh.run(cmd).text;
        JSONArray r = new JSONArray();
        for (String line : out.split("\n")) {
            if (!line.startsWith("M|")) continue;
            String[] f = line.split("\\|", -1);
            if (f.length < 7 || !MOD_ID.matcher(f[1]).matches()) continue;
            r.put(new JSONObject()
                .put("id", f[1])
                .put("disabled", "1".equals(f[2]))
                .put("removed", "1".equals(f[3]))
                .put("name", f[4].trim())
                .put("version", f[5].trim())
                .put("author", f[6].trim()));
        }
        return r;
    }

    /** Creates or removes /data/adb/modules/<id>/disable. Never deletes module files. */
    public static boolean moduleToggle(Shell sh, String id, boolean disable) throws IOException {
        if (!sh.isRoot()) throw new Fail("E_NEED_ROOT");
        if (id == null || !MOD_ID.matcher(id).matches() || id.contains("..")) throw new Fail("E_UNKNOWN", String.valueOf(id));
        String dir = "/data/adb/modules/" + id;
        Shell.Result check = sh.run("[ -d " + Shell.q(dir) + " ]");
        if (!check.ok()) throw new Fail("E_NOT_FOUND", id);
        Shell.Result r = sh.run(disable ? "touch " + Shell.q(dir + "/disable") : "rm -f " + Shell.q(dir + "/disable"));
        if (!r.ok()) throw new Fail("E_OTHER", r.text);
        return disable;
    }

    // ---- 2. Live Logcat & Crash Viewer ----

    /** Reads recent logcat lines filtered by mode ("crash", "radio", or "all"), masking 15-digit IMEIs. */
    public static String logcat(Shell sh, String mode) throws IOException {
        String filter;
        if ("radio".equals(mode)) filter = "RIL|Modem|QMI|Telephony|SIM";
        else if ("all".equals(mode)) filter = "";
        else filter = "FATAL|AndroidRuntime|ANR |SIGSEGV|Watchdog|tombstone|Force finishing|died";
        String cmd = filter.isEmpty()
            ? "logcat -d -v time -t 300 2>&1"
            : "logcat -d -v time -t 1500 2>&1 | grep -iE " + Shell.q(filter) + " | tail -n 250";
        String text = sh.run(cmd).text;
        text = DIGITS_15.matcher(text).replaceAll("[IMEI]");
        if (text.length() > 60000) text = text.substring(text.length() - 60000);
        return text;
    }

    // ---- 3. V60-Backup Storage Breakdown & Safe Cleaner ----

    private static long sizeOf(File f) {
        if (f == null || !f.exists()) return 0;
        if (f.isFile()) return f.length();
        long n = 0;
        File[] list = f.listFiles();
        if (list != null) for (File x : list) n += sizeOf(x);
        return n;
    }

    private static void deleteTree(File f) {
        if (f == null || !f.exists()) return;
        if (f.isDirectory()) {
            File[] list = f.listFiles();
            if (list != null) for (File x : list) deleteTree(x);
        }
        f.delete();
    }

    private static boolean isBeforeFolder(String name) {
        return name.startsWith("before-flash_")
            || name.startsWith("before-load_")
            || name.startsWith("before-restore_")
            || name.startsWith("before-erase_")
            || name.startsWith("kernel-backup_");
    }

    public static JSONObject storageMap(File root) throws JSONException {
        long full = 0, before = 0, apps = 0, images = 0, logs = 0, files = 0, cloud = 0;
        int fullN = 0, beforeN = 0, appsN = 0, imagesN = 0, logsN = 0, filesN = 0, cloudN = 0;
        File[] all = root.listFiles();
        if (all != null) {
            for (File f : all) {
                String n = f.getName();
                if (f.isDirectory() && n.equals("Apps")) {
                    apps = sizeOf(f);
                    File[] c = f.listFiles();
                    appsN = c == null ? 0 : c.length;
                } else if (f.isDirectory() && n.equals("Images")) {
                    images = sizeOf(f);
                    File[] c = f.listFiles();
                    imagesN = c == null ? 0 : c.length;
                } else if (f.isDirectory() && n.equals("Logs")) {
                    logs = sizeOf(f);
                    File[] c = f.listFiles();
                    logsN = c == null ? 0 : c.length;
                } else if (f.isDirectory() && n.equals("Files")) {
                    files = sizeOf(f);
                    File[] c = f.listFiles();
                    filesN = c == null ? 0 : c.length;
                } else if (f.isDirectory() && n.equals("Cloud")) {
                    cloud = sizeOf(f);
                    File[] c = f.listFiles();
                    cloudN = c == null ? 0 : c.length;
                } else if (isBeforeFolder(n)) {
                    before += sizeOf(f);
                    beforeN++;
                } else if (f.isDirectory() && new File(f, Backup.INFO).isFile()) {
                    full += sizeOf(f);
                    fullN++;
                } else if (f.isFile() && n.endsWith(".zip")) {
                    full += f.length();
                }
            }
        }
        return new JSONObject()
            .put("full", full).put("fullN", fullN)
            .put("before", before).put("beforeN", beforeN)
            .put("apps", apps).put("appsN", appsN)
            .put("images", images).put("imagesN", imagesN)
            .put("logs", logs).put("logsN", logsN)
            .put("files", files).put("filesN", filesN)
            .put("cloud", cloud).put("cloudN", cloudN)
            .put("total", full + before + apps + images + logs + files + cloud);
    }

    /** Deletes only disposable categories: before, images, logs, or files. Never touches manual full backups or Apps. */
    public static JSONObject storageClean(File root, String kind) throws Fail, JSONException {
        if (!CLEANABLE.contains(kind)) throw new Fail("E_NOT_ALLOWED", kind);
        File[] all = root.listFiles();
        if (all != null) {
            for (File f : all) {
                String n = f.getName();
                if ("before".equals(kind) && isBeforeFolder(n)) deleteTree(f);
                else if ("images".equals(kind) && f.isDirectory() && n.equals("Images")) deleteTree(f);
                else if ("logs".equals(kind) && f.isDirectory() && n.equals("Logs")) deleteTree(f);
                else if ("files".equals(kind) && f.isDirectory() && n.equals("Files")) deleteTree(f);
            }
        }
        return storageMap(root);
    }

    // ---- 4. Charging & USB-C Monitor ----

    public static JSONObject charging(Shell sh) throws IOException, JSONException {
        String cmd = ""
            + "echo \"CUR=$(cat /sys/class/power_supply/battery/current_now 2>/dev/null)\"\n"
            + "echo \"VOL=$(cat /sys/class/power_supply/battery/voltage_now 2>/dev/null)\"\n"
            + "echo \"TMP=$(cat /sys/class/power_supply/battery/temp 2>/dev/null)\"\n"
            + "echo \"CAP=$(cat /sys/class/power_supply/battery/capacity 2>/dev/null)\"\n"
            + "echo \"STS=$(cat /sys/class/power_supply/battery/status 2>/dev/null)\"\n"
            + "echo \"TEC=$(cat /sys/class/power_supply/battery/technology 2>/dev/null)\"\n"
            + "echo \"USB=$(cat /sys/class/power_supply/usb/online 2>/dev/null)\"\n"
            + "echo \"UTY=$(cat /sys/class/power_supply/usb/type 2>/dev/null || cat /sys/class/power_supply/usb/real_type 2>/dev/null)\"\n"
            + "echo \"UCM=$(cat /sys/class/power_supply/usb/current_max 2>/dev/null)\"\n"
            + "echo \"UVM=$(cat /sys/class/power_supply/usb/voltage_max 2>/dev/null)\"\n"
            + "true";
        String out = sh.run(cmd).text;
        JSONObject r = new JSONObject();
        for (String line : out.split("\n")) {
            int eq = line.indexOf('=');
            if (eq <= 0) continue;
            r.put(line.substring(0, eq).trim(), line.substring(eq + 1).trim());
        }
        return r;
    }

    // ---- 5. Download folder scanner ----

    public static JSONArray downloads(File dir) throws JSONException {
        JSONArray out = new JSONArray();
        if (dir == null || !dir.isDirectory()) return out;
        File[] list = dir.listFiles();
        if (list == null) return out;
        Arrays.sort(list, new Comparator<File>() {
            @Override public int compare(File a, File b) {
                long d = b.lastModified() - a.lastModified();
                return d > 0 ? 1 : d < 0 ? -1 : 0;
            }
        });
        for (File f : list) {
            if (!f.isFile() || f.length() < (1024L * 1024L)) continue;
            String n = f.getName().toLowerCase(Locale.US);
            if (!n.endsWith(".zip") && !n.endsWith(".img") && !n.endsWith(".bin")) continue;
            out.put(new JSONObject()
                .put("name", f.getName())
                .put("size", f.length())
                .put("time", f.lastModified()));
            if (out.length() >= 12) break;
        }
        return out;
    }
}
