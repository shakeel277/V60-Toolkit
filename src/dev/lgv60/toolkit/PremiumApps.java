package dev.lgv60.toolkit;

import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Environment;
import android.provider.DocumentsContract;
import dev.lgv60.toolkit.core.Fail;
import dev.lgv60.toolkit.core.PremiumStorage;
import java.io.*;
import java.util.*;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.json.JSONArray;
import org.json.JSONObject;

/** Local package-manager inventory only; no privileged access, telemetry, app data reads or package-manager commands. */
final class PremiumApps {
    private static final int MAX_APPS = 600;
    private static final int MAX_PERMISSIONS = 200;
    private static final String PRODUCTION = "dev.lgv60.toolkit";
    private static final String ANDROID_PERMISSION = "android.permission.";

    private PremiumApps() {}

    static boolean preview(Context c) { return !PRODUCTION.equals(c.getPackageName()); }
    static void ensureProduction(Context c) throws Fail {
        if (preview(c)) throw new Fail("E_OTHER", "Unavailable in isolated Preview");
    }

    private static String shortText(String s, int n) {
        return s == null ? "" : s.length() > n ? s.substring(0, n) : s;
    }

    private static boolean validPackage(String s) {
        return s != null && s.length() <= 255 && s.matches("[A-Za-z0-9_]+(?:\\.[A-Za-z0-9_]+)*");
    }

    private static boolean system(ApplicationInfo a) {
        return (a.flags & (ApplicationInfo.FLAG_SYSTEM | ApplicationInfo.FLAG_UPDATED_SYSTEM_APP)) != 0;
    }

    private static boolean canUninstall(Context c, ApplicationInfo a) {
        return !system(a) && (a.flags & ApplicationInfo.FLAG_PERSISTENT) == 0 && Apps.mayTouch(c, a);
    }

