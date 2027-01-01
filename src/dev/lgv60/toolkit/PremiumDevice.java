package dev.lgv60.toolkit;

import android.app.ActivityManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.media.AudioManager;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Environment;
import android.os.StatFs;
import android.os.SystemClock;

import java.io.BufferedReader;
import java.io.FileReader;
import java.io.IOException;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Non-privileged device metrics. No root, USB target, network, logs, sensor identifiers,
 * background service, audio routing changes, or backup filesystem access. Battery history
 * is only written on an explicit foreground record request and is bounded/private.
 */
final class PremiumDevice {
    private static final int MAX_BATTERY = 240;
    private static final String BATTERY = "battery_history";
    private PremiumDevice() {}

    static boolean handles(String m) {
        return "premiumDeviceSample".equals(m) || "premiumDeviceBatteryHistory".equals(m)
            || "premiumDeviceBatteryClear".equals(m) || "premiumDeviceAudio".equals(m);
    }

    static Object call(Context c, String m, JSONObject a) throws Exception {
        if ("premiumDeviceSample".equals(m)) {
            JSONObject r = sample(c);
            if (a.optBoolean("recordBattery", false)) {
                JSONObject b = r.getJSONObject("battery");
                if (b.length() > 0) {
                    rememberBattery(c, new JSONObject()
                        .put("wallTime", r.getLong("wallTime")).put("elapsedMs", r.getLong("elapsedMs"))
                        .put("battery", b));
                    r.put("batteryRecorded", true);
                } else r.put("batteryRecorded", false);
            }
            return r;
        }
        if ("premiumDeviceBatteryHistory".equals(m)) return history(c);
        if ("premiumDeviceBatteryClear".equals(m)) { clear(c); return new JSONArray(); }
        if ("premiumDeviceAudio".equals(m)) return audio(c);
        throw new IllegalArgumentException("Unknown premium device operation");
    }

    private static boolean range(int n, int min, int max) { return n >= min && n <= max; }

