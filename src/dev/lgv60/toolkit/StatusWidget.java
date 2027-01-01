package dev.lgv60.toolkit;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.widget.RemoteViews;

/** Read-only launcher widget. Updates are scheduled by Android, not a persistent service. */
public class StatusWidget extends AppWidgetProvider {
    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { draw(c); }

    static void draw(Context c) {
        try {
            AppWidgetManager m = AppWidgetManager.getInstance(c);
            ComponentName me = new ComponentName(c, StatusWidget.class);
            if (m == null || m.getAppWidgetIds(me).length == 0) return;
            StatusSnapshot s = StatusSnapshot.read(c);
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.status_widget);
            v.setTextViewText(R.id.sw_title, s.ur ? "V60 Phone status" : "V60 Device status");
            v.setTextViewText(R.id.sw_battery, s.batteryText());
            v.setTextViewText(R.id.sw_storage, s.storageText());
            v.setTextViewText(R.id.sw_backup, s.backupText());
            v.setTextViewText(R.id.sw_last, s.lastText());
            v.setTextViewText(R.id.sw_read, s.readText());
            Intent intent = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            v.setOnClickPendingIntent(R.id.sw_root, PendingIntent.getActivity(c, 83, intent,
                Compat.IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
            m.updateAppWidget(me, v);
        } catch (RuntimeException ignored) { }
    }

    /** Called solely after a user's explicit request. Launcher must support widget pinning. */
    static boolean requestPin(Context c) {
        try {
            AppWidgetManager m = AppWidgetManager.getInstance(c);
            if (m == null) return false;
            return Boolean.TRUE.equals(AppWidgetManager.class.getMethod("requestPinAppWidget",
                ComponentName.class, Bundle.class, PendingIntent.class).invoke(m,
                new ComponentName(c, StatusWidget.class), null, null));
        } catch (Exception ignored) { return false; }
    }
}