    /** A group names the permission, not actual use. Privileged/special grants depend on AppOps and are not claimed. */
    static String category(String permission) {
        if (permission == null || !permission.startsWith(ANDROID_PERMISSION)) return "";
        String p = permission.substring(ANDROID_PERMISSION.length());
        if (p.equals("CAMERA")) return "camera";
        if (p.equals("RECORD_AUDIO")) return "microphone";
        if (p.equals("ACCESS_FINE_LOCATION") || p.equals("ACCESS_COARSE_LOCATION") || p.equals("ACCESS_BACKGROUND_LOCATION")) return "location";
        if (p.equals("READ_CONTACTS") || p.equals("WRITE_CONTACTS") || p.equals("GET_ACCOUNTS")) return "contacts";
        if (p.equals("READ_CALENDAR") || p.equals("WRITE_CALENDAR")) return "calendar";
        if (p.equals("READ_SMS") || p.equals("RECEIVE_SMS") || p.equals("SEND_SMS") || p.equals("RECEIVE_MMS") || p.equals("RECEIVE_WAP_PUSH")) return "messages";
        if (p.equals("READ_PHONE_STATE") || p.equals("READ_PHONE_NUMBERS") || p.equals("CALL_PHONE") || p.equals("READ_CALL_LOG") || p.equals("WRITE_CALL_LOG") || p.equals("ANSWER_PHONE_CALLS") || p.equals("ADD_VOICEMAIL")) return "phone";
        if (p.equals("READ_EXTERNAL_STORAGE") || p.equals("WRITE_EXTERNAL_STORAGE") || p.equals("MANAGE_EXTERNAL_STORAGE") || p.startsWith("READ_MEDIA_")) return "storage";
        if (p.equals("BODY_SENSORS") || p.equals("BODY_SENSORS_BACKGROUND") || p.equals("ACTIVITY_RECOGNITION")) return "sensors";
        if (p.equals("BLUETOOTH_SCAN") || p.equals("BLUETOOTH_CONNECT") || p.equals("BLUETOOTH_ADVERTISE") || p.equals("NEARBY_WIFI_DEVICES")) return "nearby";
        if (p.equals("POST_NOTIFICATIONS")) return "notifications";
        if (special(permission)) return "special";
        return "";
    }
    private static boolean special(String permission) {
        return (ANDROID_PERMISSION + "MANAGE_EXTERNAL_STORAGE").equals(permission)
            || (ANDROID_PERMISSION + "SYSTEM_ALERT_WINDOW").equals(permission)
            || (ANDROID_PERMISSION + "WRITE_SETTINGS").equals(permission)
            || (ANDROID_PERMISSION + "PACKAGE_USAGE_STATS").equals(permission)
            || (ANDROID_PERMISSION + "REQUEST_INSTALL_PACKAGES").equals(permission)
            || (ANDROID_PERMISSION + "REQUEST_DELETE_PACKAGES").equals(permission)
            || (ANDROID_PERMISSION + "QUERY_ALL_PACKAGES").equals(permission)
            || (ANDROID_PERMISSION + "BIND_ACCESSIBILITY_SERVICE").equals(permission)
            || (ANDROID_PERMISSION + "BIND_NOTIFICATION_LISTENER_SERVICE").equals(permission);
    }
    private static JSONObject permission(String perm, int flag, boolean known) throws Exception {
        return new JSONObject().put("name", shortText(perm, 255)).put("category", category(perm))
            .put("special", special(perm))
            .put("granted", known && !special(perm) ? Boolean.valueOf((flag & PackageInfo.REQUESTED_PERMISSION_GRANTED) != 0) : JSONObject.NULL);
    }
    private static List<File> apkFiles(ApplicationInfo a) throws Fail {
        if (a.sourceDir == null || a.sourceDir.isEmpty()) throw new Fail("E_READ", "Installed APK");
        List<File> files = new ArrayList<File>();
        files.add(new File(a.sourceDir));
        if (a.splitSourceDirs != null) {
            if (a.splitSourceDirs.length > 128) throw new Fail("E_OTHER", "Too many APK components");
            for (String p : a.splitSourceDirs) {
                if (p == null) throw new Fail("E_READ", "APK component");
                files.add(new File(p));
            }
        }
        for (File f : files) {
            if (!f.isFile() || !f.canRead() || !f.getName().endsWith(".apk") || f.length() <= 0)
                throw new Fail("E_READ", "APK component unavailable");
        }
        return files;
    }
    private static long apkSize(ApplicationInfo a) {
        try {
            long total = 0;
            for (File f : apkFiles(a)) {
                long size = f.length();
                if (Long.MAX_VALUE - total < size) return -1;
                total += size;
            }
            return total;
        } catch (Exception ignored) { return -1; }
    }

    private static JSONObject info(Context c, PackageInfo p) throws Exception {
        ApplicationInfo a = p.applicationInfo;
        PackageManager pm = c.getPackageManager();
        String label;
        try { label = String.valueOf(a.loadLabel(pm)); } catch (RuntimeException ex) { label = p.packageName; }
        JSONArray permissions = new JSONArray();
        int count = p.requestedPermissions == null ? 0 : p.requestedPermissions.length;
        // Sensitive rows come first so a bounded response doesn't silently prioritize unimportant declaration names.
        ArrayList<Integer> order = new ArrayList<Integer>();
        for (int i = 0; i < count; i++) if (!category(p.requestedPermissions[i]).isEmpty()) order.add(i);
        for (int i = 0; i < count; i++) if (category(p.requestedPermissions[i]).isEmpty()) order.add(i);
        for (int i : order) {
            if (permissions.length() >= MAX_PERMISSIONS) break;
            boolean known = p.requestedPermissionsFlags != null && i < p.requestedPermissionsFlags.length;
            permissions.put(permission(p.requestedPermissions[i], known ? p.requestedPermissionsFlags[i] : 0, known));
        }
        long size = apkSize(a);
        return new JSONObject().put("pkg", p.packageName).put("label", shortText(label, 120))
            .put("version", shortText(p.versionName, 80)).put("updated", p.lastUpdateTime)
            .put("system", system(a)).put("enabled", a.enabled).put("size", size)
            .put("split", a.splitSourceDirs != null && a.splitSourceDirs.length > 0)
            .put("canExport", size > 0).put("canUninstall", canUninstall(c, a))
            .put("permissionCount", count).put("permissionsPartial", permissions.length() < count).put("permissions", permissions);
    }

