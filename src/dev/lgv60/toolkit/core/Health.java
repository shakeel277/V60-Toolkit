package dev.lgv60.toolkit.core;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Read-only safety checks and diagnostics: active-slot boot sanity before reboot,
 * live A/B slot hash comparison, LG V60 hardware/storage health snapshot, and script syntax check.
 */
public final class Health {
    private static final String[] BOOT_BASES = {"boot", "dtbo", "vbmeta", "vbmeta_system", "vendor_boot", "init_boot"};
    private static final String[] DIFF_BASES = {"boot", "recovery", "dtbo", "vbmeta", "vbmeta_system", "vendor_boot", "init_boot", "modem", "abl", "op", "sid", "dsp", "bluetooth", "laf"};

    private Health() {}

    /** Checks the first 2048 bytes of critical active-slot boot partitions so the user can spot an empty image before rebooting. */
    public static JSONObject bootCheck(Shell sh, Phone ph) throws IOException, JSONException {
        String slot = ph.slot == null ? "" : ph.slot;
        JSONArray items = new JSONArray();
        boolean ok = true;
        int checked = 0;
        for (String base : BOOT_BASES) {
            Part p = ph.find(base + slot, false);
            if (p == null) p = ph.find(base, false);
            if (p == null) continue;
            checked++;
            byte[] h = head(sh, p);
            String shape = FileKind.shape(h);
            String want = FileKind.wanted(p);
            boolean empty = shape.equals("empty");
            boolean match = !empty && (want.equals(FileKind.UNKNOWN) || shape.equals(want));
            if (!match) ok = false;
            items.put(new JSONObject().put("name", p.name).put("shape", shape).put("want", want).put("empty", empty).put("ok", match).put("size", p.size));
        }
        return new JSONObject().put("slot", slot).put("checked", checked).put("ok", checked > 0 && ok).put("items", items);
    }

    /** Compares live SHA-256 digests of A/B partition pairs on this phone. Never writes anything. */
    public static JSONArray slotDiff(Shell sh, Phone ph, Job job) throws IOException, JSONException {
        JSONArray out = new JSONArray();
        List<String> bases = new ArrayList<String>(Arrays.asList(DIFF_BASES));
        for (int i = 0; i < bases.size(); i++) {
            String b = bases.get(i);
            Part a = ph.find(b + "_a", false);
            Part c = ph.find(b + "_b", false);
            if (a == null && c == null) continue;
            job.check();
            job.emit("part_start", "name", b, "dev", b, "index", i, "count", bases.size());
            String status;
            if (a == null) status = "only_b";
            else if (c == null) status = "only_a";
            else if (a.size != c.size) status = "diff";
            else {
                String ha = Flash.sumOf(sh, Phone.path(a), a.size);
                String hc = Flash.sumOf(sh, Phone.path(c), c.size);
                status = !ha.isEmpty() && ha.equals(hc) ? "same" : "diff";
            }
            out.put(new JSONObject().put("base", b).put("status", status).put("sizeA", a == null ? 0 : a.size).put("sizeB", c == null ? 0 : c.size));
            job.emit("part_ok", "name", b, "dev", b, "blank", false);
        }
        return out;
    }

    /** Read-only LG V60 hardware and storage snapshot (battery cycles, UFS life, DRM/persist sanity, active boot). */
    public static JSONObject snapshot(Shell sh, Phone ph) throws IOException, JSONException {
        String cmd = ""
            + "echo \"CYC=$(cat /sys/class/power_supply/battery/cycle_count 2>/dev/null)\"\n"
            + "echo \"HLT=$(cat /sys/class/power_supply/battery/health 2>/dev/null)\"\n"
            + "echo \"CHG=$(cat /sys/class/power_supply/battery/charge_full 2>/dev/null)\"\n"
            + "echo \"DES=$(cat /sys/class/power_supply/battery/charge_full_design 2>/dev/null)\"\n"
            + "echo \"EOL=$(cat /sys/devices/platform/soc/1d84000.ufshc/health_descriptor/eol_info 2>/dev/null || find /sys -name eol_info -maxdepth 6 2>/dev/null | head -n 1 | xargs -r cat 2>/dev/null)\"\n"
            + "echo \"LFA=$(cat /sys/devices/platform/soc/1d84000.ufshc/health_descriptor/life_time_estimation_a 2>/dev/null || find /sys -name life_time_estimation_a -maxdepth 6 2>/dev/null | head -n 1 | xargs -r cat 2>/dev/null)\"\n"
            + "echo \"LFB=$(cat /sys/devices/platform/soc/1d84000.ufshc/health_descriptor/life_time_estimation_b 2>/dev/null || find /sys -name life_time_estimation_b -maxdepth 6 2>/dev/null | head -n 1 | xargs -r cat 2>/dev/null)\"\n"
            + "echo \"UNL=$(getprop ro.boot.flash.locked)\"\n"
            + "echo \"VBT=$(getprop ro.boot.verifiedbootstate)\"\n"
            + "true";
        String out = sh.run(cmd).text;
        JSONObject r = new JSONObject();
        for (String line : out.split("\n")) {
            int eq = line.indexOf('=');
            if (eq <= 0) continue;
            r.put(line.substring(0, eq).trim(), line.substring(eq + 1).trim());
        }
        // Quick non-empty sanity check on drm and persist (read-only).
        Part drm = ph.find("drm", false);
        Part persist = ph.find("persist", false);
        if (drm != null) r.put("drm", FileKind.shape(head(sh, drm)));
        if (persist != null) r.put("persist", FileKind.shape(head(sh, persist)));
        r.put("slot", ph.slot == null ? "" : ph.slot);
        return r;
    }

    /** Dry-run shell syntax check using "sh -n"; never executes the script body. */
    public static JSONObject scriptCheck(Shell sh, String text) throws IOException, JSONException {
        if (text == null || text.trim().isEmpty()) throw new Fail("E_COMMAND", "");
        String clean = text.replace("\r\n", "\n");
        Shell.Result r = sh.run("sh -n -c " + Shell.q(clean) + " 2>&1");
        return new JSONObject().put("ok", r.ok()).put("text", r.text.trim());
    }

    private static byte[] head(Shell sh, Part p) throws IOException {
        int n = (int) Math.min(2048, p.size);
        byte[] b = new byte[n];
        Shell.Proc x = sh.start("dd if=" + Phone.path(p) + " bs=4096 count=1 2>/dev/null");
        try {
            Io.readFully(x.out(), b, 0, n);
        } catch (java.io.EOFException e) {
            throw new Fail("E_READ", p.name);
        } finally {
            x.kill();
        }
        return b;
    }
}
