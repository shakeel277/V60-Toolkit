package dev.lgv60.toolkit;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Build;
import android.os.Environment;

/** Calls that are newer than the Android 6 SDK this project compiles against. */
final class Compat {
    static final String CHANNEL = "work", NEWS = "news";
    static final int IMMUTABLE = 1 << 26;
    static final int MUTABLE = 1 << 25;

    private Compat() {}

    static boolean allFiles() {
        if (Build.VERSION.SDK_INT < 30) return true;
        try { return (Boolean) Environment.class.getMethod("isExternalStorageManager").invoke(null); } catch (Exception e) { return false; }
    }

    static void channel(Context c, String id, String name, int level) {
        try {
            Class<?> k = Class.forName("android.app.NotificationChannel");
            Object ch = k.getConstructor(String.class, CharSequence.class, int.class).newInstance(id, name, level);
            NotificationManager.class.getMethod("createNotificationChannel", k).invoke(c.getSystemService(Context.NOTIFICATION_SERVICE), ch);
        } catch (Exception e) { android.util.Log.w("V60Toolkit", "channel", e); }
    }

    static Notification.Builder builder(Context c, String channel) {
        try { return Notification.Builder.class.getConstructor(Context.class, String.class).newInstance(c, channel); } catch (Exception e) { return new Notification.Builder(c); }
    }

    /** One message in the notification shade. Tapping it opens the app. */
    static void tell(Context c, int id, String title, String text) { tell(c, id, title, text, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP)); }

    static void tell(Context c, int id, String title, String text, Intent to) {
        channel(c, NEWS, c.getString(R.string.channel_news), 3);
        Notification n = builder(c, NEWS).setSmallIcon(R.drawable.ic_note).setContentTitle(title).setContentText(text).setStyle(new Notification.BigTextStyle().bigText(text)).setColor(android.graphics.Color.parseColor("#007D91")).setSubText("V60 Toolkit").setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(c, id, to, IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT)).build();
        ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).notify(id, n);
    }

    static void startForeground(Context c, Intent i) {
        try { Context.class.getMethod("startForegroundService", Intent.class).invoke(c, i); } catch (Exception e) { android.util.Log.w("V60Toolkit", "service", e); }
    }

    /** exported matters only for broadcasts from other apps; all of ours come from the system or from us. */
    static void register(Context c, BroadcastReceiver r, IntentFilter f) {
        if (Build.VERSION.SDK_INT >= 33) {
            try { Context.class.getMethod("registerReceiver", BroadcastReceiver.class, IntentFilter.class, int.class).invoke(c, r, f, 4); return; } catch (Exception e) { android.util.Log.w("V60Toolkit", "receiver", e); }
        }
        c.registerReceiver(r, f);
    }

    /** A broadcast back to this app that the system may add its answer to. */
    static PendingIntent reply(Context c, String action, int id) {
        return PendingIntent.getBroadcast(c, id, new Intent(action).setPackage(c.getPackageName()), Build.VERSION.SDK_INT >= 31 ? MUTABLE | PendingIntent.FLAG_UPDATE_CURRENT : PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static boolean notifyAllowed(Context c) {
        try { return (Boolean) NotificationManager.class.getMethod("areNotificationsEnabled").invoke(c.getSystemService(Context.NOTIFICATION_SERVICE)); } catch (Exception e) { return true; }
    }
}