    static JSONObject inventory(Context c) throws Exception {
        if (preview(c)) return sampleInventory();
        List<PackageInfo> packages = new ArrayList<PackageInfo>(c.getPackageManager().getInstalledPackages(PackageManager.GET_PERMISSIONS));
        // User-installed packages first; don't hide protected system rows.
        Collections.sort(packages, new Comparator<PackageInfo>() {
            @Override public int compare(PackageInfo x, PackageInfo y) {
                int a = x.applicationInfo == null || system(x.applicationInfo) ? 1 : 0;
                int b = y.applicationInfo == null || system(y.applicationInfo) ? 1 : 0;
                return a != b ? a - b : x.packageName.compareTo(y.packageName);
            }
        });
        JSONArray items = new JSONArray();
        int skipped = 0, seen = 0;
        for (PackageInfo p : packages) {
            if (p.applicationInfo == null || !validPackage(p.packageName)) continue;
            seen++;
            if (items.length() >= MAX_APPS) continue;
            try { items.put(info(c, p)); }
            catch (PackageManager.NameNotFoundException gone) { skipped++; }
            catch (RuntimeException ignored) { skipped++; }
        }
        return new JSONObject().put("sample", false).put("apps", items).put("shown", items.length())
            .put("totalVisible", seen).put("partial", seen > items.length() || skipped > 0);
    }

    private static JSONObject sampleApp(String label, String pkg, long size, boolean split, boolean system, String[] perms, boolean[] granted) throws Exception {
        JSONArray list = new JSONArray();
        for (int i = 0; i < perms.length; i++) list.put(permission(ANDROID_PERMISSION + perms[i], granted[i] ? PackageInfo.REQUESTED_PERMISSION_GRANTED : 0, true));
        return new JSONObject().put("pkg", pkg).put("label", label).put("version", "Sample 1.0").put("updated", 0)
            .put("system", system).put("enabled", true).put("size", size).put("split", split)
            .put("canExport", false).put("canUninstall", false).put("permissionCount", perms.length).put("permissionsPartial", false).put("permissions", list);
    }

    private static JSONObject sampleInventory() throws Exception {
        JSONArray items = new JSONArray()
            .put(sampleApp("Sample Camera", "example.preview.camera", 24L * 1024 * 1024, false, false, new String[]{"CAMERA","RECORD_AUDIO","ACCESS_FINE_LOCATION"}, new boolean[]{true,false,false}))
            .put(sampleApp("Sample Maps", "example.preview.maps", 60L * 1024 * 1024, true, false, new String[]{"ACCESS_FINE_LOCATION","ACCESS_BACKGROUND_LOCATION"}, new boolean[]{true,false}))
            .put(sampleApp("Sample System Tools", "example.preview.tools", 8L * 1024 * 1024, false, true, new String[]{"MANAGE_EXTERNAL_STORAGE","POST_NOTIFICATIONS"}, new boolean[]{false,true}));
        return new JSONObject().put("sample", true).put("apps", items).put("shown", items.length()).put("totalVisible", items.length()).put("partial", false);
    }

    private static PackageInfo installed(Context c, String pkg) throws Exception {
        if (!validPackage(pkg)) throw new Fail("E_OTHER", "Invalid package");
        try {
            PackageInfo p = c.getPackageManager().getPackageInfo(pkg, 0);
            if (p.applicationInfo == null || !pkg.equals(p.packageName)) throw new Fail("E_OTHER", "Package unavailable");
            return p;
        } catch (PackageManager.NameNotFoundException e) { throw new Fail("E_OTHER", "App no longer installed"); }
    }

    /** Android displays and owns the final confirmation. No system-app removal, shell, force or debloat command. */
    static Intent uninstallIntent(Context c, String pkg) throws Exception {
        ensureProduction(c);
        PackageInfo p = installed(c, pkg);
        if (!canUninstall(c, p.applicationInfo)) throw new Fail("E_OTHER", "Protected or system package");
        return new Intent(Intent.ACTION_UNINSTALL_PACKAGE, Uri.fromParts("package", p.packageName, null));
    }

