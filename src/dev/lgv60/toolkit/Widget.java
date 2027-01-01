package dev.lgv60.toolkit;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** The home screen widget: the 18-piece ring, the last backup, and how many people are online. */
public class Widget extends AppWidgetProvider {
    @Override public void onUpdate(final Context c, AppWidgetManager m, int[] ids) {
        draw(c);
        final BroadcastReceiver.PendingResult r = goAsync();
        new Thread("widget") {
            @Override public void run() {
                try { Engine.get(c).widgetOnline(); } catch (Throwable offline) { /* the old number stays */ }
                draw(c);
                r.finish();
            }
        }.start();
    }

    static void draw(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        ComponentName me = new ComponentName(c, Widget.class);
        if (m == null || m.getAppWidgetIds(me).length == 0) return;
        SharedPreferences p = c.getSharedPreferences("app", 0);
        boolean ur = "ur".equals(p.getString("ui_lang", "en"));
        int saved = p.getInt("w_saved", 0);
        long last = p.getLong("w_last", 0), online = p.getLong("w_online", 0);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        v.setImageViewBitmap(R.id.w_ring, ring(saved));
        v.setTextViewText(R.id.w_count, Integer.toString(saved));
        v.setTextViewText(R.id.w_title, last == 0 ? ur ? "Abhi koi backup nahi" : "No backup yet" : ur ? "18 me se " + saved + " save" : saved + " of 18 saved");
        v.setTextViewText(R.id.w_last, last == 0 ? ur ? "Backup ke liye tap karein" : "Tap to make one" : (ur ? "Aakhri backup: " : "Last backup: ") + new SimpleDateFormat("d MMM, HH:mm", Locale.US).format(new Date(last)));
        v.setTextViewText(R.id.w_online, online + " online");
        v.setViewVisibility(R.id.w_online, online > 0 ? View.VISIBLE : View.GONE);
        v.setOnClickPendingIntent(R.id.w_root, PendingIntent.getActivity(c, 7, new Intent(c, MainActivity.class), Compat.IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        m.updateAppWidget(me, v);
    }

    private static Bitmap ring(int saved) {
        int s = 216;
        Bitmap b = Bitmap.createBitmap(s, s, Bitmap.Config.ARGB_8888);
        Canvas k = new Canvas(b);
        Paint on = new Paint(Paint.ANTI_ALIAS_FLAG), off = new Paint(Paint.ANTI_ALIAS_FLAG);
        on.setStyle(Paint.Style.STROKE);
        on.setStrokeWidth(22);
        on.setShader(new LinearGradient(0, 0, s, s, 0xfff7dca8, 0xffd9a35a, Shader.TileMode.CLAMP));
        off.setStyle(Paint.Style.STROKE);
        off.setStrokeWidth(22);
        off.setColor(0x33ffffff);
        RectF o = new RectF(15, 15, s - 15, s - 15);
        for (int i = 0; i < 18; i++) k.drawArc(o, -90 + i * 20 + 2.6f, 14.8f, false, i < saved ? on : off);
        return b;
    }
}
