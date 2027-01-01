package dev.lgv60.toolkit;

import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.os.BatteryManager;
import android.os.Environment;
import android.os.StatFs;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Read-only Android status for launcher widgets and Quick Settings. No I/O to network or phone partitions. */
final class StatusSnapshot {
    final int battery, saved;
    final long free, last, readAt;
    final boolean ur, plugged;

    private StatusSnapshot(int battery, long free, int saved, long last, long readAt, boolean ur, boolean plugged) {
        this.battery = battery; this.free = free; this.saved = saved; this.last = last;
        this.readAt = readAt; this.ur = ur; this.plugged = plugged;
    }

    static StatusSnapshot read(Context c) {
        int battery = -1, saved = -1; long free = -1, last = 0; boolean plugged = false, ur = false;
        try {
            Intent i = c.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (i != null) {
                int level = i.getIntExtra(BatteryManager.EXTRA_LEVEL, -1), scale = i.getIntExtra(BatteryManager.EXTRA_SCALE, -1);
                if (level >= 0 && scale > 0 && level <= scale) battery = Math.round(100f * level / scale);
                plugged = i.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0;
            }
        } catch (RuntimeException ignored) { }
        try { free = new StatFs(Environment.getDataDirectory().getPath()).getAvailableBytes(); } catch (RuntimeException ignored) { }
        try {
            SharedPreferences p = c.getSharedPreferences("app", 0);
            ur = "ur".equals(p.getString("ui_lang", "en"));
            // Existing Engine.history writes both keys after it reads recorded backups.
            if (p.contains("w_saved") && p.contains("w_last")) {
                int n = p.getInt("w_saved", -1); long t = p.getLong("w_last", 0);
                if (n >= 0 && n <= 18 && t >= 0) { saved = n; last = t; }
            }
        } catch (RuntimeException ignored) { }
        return new StatusSnapshot(battery, free, saved, last, System.currentTimeMillis(), ur, plugged);
    }

    String batteryText() {
        return (ur ? "Battery: " : "Battery: ") + (battery < 0 ? "—" : battery + "%") +
            (plugged && battery >= 0 ? (ur ? " · charge" : " · charging") : "");
    }

    String freeShort() {
        if (free < 0) return "—";
        if (free >= 1073741824L) return String.format(Locale.US, "%.1f GB", free / 1073741824.0);
        return String.format(Locale.US, "%.0f MB", free / 1048576.0);
    }

    String storageText() { return (ur ? "Khali storage: " : "Free storage: ") + freeShort(); }
    String backupShort() { return saved < 0 ? "—" : saved + "/18"; }
    String backupText() {
        return saved < 0 ? (ur ? "Backup record nahi mila" : "Backup record unavailable") :
            (ur ? backupShort() + " backup record" : backupShort() + " recorded copies");
    }
    String lastText() {
        if (saved < 0) return ur ? "Status dobara app mein dekhein" : "Open Toolkit to refresh";
        if (last <= 0L) return ur ? "Aakhri backup ka waqt nahi mila" : "No recorded backup time";
        return (ur ? "Aakhri backup: " : "Last recorded: ") + stamp(last);
    }
    String readText() { return (ur ? "Read kiya: " : "Read: ") + new SimpleDateFormat("HH:mm", Locale.US).format(new Date(readAt)); }
    private static String stamp(long when) { return new SimpleDateFormat("d MMM, HH:mm", Locale.US).format(new Date(when)); }
}