    /** Engine hands in a single-use SAF ACTION_CREATE_DOCUMENT URI. No arbitrary path or raw application data. */
    static void export(Context c, String pkg, boolean split, long updated, Uri to, UiJob j) throws Exception {
        ensureProduction(c);
        if (to == null || !"content".equals(to.getScheme())) throw new Fail("E_NO_PICKER");
        boolean finished = false;
        Exception failure = null;
        try {
            PackageInfo p = installed(c, pkg);
            List<File> files = apkFiles(p.applicationInfo);
            if ((files.size() > 1) != split || p.lastUpdateTime != updated) throw new Fail("E_OTHER", "Installed app changed; refresh inventory");
            long total = 0;
            for (File f : files) {
                if (Long.MAX_VALUE - total < f.length()) throw new Fail("E_OTHER", "APK size unavailable");
                total += f.length();
            }
            long done = 0;
            j.check();
            j.emit("phase", "phase", "premiumAppsExport", "name", "");
            try (OutputStream raw = c.getContentResolver().openOutputStream(to, "wt")) {
                if (raw == null) throw new Fail("E_CLOUD_WRITE");
                if (!split) {
                    done = copy(files.get(0), raw, done, total, j);
                    raw.flush();
                } else {
                    // No original filesystem paths or app data appear in the archive.
                    try (ZipOutputStream zip = new ZipOutputStream(new FilterOutputStream(raw) {
                        @Override public void close() throws IOException { flush(); }
                    })) {
                        zip.setLevel(0);
                        for (int i = 0; i < files.size(); i++) {
                            j.check();
                            ZipEntry z = new ZipEntry(i == 0 ? "base.apk" : String.format(Locale.ROOT, "split-%03d.apk", i));
                            z.setTime(0);
                            zip.putNextEntry(z);
                            done = copy(files.get(i), zip, done, total, j);
                            zip.closeEntry();
                        }
                        zip.finish();
                    }
                }
            }
            j.check();
            if (done != total || installed(c, pkg).lastUpdateTime != updated)
                throw new Fail("E_OTHER", "Installed app changed during export");
            finished = true;
            j.emit("result", "exported", true, "split", split, "size", total);
        } catch (Exception ex) {
            failure = ex instanceof Fail ? ex : new Fail("E_CLOUD_WRITE");
        } finally {
            // A failed/cancelled export may leave a partial document only if its provider refuses removal.
            if (!finished) {
                boolean clean = false;
                try { clean = DocumentsContract.deleteDocument(c.getContentResolver(), to); } catch (Exception ignored) {}
                if (!clean) failure = new Fail("E_OTHER", "Export incomplete; chosen destination may contain a partial file");
            }
        }
        if (failure != null) throw failure;
    }

    private static long copy(File f, OutputStream out, long done, long total, UiJob j) throws Exception {
        long length = f.length(), modified = f.lastModified(), count = 0;
        byte[] buf = new byte[128 * 1024];
        try (InputStream in = new FileInputStream(f)) {
            int n;
            while ((n = in.read(buf)) != -1) {
                j.check();
                if (count + n > length || done + n > total) throw new Fail("E_OTHER", "APK changed while reading");
                out.write(buf, 0, n);
                count += n;
                done += n;
                j.emit("bytes", "all", done, "total", total);
            }
        }
        if (count != length || f.length() != length || f.lastModified() != modified) throw new Fail("E_OTHER", "APK changed while reading");
        return done;
    }

    static JSONObject storage(Context c, String scope) throws Exception {
        if (!"downloads".equals(scope) && !"backups".equals(scope)) throw new Fail("E_OTHER", "Invalid scan scope");
        if (preview(c)) return PremiumStorage.sample(scope);
        File root = "downloads".equals(scope) ? Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS) : Engine.folder();
        return PremiumStorage.scan(root, scope);
    }
}
