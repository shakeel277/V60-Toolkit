package dev.lgv60.toolkit;

import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import dev.lgv60.toolkit.core.Io;
import dev.lgv60.toolkit.core.Shell;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** The apps on this phone, as the package manager knows them. */
final class Apps {
    /** System parts and root managers: their data belongs to this ROM and must not be moved around. */
    private static final Set<String> NEVER = new HashSet<String>(Arrays.asList("com.android.vending", "com.google.android.gms", "com.google.android.gsf", "com.topjohnwu.magisk", "me.weishu.kernelsu", "me.bmax.apatch", "moe.shizuku.privileged.api", "com.google.android.webview", "com.android.webview"));

    private Apps() {}

    static boolean mayTouch(Context c, ApplicationInfo a) {
        if (a.packageName.equals(c.getPackageName()) || NEVER.contains(a.packageName)) return false;
        if ((a.flags & ApplicationInfo.FLAG_SYSTEM) == 0) return true;
        // Preinstalled apps that were updated and have an icon, such as WhatsApp or YouTube on some ROMs.
        return (a.flags & ApplicationInfo.FLAG_UPDATED_SYSTEM_APP) != 0 && c.getPackageManager().getLaunchIntentForPackage(a.packageName) != null;
    }

    static JSONArray list(Context c) throws JSONException {
        PackageManager pm = c.getPackageManager();
        JSONArray r = new JSONArray();
        for (PackageInfo p : pm.getInstalledPackages(0)) {
            if (p.applicationInfo == null || !mayTouch(c, p.applicationInfo)) continue;
            r.put(new JSONObject().put("pkg", p.packageName).put("label", String.valueOf(p.applicationInfo.loadLabel(pm))).put("version", p.versionName == null ? "" : p.versionName).put("code", p.versionCode).put("uid", p.applicationInfo.uid).put("size", apkSize(p.applicationInfo)));
        }
        return r;
    }

    static List<String> apks(ApplicationInfo a) {
        List<String> l = new ArrayList<String>();
        l.add(a.sourceDir);
        if (a.splitSourceDirs != null) l.addAll(Arrays.asList(a.splitSourceDirs));
        return l;
    }

    private static long apkSize(ApplicationInfo a) {
        long n = 0;
        for (String f : apks(a)) n += new File(f).length();
        return n;
    }

    /** What goes into the backup file about the app. */
    static JSONObject describe(Context c, PackageInfo p) throws JSONException {
        PackageManager pm = c.getPackageManager();
        JSONArray perms = new JSONArray();
        if (p.requestedPermissions != null) for (int i = 0; i < p.requestedPermissions.length; i++) {
            if ((p.requestedPermissionsFlags[i] & PackageInfo.REQUESTED_PERMISSION_GRANTED) == 0) continue;
            try { if ((pm.getPermissionInfo(p.requestedPermissions[i], 0).protectionLevel & 15) == 1) perms.put(p.requestedPermissions[i]); } catch (PackageManager.NameNotFoundException gone) { /* not known to this ROM */ }
        }
        String from = null;
        try { from = pm.getInstallerPackageName(p.packageName); } catch (IllegalArgumentException e) { /* just removed */ }
        return new JSONObject().put("pkg", p.packageName).put("label", String.valueOf(p.applicationInfo.loadLabel(pm))).put("version", p.versionName == null ? "" : p.versionName).put("code", p.versionCode).put("installer", from == null ? "" : from).put("perms", perms);
    }

    private static final Map<String, byte[]> ICONS = new HashMap<String, byte[]>();

    static byte[] icon(Context c, String pkg) {
        synchronized (ICONS) { if (ICONS.containsKey(pkg)) return ICONS.get(pkg); }
        try {
            Drawable d = c.getPackageManager().getApplicationIcon(pkg);
            Bitmap b = Bitmap.createBitmap(108, 108, Bitmap.Config.ARGB_8888);
            d.setBounds(0, 0, 108, 108);
            d.draw(new Canvas(b));
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            b.compress(Bitmap.CompressFormat.PNG, 100, o);
            synchronized (ICONS) { if (ICONS.size() > 400) ICONS.clear(); ICONS.put(pkg, o.toByteArray()); }
            return o.toByteArray();
        } catch (Exception e) { return null; }
    }

    static int installed(Context c, String pkg) {
        try { return c.getPackageManager().getPackageInfo(pkg, 0).versionCode; } catch (PackageManager.NameNotFoundException e) { return -1; }
    }

    /** Size of each app's private data, in bytes. Without root there is none to be seen. */
    static JSONObject sizes(Shell sh, boolean full) throws Exception {
        JSONObject r = new JSONObject();
        if (full) for (String l : sh.run("cd " + dev.lgv60.toolkit.core.AppPack.data + " && du -s -k * 2>/dev/null").text.split("\n")) {
            String[] f = l.trim().split("\\s+");
            if (f.length == 2) try { r.put(f[1], Long.parseLong(f[0]) * 1024); } catch (NumberFormatException skip) { /* not a size line */ }
        }
        return r;
    }

    /**
     * How many keys each app keeps in the phone's secure hardware. Those keys cannot be copied by anyone, so an app that
     * locks its login with them asks for it again after it was removed or the ROM was changed.
     */
    static Map<Integer, Integer> keys(Context c, Shell sh) {
        Map<Integer, Integer> r = new HashMap<Integer, Integer>();
        File f = new File(c.getCacheDir(), "keys.sqlite"), w = new File(c.getCacheDir(), "keys.sqlite-wal");
        SQLiteDatabase db = null;
        try {
            if (copy(sh, "/data/misc/keystore/persistent.sqlite", f)) {
                copy(sh, "/data/misc/keystore/persistent.sqlite-wal", w);
                db = SQLiteDatabase.openDatabase(f.getPath(), null, SQLiteDatabase.OPEN_READWRITE);
                Cursor q = db.rawQuery("SELECT namespace, count(*) FROM keyentry WHERE domain = 0 GROUP BY namespace", null);
                while (q.moveToNext()) r.put(q.getInt(0), q.getInt(1));
                q.close();
            } else for (String l : sh.run("ls /data/misc/keystore/user_0 2>/dev/null").text.split("\n")) {
                int i = l.indexOf('_');
                if (i > 0 && l.contains("_USRPKEY_")) try { int u = Integer.parseInt(l.substring(0, i)); r.put(u, r.containsKey(u) ? r.get(u) + 1 : 1); } catch (NumberFormatException skip) { /* another kind of file */ }
            }
        } catch (Exception e) {
            android.util.Log.i("V60Toolkit", "keystore list not readable: " + e);
        } finally {
            if (db != null) db.close();
            for (String x : new String[] {"", "-wal", "-shm", "-journal"}) new File(f.getPath() + x).delete();
        }
        return r;
    }

    private static boolean copy(Shell sh, String from, File to) throws Exception {
        Shell.Proc p = sh.start("cat " + from + " 2>/dev/null");
        try {
            byte[] b = Io.readAll(p.out());
            if (b.length == 0) return false;
            FileOutputStream o = new FileOutputStream(to);
            try { o.write(b); } finally { Io.close(o); }
            return true;
        } finally { p.kill(); }
    }
}