    private static JSONObject sample(Context c) throws Exception {
        JSONObject r = new JSONObject().put("elapsedMs", SystemClock.elapsedRealtime())
            .put("wallTime", System.currentTimeMillis());
        JSONObject b = new JSONObject(), p = new JSONObject();
        try {
            Intent i = c.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (i != null) {
                int level = i.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
                int scale = i.getIntExtra(BatteryManager.EXTRA_SCALE, -1);
                if (scale > 0 && range(level, 0, scale)) b.put("percent", Math.round(100.0 * level / scale));
                int stat = i.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
                if (range(stat, 1, 5)) b.put("status", stat);
                int plug = i.getIntExtra(BatteryManager.EXTRA_PLUGGED, -1);
                if (range(plug, 0, 15)) b.put("plugged", plug);
                int temp = i.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, Integer.MIN_VALUE);
                if (range(temp, -500, 1500)) b.put("tempDeciC", temp);
                int mv = i.getIntExtra(BatteryManager.EXTRA_VOLTAGE, Integer.MIN_VALUE);
                if (range(mv, 1000, 10000)) b.put("voltageMv", mv);
            }
            BatteryManager bm = (BatteryManager)c.getSystemService(Context.BATTERY_SERVICE);
            if (bm != null) {
                int now = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_NOW);
                if (range(now, -20000000, 20000000)) b.put("currentUa", now);
                int avg = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_AVERAGE);
                if (range(avg, -20000000, 20000000)) b.put("currentAvgUa", avg);
                int charge = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER);
                if (range(charge, 1, 50000000)) b.put("chargeUah", charge);
            }
        } catch (RuntimeException ignored) { /* A missing reading is omitted, never fabricated. */ }
        try {
            ActivityManager am = (ActivityManager)c.getSystemService(Context.ACTIVITY_SERVICE);
            if (am != null) {
                ActivityManager.MemoryInfo m = new ActivityManager.MemoryInfo();
                am.getMemoryInfo(m);
                if (m.totalMem > 0 && m.availMem >= 0 && m.availMem <= m.totalMem)
                    p.put("ramSize", m.totalMem).put("ramFree", m.availMem);
                p.put("lowMemory", m.lowMemory);
            }
        } catch (RuntimeException ignored) {}
        try {
            StatFs disk = new StatFs(Environment.getDataDirectory().getPath());
            long total = disk.getTotalBytes(), free = disk.getAvailableBytes();
            if (total > 0 && free >= 0 && free <= total)
                p.put("diskSize", total).put("diskFree", free);
        } catch (RuntimeException ignored) {}
        try {
            Object pm = c.getSystemService(Context.POWER_SERVICE);
            if (pm != null && Build.VERSION.SDK_INT >= 29) {
                Object n = pm.getClass().getMethod("getCurrentThermalStatus").invoke(pm);
                if (n instanceof Number && range(((Number)n).intValue(), 0, 6))
                    p.put("thermalStatus", ((Number)n).intValue());
            }
        } catch (Exception ignored) {}
        int cores = Runtime.getRuntime().availableProcessors();
        if (cores > 0) p.put("cpuCores", cores);
        long appCpu = android.os.Process.getElapsedCpuTime();
        if (appCpu >= 0) p.put("appCpuMs", appCpu);
        // Usually restricted for ordinary Android apps; never invoke shell or elevate to read it.
        try (BufferedReader f = new BufferedReader(new FileReader("/proc/stat"))) {
            String line = f.readLine();
            if (line != null) {
                String[] v = line.trim().split("\\s+");
                if (v.length >= 5 && "cpu".equals(v[0])) {
                    long total = 0, idle = 0;
                    // First 8 counters only; guest time is already included in user/nice.
                    for (int j = 1; j < Math.min(9, v.length); j++) {
                        long n = Long.parseLong(v[j]);
                        if (n < 0 || total > Long.MAX_VALUE - n) throw new NumberFormatException();
                        total += n;
                        if (j == 4 || j == 5) idle += n;
                    }
                    if (total > 0 && idle >= 0 && idle <= total)
                        p.put("cpuTotalTicks", total).put("cpuIdleTicks", idle);
                }
            }
        } catch (IOException | RuntimeException ignored) {}
        return r.put("battery", b).put("performance", p);
    }

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("premium_device", Context.MODE_PRIVATE); }

    private static synchronized JSONArray history(Context c) {
        try {
            JSONArray all = new JSONArray(prefs(c).getString(BATTERY, "[]")), recent = new JSONArray();
            for (int j = Math.max(0, all.length() - MAX_BATTERY); j < all.length(); j++) {
                JSONObject e = all.optJSONObject(j);
                if (e != null) recent.put(e);
            }
            return recent;
        } catch (Exception ignored) { return new JSONArray(); }
    }

    private static synchronized void rememberBattery(Context c, JSONObject r) {
        JSONArray old = history(c), next = new JSONArray();
        for (int j = Math.max(0, old.length() - MAX_BATTERY + 1); j < old.length(); j++)
            next.put(old.opt(j));
        next.put(r);
        prefs(c).edit().putString(BATTERY, next.toString()).apply();
    }

    private static synchronized void clear(Context c) { prefs(c).edit().remove(BATTERY).apply(); }

    private static JSONObject audio(Context c) throws Exception {
        JSONObject base = HardwareLab.snapshot(c);
        JSONObject r = new JSONObject().put("audioAvailable", base.optBoolean("audioAvailable"))
            .put("audioOutputs", base.optJSONArray("audioOutputs"))
            .put("volume", base.optInt("volume", -1)).put("maxVolume", base.optInt("maxVolume", -1));
        // Android outputs inventory / system defaults are not a measurement of Quad DAC activation.
        try {
            AudioManager am = (AudioManager)c.getSystemService(Context.AUDIO_SERVICE);
            if (am != null) {
                String rate = am.getProperty(AudioManager.PROPERTY_OUTPUT_SAMPLE_RATE);
                String frames = am.getProperty(AudioManager.PROPERTY_OUTPUT_FRAMES_PER_BUFFER);
                try { int n = Integer.parseInt(rate); if (range(n, 4000, 768000)) r.put("outputSampleRateHz", n); }
                catch (RuntimeException ignored) {}
                try { int n = Integer.parseInt(frames); if (range(n, 1, 65536)) r.put("outputFramesPerBuffer", n); }
                catch (RuntimeException ignored) {}
            }
        } catch (RuntimeException ignored) {}
        // Public SDK does not expose LG-specific active DAC hardware state.
        return r;
    }
}
