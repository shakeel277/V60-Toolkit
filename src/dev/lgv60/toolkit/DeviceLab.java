package dev.lgv60.toolkit;

import android.app.ActivityManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkInfo;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Environment;
import android.os.StatFs;
import android.os.SystemClock;
import android.telephony.TelephonyManager;
import java.io.InputStream;
import java.net.URL;
import java.util.Locale;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

/** Non-privileged, read-only diagnostics. Never reads phone numbers, subscriber IDs, location or raw logs. */
final class DeviceLab {
    private DeviceLab() {}

    private static void putInt(JSONObject o, String key, int n, int min, int max) throws Exception {
        if (n >= min && n <= max) o.put(key, n);
    }

    private static Integer number(Object value) {
        return value instanceof Number ? ((Number) value).intValue() : null;
    }

    /** Most device facts work under normal Android privileges; absent or restricted readings stay absent. */
    static JSONObject snapshot(Context context) throws Exception {
        Context c = context.getApplicationContext();
        JSONObject o = new JSONObject();
        String model = Build.MODEL, device = Build.DEVICE;
        String id = (model + " " + device + " " + Build.PRODUCT).toLowerCase(Locale.US);
        o.put("sample", SystemClock.elapsedRealtime()).put("model", model).put("device", device)
            .put("product", Build.PRODUCT).put("android", Build.VERSION.RELEASE)
            .put("patch", Build.VERSION.SECURITY_PATCH).put("build", Build.DISPLAY)
            .put("board", Build.BOARD).put("kernel", System.getProperty("os.version", ""))
            .put("v60", id.contains("timelm") || id.contains("v600"));

        JSONObject battery = new JSONObject();
        try {
            Intent b = c.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (b != null) {
                int level = b.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
                int scale = b.getIntExtra(BatteryManager.EXTRA_SCALE, -1);
                if (scale > 0 && level >= 0 && level <= scale)
                    battery.put("percent", (int) Math.round(100.0 * level / scale));
                putInt(battery, "status", b.getIntExtra(BatteryManager.EXTRA_STATUS, 0), 1, 5);
                putInt(battery, "health", b.getIntExtra(BatteryManager.EXTRA_HEALTH, 0), 1, 7);
                putInt(battery, "plugged", b.getIntExtra(BatteryManager.EXTRA_PLUGGED, -1), 0, 15);
                putInt(battery, "tempDeciC", b.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, Integer.MIN_VALUE), -500, 1500);
                putInt(battery, "voltageMv", b.getIntExtra(BatteryManager.EXTRA_VOLTAGE, -1), 1000, 10000);
            }
            BatteryManager manager = (BatteryManager) c.getSystemService(Context.BATTERY_SERVICE);
            if (manager != null) {
                int current = manager.getIntProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_NOW);
                // Android can return Integer.MIN_VALUE for unavailable; don't invent a rate.
                if (current != Integer.MIN_VALUE && current >= -20000000 && current <= 20000000)
                    battery.put("currentUa", current);
                int charge = manager.getIntProperty(BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER);
                if (charge > 0 && charge <= 50000000) battery.put("chargeUah", charge);
            }
        } catch (RuntimeException ignored) {}
        o.put("battery", battery);

        JSONObject performance = new JSONObject();
        try {
            ActivityManager m = (ActivityManager) c.getSystemService(Context.ACTIVITY_SERVICE);
            if (m != null) {
                ActivityManager.MemoryInfo info = new ActivityManager.MemoryInfo();
                m.getMemoryInfo(info);
                if (info.totalMem > 0) performance.put("ramSize", info.totalMem).put("ramFree", Math.max(0, Math.min(info.totalMem, info.availMem)));
                performance.put("lowMemory", info.lowMemory);
            }
        } catch (RuntimeException ignored) {}
        try {
            StatFs disk = new StatFs(Environment.getDataDirectory().getPath());
            performance.put("diskSize", disk.getTotalBytes()).put("diskFree", disk.getAvailableBytes());
        } catch (RuntimeException ignored) {}
        performance.put("cpuCores", Runtime.getRuntime().availableProcessors());
        // getCurrentThermalStatus was added in API 29. Use reflection for the SDK 23 build.
        try {
            Object pm = c.getSystemService(Context.POWER_SERVICE);
            if (pm != null && Build.VERSION.SDK_INT >= 29) {
                Integer thermal = number(pm.getClass().getMethod("getCurrentThermalStatus").invoke(pm));
                if (thermal != null) putInt(performance, "thermalStatus", thermal, 0, 6);
            }
        } catch (Exception ignored) {}
        o.put("performance", performance);

        JSONObject network = new JSONObject();
        try {
            ConnectivityManager cm = (ConnectivityManager) c.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm != null) {
                NetworkInfo info = cm.getActiveNetworkInfo();
                network.put("connected", info != null && info.isConnected());
                if (info != null && info.isConnected()) {
                    network.put("transport", info.getTypeName()).put("networkType", info.getSubtypeName());
                    network.put("metered", cm.isActiveNetworkMetered());
                }
                Network net = cm.getActiveNetwork();
                NetworkCapabilities caps = net == null ? null : cm.getNetworkCapabilities(net);
                if (caps != null) {
                    network.put("validated", caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED));
                    if (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) network.put("transport", "Wi-Fi");
                    else if (caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) network.put("transport", "Cellular");
                    else if (caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) network.put("transport", "VPN");
                    int down = caps.getLinkDownstreamBandwidthKbps(), up = caps.getLinkUpstreamBandwidthKbps();
                    if (down > 0) network.put("linkDownKbps", down);
                    if (up > 0) network.put("linkUpKbps", up);
                    // NetworkCapabilities#getSignalStrength is API 29; OEMs may hide it.
                    try {
                        Integer signal = number(caps.getClass().getMethod("getSignalStrength").invoke(caps));
                        if (signal != null) putInt(network, "networkSignalRaw", signal, -1000, 1000);
                    } catch (Exception ignored) {}
                }
            }
        } catch (RuntimeException ignored) {}
        try {
            TelephonyManager tm = (TelephonyManager) c.getSystemService(Context.TELEPHONY_SERVICE);
            // Only signal strength. Never requests location/SIM/phone-state privileges.
            if (tm != null && Build.VERSION.SDK_INT >= 28) {
                Object signal = tm.getClass().getMethod("getSignalStrength").invoke(tm);
                if (signal != null) {
                    Integer level = number(signal.getClass().getMethod("getLevel").invoke(signal));
                    if (level != null) putInt(network, "cellBars", level, 0, 4);
                }
            }
        } catch (Exception ignored) {}
        o.put("network", network);
        return o;
    }

    /**
     * A bounded, user-triggered website probe, not an automatic tracker or ISP speed benchmark.
     * Downloads at most 256 KiB from the owner's public HTTPS site and never follows redirects.
     */
    static JSONObject probe() throws Exception {
        final int limit = 256 * 1024;
        HttpsURLConnection conn = (HttpsURLConnection) new URL("https://www.lgv60.dev/").openConnection();
        conn.setConnectTimeout(5000);
        conn.setReadTimeout(5000);
        conn.setInstanceFollowRedirects(false);
        conn.setUseCaches(false);
        conn.setRequestMethod("GET");
        conn.setRequestProperty("Accept-Encoding", "identity");
        conn.setRequestProperty("User-Agent", "V60Toolkit-connection-probe");
        long begin = SystemClock.elapsedRealtime();
        try {
            int code = conn.getResponseCode();
            long response = SystemClock.elapsedRealtime();
            JSONObject r = new JSONObject().put("httpStatus", code).put("responseMs", Math.max(0, response - begin));
            if (code >= 200 && code < 300) {
                int count = 0;
                byte[] buffer = new byte[8192];
                try (InputStream stream = conn.getInputStream()) {
                    while (count < limit && SystemClock.elapsedRealtime() - begin < 12000) {
                        int n = stream.read(buffer, 0, Math.min(buffer.length, limit - count));
                        if (n < 0) break;
                        if (n == 0) continue;
                        count += n;
                    }
                }
                long duration = Math.max(1, SystemClock.elapsedRealtime() - begin);
                r.put("sampleBytes", count).put("durationMs", duration);
                if (count >= 16384) r.put("sampleMbps", count * 8.0 / duration / 1000.0);
            }
            return r;
        } finally {
            conn.disconnect();
        }
    }
}
