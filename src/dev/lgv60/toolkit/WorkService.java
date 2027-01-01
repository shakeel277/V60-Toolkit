package dev.lgv60.toolkit;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.IBinder;
import android.os.PowerManager;

/** Keeps Android from stopping the app while a backup or flash is running. */
public class WorkService extends Service {
    private static final int ID = 60;
    private static volatile WorkService me;
    private static volatile String title = "";
    private PowerManager.WakeLock wake;

    static void begin(Context c, String t) {
        title = t;
        Compat.channel(c, Compat.CHANNEL, c.getString(R.string.channel), 2);
        Compat.startForeground(c, new Intent(c, WorkService.class));
    }

    /**
     * Stops the service once it is really in the foreground. When a job ends before the service has
     * started, onStartCommand sees that nothing is running and stops by itself; stopping earlier
     * than that would make Android close the app.
     */
    static void end() { WorkService s = me; if (s != null) s.stopSelf(); }

    static void progress(String t, int percent) {
        WorkService s = me;
        if (s == null) return;
        ((NotificationManager) s.getSystemService(NOTIFICATION_SERVICE)).notify(ID, s.make(t, percent));
    }

    private Notification make(String t, int percent) {
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), Compat.IMMUTABLE);
        return Compat.builder(this, Compat.CHANNEL).setSmallIcon(R.drawable.ic_note).setContentTitle(t).setContentIntent(open)
            .setColor(android.graphics.Color.parseColor("#007D91")).setSubText("V60 Toolkit").setContentText(percent < 0 ? "Working…" : Math.min(100, percent) + "%").setOngoing(true).setOnlyAlertOnce(true).setProgress(100, Math.max(0, percent), percent < 0).build();
    }

    @Override public int onStartCommand(Intent i, int flags, int id) {
        startForeground(ID, make(title, -1));
        me = this;
        if (wake == null) {
            wake = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "v60toolkit:work");
            wake.acquire(3 * 60 * 60 * 1000L);
        }
        if (!Engine.busy()) stopSelf();
        return START_NOT_STICKY;
    }

    @Override public void onDestroy() {
        if (me == this) me = null;
        ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).cancel(ID);
        if (wake != null && wake.isHeld()) wake.release();
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent i) { return null; }
}
