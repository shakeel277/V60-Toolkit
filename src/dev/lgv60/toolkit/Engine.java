package dev.lgv60.toolkit;

import android.app.ActivityManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.res.AssetManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.os.StatFs;
import dev.lgv60.toolkit.core.Adb;
import dev.lgv60.toolkit.core.AppPack;
import dev.lgv60.toolkit.core.CloudBox;
import dev.lgv60.toolkit.core.DataPack;
import dev.lgv60.toolkit.core.GlobalShell;
import dev.lgv60.toolkit.core.Radio;
import dev.lgv60.toolkit.core.Safe;
import dev.lgv60.toolkit.core.AdbKey;
import dev.lgv60.toolkit.core.AdbShell;
import dev.lgv60.toolkit.core.Backup;
import dev.lgv60.toolkit.core.BackupVault;
import dev.lgv60.toolkit.core.Edl;
import dev.lgv60.toolkit.core.Erase;
import dev.lgv60.toolkit.core.FastRom;
import dev.lgv60.toolkit.core.Health;
import dev.lgv60.toolkit.core.LanShare;
import dev.lgv60.toolkit.core.Suite;
import dev.lgv60.toolkit.core.Img;
import dev.lgv60.toolkit.core.Loader;
import dev.lgv60.toolkit.core.Logs;
import dev.lgv60.toolkit.core.Rom;
import dev.lgv60.toolkit.core.Cloud;
import dev.lgv60.toolkit.core.UpdateTrack;
import dev.lgv60.toolkit.core.ReleaseCheck;
import dev.lgv60.toolkit.core.Fail;
import dev.lgv60.toolkit.core.Fastboot;
import dev.lgv60.toolkit.core.FileKind;
import dev.lgv60.toolkit.core.Flash;
import dev.lgv60.toolkit.core.GitHub;
import dev.lgv60.toolkit.core.Io;
import dev.lgv60.toolkit.core.Part;
import dev.lgv60.toolkit.core.Phone;
import dev.lgv60.toolkit.core.Shell;
import dev.lgv60.toolkit.core.Src;
import dev.lgv60.toolkit.core.UsbPipe;
import dev.lgv60.toolkit.core.Vault;
import dev.lgv60.toolkit.core.Web;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Everything the interface can ask for. Lives as long as the process, so a job survives a screen rotation. */
final class Engine {
    interface Ui {
        void push(String type, String json);
        /** Shows one of Android's own screens. False when this app is not in front, so nothing could be shown. */
        boolean show(Intent i);
    }
    interface Work { void run(UiJob job) throws Exception; }

    private static Engine me;
    private static volatile Ui ui;
    private static volatile UiJob job;
    private static volatile boolean running;

    private final Context c;
    private final SharedPreferences prefs;
    private final UsbLink usb;
    private final Map<String, Src> picked = new java.util.LinkedHashMap<String, Src>();
    private int nextPick = 1;
    private Adb adb;
    private AdbShell remote;
    private Fastboot boot;
    private Edl edl;
    private LanShare lan;
    private JSONObject usbInfo;
    private String chipId = "", serialId = "";

    static synchronized Engine get(Context c) {
        if (me == null) me = new Engine(c.getApplicationContext());
        return me;
    }

    static void attach(Ui u) { ui = u; }
    /** A new screen may already be there when the old one goes. */
    static void detach(Ui u) { if (ui == u) ui = null; }
    static boolean busy() { return running; }

    static void push(String type, JSONObject o) {
        Ui u = ui;
        if (u != null) u.push(type, o == null ? "null" : o.toString());
    }

    private Engine(Context c) {
        this.c = c;
        prefs = c.getSharedPreferences("app", 0);
        chipId = prefs.getString("chipId", "");
        serialId = prefs.getString("serialId", "");
        usb = new UsbLink(c, new UsbLink.Changed() {
            @Override public void run(boolean attached) { if (!attached) dropIfGone(); push("usb", null); }
        });
        Compat.register(c, new BroadcastReceiver() { @Override public void onReceive(Context x, Intent i) { onInstall(i); } }, new IntentFilter(INSTALLED));
        Compat.register(c, new BroadcastReceiver() { @Override public void onReceive(Context x, Intent i) { answers.offer(i); } }, new IntentFilter(ASKED));
        ShizukuLink.onChange = new Runnable() {
            @Override public void run() {
                push("env", null);
                if (prefs.contains("pp_old") && !running && ShizukuLink.allowed()) new Thread("check-on") { @Override public void run() { if (!running) checkOn(ShizukuLink.shell(Engine.this.c)); } }.start();
            }
        };
    }

    // ---- entry point ----

    Object call(String m, JSONObject a) throws Exception {
        if (PremiumDevice.handles(m)) return PremiumDevice.call(c, m, a);
        if (m.equals("moduleManagerInstalled")) return ModuleManager.installed(c, local(true));
        if (m.equals("moduleManagerCheckUpdate")) return ModuleManager.checkUpdate(c, local(true), a);
        if (m.equals("moduleManagerInspect")) return a.has("downloadId") ? ModuleManager.inspectDownloaded(c, a.getString("downloadId")) : ModuleManager.inspect(c, src(a));
        if (m.equals("moduleManagerInstall")) {
            if (running) throw new Fail("E_BUSY");
            final Src s = a.has("downloadId") ? null : src(a);
            final Shell sh = local(true);
            return start("moduleManagerInstall", a, new Work() { @Override public void run(UiJob j) throws Exception {
                if (s == null) ModuleManager.installDownloaded(c, sh, a, j); else ModuleManager.install(c, sh, s, a, j);
            } });
        }
        if (m.startsWith("moduleManager")) return ModuleManager.publicCall(m, a);
        if (m.equals("premiumAppsInventory")) return PremiumApps.inventory(c);
        if (m.equals("premiumAppsStorage")) { if (!PremiumApps.preview(c) && !storageOk()) throw new Fail("E_STORAGE"); return PremiumApps.storage(c, a.getString("scope")); }
        if (m.equals("premiumAppsUninstall")) {
            final Intent i = PremiumApps.uninstallIntent(c, a.getString("pkg")); Ui u = ui;
            if (u == null || !u.show(i)) throw new Fail("E_INSTALL"); return null;
        }
        if (m.equals("premiumAppsExport")) {
            PremiumApps.ensureProduction(c);
            if (running) throw new Fail("E_BUSY");
            final Uri to = takeCreatedPlace(a); final String pkg = a.getString("pkg");
            final boolean split = a.getBoolean("split"); final long updated = a.getLong("updated");
            return start("premiumAppsExport", a, new Work() { @Override public void run(UiJob j) throws Exception {
                PremiumApps.export(c, pkg, split, updated, to, j);
            } });
        }
        if (m.equals("premiumGuidesExport")) { if (running) throw new Fail("E_BUSY"); return PremiumGuides.export(c, takeCreatedPlace(a), a); }
        if (m.equals("vaultList")) return backupVault().list();
        if (m.equals("vaultSeal") || m.equals("vaultVerify") || m.equals("vaultRestore")) return vaultWork(m, a);
        if (m.equals("updateVerify")) { JSONObject result = new JSONObject(); verifiedUpdate(a, result, false); return result; }
        if (m.equals("smartDownloadExport")) {
            if (running) throw new Fail("E_BUSY");
            final Uri to = takeCreatedPlace(a);
            final String id = a.getString("id");
            return start("smartDownloadExport", a, new Work() { @Override public void run(UiJob j) throws Exception { SmartDownloads.export(c, id, to, j); } });
        }
        if (m.startsWith("smartDownload")) return SmartDownloads.call(c, m, a);
        if (m.equals("env")) return env();
        if (m.equals("deviceLab")) return DeviceLab.snapshot(c);
        if (m.equals("deviceLabProbe")) return DeviceLab.probe();
        if (m.equals("hardwareLab")) return HardwareLab.snapshot(c);
        if (m.equals("romLabHash")) { final Src s = src(a); return start("romLabHash", a, new Work() { @Override public void run(UiJob j) throws Exception { j.emit("phase", "phase", "check", "name", s.name); JSONObject r = AppPack.inspect(s, j); j.emit("result", "sha256", r.getString("sha256"), "bad", r.getJSONArray("bad"), "zip", r.getBoolean("zip")); } }); }
        if (m.equals("askRoot")) { if (!RootShell.ask()) throw new Fail("E_NO_ROOT"); if (!running) checkOn(new RootShell()); return env(); }
        if (m.equals("askShizuku")) { ShizukuLink.ask(); return null; }
        if (m.equals("parts")) return parts(a);
        if (m.equals("history")) return history();
        if (m.equals("backup")) return backup(a);
        if (m.equals("verify")) return verify(a);
        if (m.equals("zip")) return zip(a);
        if (m.equals("delete")) return delete(a);
        if (m.equals("restore")) return restore(a);
        if (m.equals("flash")) return flash(a);
        if (m.equals("kernel")) return kernel(a);
        if (m.equals("sideload")) return sideload(a);
        if (m.equals("reboot")) return reboot(a);
        if (m.equals("usb")) return usbState();
        if (m.equals("usbConnect")) return usbConnect();
        if (m.equals("usbRoot")) return usbRoot();
        if (m.equals("romInfo")) { Src s = src(a); FileKind k = FileKind.of(s); if (!k.pieces) throw new Fail("E_ROM_TYPE", s.name); return Rom.of(s).json(); }
        if (m.equals("extract")) return extract(a);
        if (m.equals("imageFile")) return imageFile(a);
        if (m.equals("romFlash")) return romFlash(a);
        if (m.equals("toFastbootd")) return toFastbootd(a);
        if (m.equals("wipeData")) return wipeData(a);
        if (m.equals("eraseParts")) return eraseParts(a);
        if (m.equals("factoryReset")) return factoryReset(a);
        if (m.equals("bootCheck")) return Health.bootCheck(local(true), phone(local(true), true));
        if (m.equals("slotDiff")) return start("slotDiff", a, new Work() { @Override public void run(UiJob j) throws Exception { Shell sh = local(true); j.emit("result", "items", Health.slotDiff(sh, phone(sh, true), j)); } });
        if (m.equals("health")) return Health.snapshot(local(true), phone(local(true), true));
        if (m.equals("scriptCheck")) return Health.scriptCheck(local(false), a.getString("text"));
        if (m.equals("modules")) return Suite.modules(onUsb(a) ? shell(a) : local(true));
        if (m.equals("moduleToggle")) return new JSONObject().put("disabled", Suite.moduleToggle(onUsb(a) ? shell(a) : local(true), a.getString("id"), a.getBoolean("disable")));
        if (m.equals("logcatView")) return new JSONObject().put("text", Suite.logcat(onUsb(a) ? remote != null && adb != null && adb.alive() ? remote : onAdbFail() : local(false), a.optString("mode", "crash")));
        if (m.equals("storageMap")) { if (!storageOk()) throw new Fail("E_STORAGE"); return Suite.storageMap(folder()); }
        if (m.equals("storageClean")) { if (!storageOk()) throw new Fail("E_STORAGE"); return Suite.storageClean(folder(), a.getString("kind")); }
        if (m.equals("lanStatus")) return lan().status();
        if (m.equals("lanStart")) { if (!storageOk()) throw new Fail("E_STORAGE"); return lan().start(); }
        if (m.equals("lanStop")) { lan().stop(); return lan().status(); }
        if (m.equals("lanExport")) return lanExport(a);
        if (m.equals("downloads")) { if (!storageOk()) throw new Fail("E_STORAGE"); return Suite.downloads(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)); }
        if (m.equals("pickDownload")) return pickDownload(a);
        if (m.equals("charging")) return Suite.charging(local(false));
        if (m.equals("usbDiag")) return usb.diag();
        if (m.equals("setSlot")) return setSlot(a);
        if (m.equals("command")) return command(a);
        if (m.equals("typedFlash")) return typedFlash(a);
        if (m.equals("tryBoot")) return tryBoot(a);
        if (m.equals("adbInstall")) return adbInstall(a);
        if (m.equals("files")) return files(a);
        if (m.equals("fileGet")) return fileGet(a);
        if (m.equals("fileSend")) return fileSend(a);
        if (m.equals("logs")) return logs(a);
        if (m.equals("loadCheck")) return loadCheck(a);
        if (m.equals("load")) return load(a);
        if (m.equals("myApk")) return myApk();
        if (m.equals("script")) return script(a);
        if (m.equals("textFile")) return textFile(a);
        if (m.equals("tool")) return tool();
        if (m.equals("apps")) return Apps.list(c);
        if (m.equals("appSizes")) return appSizes();
        if (m.equals("phoneData")) return PhoneData.counts(c, access(false).sh);
        if (m.equals("dataShow")) return PhoneData.show(appFile(a), key(), a.optString("password"));
        if (m.equals("autoNow")) return autoNow();
        if (m.equals("appFiles")) return appFiles();
        if (m.equals("appsBackup")) return appsBackup(a);
        if (m.equals("appRestore")) return appRestore(a);
        if (m.equals("appsRestore")) return appsRestore(a);
        if (m.equals("activity")) return activity(a);
        if (m.equals("appCheck")) return appCheck(a);
        if (m.equals("appDelete")) { if (running) throw new Fail("E_BUSY"); appFile(a).delete(); return appFiles(); }
        if (m.equals("lock")) return lock(a);
        if (m.equals("cloudSend")) return cloudSend(a);
        if (m.equals("cloudGet")) return cloudGet(a);
        if (m.equals("inspect")) return inspect(a);
        if (m.equals("preflight")) return preflight();
        if (m.equals("network")) { Shell sh = local(true); return Radio.look(sh, phone(sh, true)); }
        if (m.equals("auto")) return autoSettings(a);
        if (m.equals("cloud")) return cloud(a.optBoolean("fresh"));
        if (m.equals("online")) return online(a.optBoolean("count"));
        if (m.equals("install")) return install(a);
        if (m.equals("draft")) return draft(a);
        if (m.equals("image")) return image(a);
        if (m.equals("apkInfo")) return apkInfo(a);
        if (m.startsWith("admin") || m.equals("publish")) return admin(m, a);
        if (m.equals("set")) { prefs.edit().putString("ui_" + a.getString("key"), a.getString("value")).apply(); return null; }
        if (m.equals("job")) { UiJob j = job; return j == null ? null : j.replay().put("running", running); }
        if (m.equals("cancel")) { UiJob j = job; return j != null && running && j.cancel(); }
        if (m.equals("forget")) { if (!running) job = null; return null; }
        throw new Fail("E_UNKNOWN", m);
    }

    // ---- this phone ----

    private JSONObject env() throws JSONException {
        boolean root = RootShell.granted;
        int sz = ShizukuLink.uid();
        boolean allowed = ShizukuLink.allowed();
        String mode = root ? "root" : allowed ? sz == 0 ? "shizuku_root" : "shizuku_adb" : "none";
        Intent bat = c.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        int level = bat == null ? -1 : bat.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
        boolean plugged = bat != null && bat.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0;
        String id = (Build.DEVICE + " " + Build.MODEL + " " + Build.PRODUCT).toLowerCase(Locale.US);
        StatFs disk = new StatFs(Environment.getDataDirectory().getPath());
        ActivityManager.MemoryInfo mem = new ActivityManager.MemoryInfo();
        ((ActivityManager) c.getSystemService(Context.ACTIVITY_SERVICE)).getMemoryInfo(mem);
        JSONObject set = new JSONObject();
        for (Map.Entry<String, ?> e : prefs.getAll().entrySet()) if (e.getKey().startsWith("ui_")) set.put(e.getKey().substring(3), e.getValue());
        return new JSONObject()
            .put("version", version()).put("model", Build.MODEL).put("device", Build.DEVICE).put("android", Build.VERSION.RELEASE)
            .put("v60", id.contains("timelm") || id.contains("v600"))
            .put("mode", mode)
            .put("shizukuInstalled", ShizukuLink.installed(c)).put("shizukuRunning", ShizukuLink.running())
            .put("night", (c.getResources().getConfiguration().uiMode & 48) == 32)
            .put("storage", storageOk()).put("battery", level).put("plugged", plugged)
            .put("usbHost", usb.supported()).put("set", set).put("code", code()).put("notify", Compat.notifyAllowed(c))
            .put("diskFree", disk.getAvailableBytes()).put("diskSize", disk.getTotalBytes()).put("ramFree", mem.availMem).put("ramSize", mem.totalMem)
            .put("patch", Build.VERSION.SECURITY_PATCH).put("kernel", System.getProperty("os.version", ""))
            .put("uptime", android.os.SystemClock.elapsedRealtime()).put("heat", bat == null ? -1 : bat.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, -1));
    }

    private String version() {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (Exception e) { return ""; }
    }

    private boolean storageOk() {
        if (Build.VERSION.SDK_INT >= 30) return Compat.allFiles();
        return c.checkSelfPermission(android.Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
    }

    private Shell local(boolean needRoot) throws Fail {
        if (RootShell.granted) return new RootShell();
        if (ShizukuLink.allowed()) {
            if (needRoot && ShizukuLink.uid() != 0) throw new Fail("E_SHIZUKU_NOT_ROOT");
            return ShizukuLink.shell(c);
        }
        throw new Fail(needRoot ? "E_NEED_ROOT" : "E_NEED_ACCESS");
    }

    private Shell shell(JSONObject a) throws IOException {
        if (!onUsb(a)) return local(true);
        if (adb == null || !adb.alive() || remote == null) throw new Fail("E_USB_NOT_CONNECTED");
        if (!remote.probe(true)) throw new Fail("E_USB_NO_ROOT");
        return remote;
    }

    private static boolean onUsb(JSONObject a) { return "usb".equals(a.optString("target")); }

    private Phone phone(Shell sh, boolean here) throws IOException {
        Phone p = Phone.read(sh);
        if (p.parts.isEmpty()) throw new Fail("E_NO_PARTITIONS");
        if (here && !(p.chipId + p.serialId).isEmpty()) {
            chipId = p.chipId;
            serialId = p.serialId;
            prefs.edit().putString("chipId", chipId).putString("serialId", serialId).apply();
        }
        return p;
    }

    private JSONObject parts(JSONObject a) throws IOException, JSONException {
        Phone p = onUsb(a) && edl != null ? Phone.of(edl()) : phone(shell(a), !onUsb(a));
        List<Part> used = new ArrayList<Part>();
        JSONObject o = new JSONObject().put("slot", p.slot).put("lun5", p.lun5).put("model", p.model).put("device", p.device);
        o.put("main", group(p, Phone.MAIN, false, used)).put("net", group(p, Phone.LUN5, true, used));
        JSONArray rest = new JSONArray(), flash = new JSONArray(), erase = new JSONArray();
        for (Part x : p.parts) {
            if (Phone.flashable(x)) flash.put(x.json());
            if (Erase.canErase(x)) erase.put(x.json());
            if (used.contains(x) || x.size == 0) continue;
            // userdata and super are the apps, photos and system: too big for this kind of backup. Over EDL, super may be chosen.
            if (x.name.equals("userdata") || x.name.equals("super") && edl == null) continue;
            rest.put(x.json());
        }
        return o.put("other", rest).put("flash", flash).put("erase", erase);
    }

    private static JSONArray group(Phone p, String[] names, boolean lun5, List<Part> used) throws JSONException {
        JSONArray r = new JSONArray();
        for (String n : names) {
            Part x = p.find(n, lun5);
            if (x == null) r.put(new JSONObject().put("name", n).put("missing", true));
            else { used.add(x); r.put(x.json()); }
        }
        return r;
    }

    // ---- backups ----

    static File folder() { return new File(Environment.getExternalStorageDirectory(), "V60-Backup"); }

    private static String stamp() { return new SimpleDateFormat("yyyy-MM-dd_HH-mm-ss", Locale.US).format(new Date()); }

    private static File fresh(String name) {
        String n = name.replaceAll("[^A-Za-z0-9 ._-]", "").trim().replaceAll("^\\.+", "");
        if (n.isEmpty()) n = "V60_" + stamp();
        if (n.length() > 60) n = n.substring(0, 60).trim();
        File f = new File(folder(), n);
        for (int i = 2; f.exists(); i++) f = new File(folder(), n + "-" + i);
        return f;
    }

    private static File existing(JSONObject a) throws Fail, JSONException {
        String n = a.getString("name");
        File f = new File(folder(), n);
        if (n.isEmpty() || n.contains("/") || n.startsWith(".") || !new File(f, Backup.INFO).isFile()) throw new Fail("E_NO_INFO", n);
        return f;
    }

    private JSONArray history() throws JSONException {
        File[] all = folder().listFiles();
        JSONArray r = new JSONArray();
        if (all == null) return r;
        List<JSONObject> l = new ArrayList<JSONObject>();
        for (File d : all) {
            if (!new File(d, Backup.INFO).isFile()) continue;
            try {
                JSONObject i = Backup.info(d);
                JSONArray p = i.getJSONArray("parts");
                long size = 0;
                JSONArray parts = new JSONArray();
                for (int k = 0; k < p.length(); k++) {
                    JSONObject x = p.getJSONObject(k);
                    size += x.getLong("size");
                    parts.put(new JSONObject().put("name", x.getString("name")).put("size", x.getLong("size")).put("lun", x.optInt("lun")).put("blank", x.optBoolean("blank")).put("sha", x.optString("sha256")));
                }
                String c1 = i.optString("chipId"), s1 = i.optString("serialId");
                boolean known = !(chipId + serialId).isEmpty();
                boolean mine = !c1.isEmpty() && !chipId.isEmpty() ? c1.equals(chipId) : !s1.isEmpty() && s1.equals(serialId);
                l.add(new JSONObject().put("name", d.getName()).put("time", i.optLong("time")).put("kind", i.optString("kind")).put("model", i.optString("model"))
                    .put("android", i.optString("android")).put("parts", parts).put("size", size).put("failed", i.optJSONArray("failed"))
                    .put("mine", known ? mine : JSONObject.NULL).put("zip", new File(folder(), d.getName() + ".zip").isFile()));
            } catch (Exception broken) { android.util.Log.w("V60Toolkit", "history " + d, broken); }
        }
        java.util.Collections.sort(l, new Comparator<JSONObject>() {
            @Override public int compare(JSONObject x, JSONObject y) { long d = y.optLong("time") - x.optLong("time"); return d > 0 ? 1 : d < 0 ? -1 : 0; }
        });
        HashSet<String> names = new HashSet<String>();
        long last = 0;
        for (JSONObject o : l) {
            r.put(o);
            if (o.optString("kind").equals("before_flash") || o.opt("mine") == Boolean.FALSE) continue;
            last = Math.max(last, o.optLong("time"));
            JSONArray p = o.getJSONArray("parts");
            for (int k = 0; k < p.length(); k++) names.add(p.getJSONObject(k).getString("name"));
        }
        int saved = 0;
        for (String n : Phone.MAIN) if (names.contains(n)) saved++;
        for (String n : Phone.LUN5) if (names.contains(n)) saved++;
        prefs.edit().putInt("w_saved", saved).putLong("w_last", last).apply();
        Widget.draw(c);
        StatusWidget.draw(c);
        return r;
    }

    private Object backup(final JSONObject a) throws Exception {
        if (!storageOk()) throw new Fail("E_STORAGE");
        return start("backup", a, new Work() {
            @Override public void run(UiJob j) throws Exception {
                Edl e9 = onUsb(a) && edl != null ? edl() : null;
                Shell sh = e9 == null ? shell(a) : null;
                Phone p = e9 == null ? phone(sh, !onUsb(a)) : Phone.of(e9);
                List<Part> want = new ArrayList<Part>();
                JSONArray devs = a.getJSONArray("devs");
                for (int i = 0; i < devs.length(); i++) {
                    Part x = p.byDev(devs.getString(i));
                    if (x == null) throw new Fail("E_NOT_FOUND", devs.getString(i));
                    want.add(x);
                }
                if (want.isEmpty()) throw new Fail("E_NOTHING_CHOSEN");
                File d = fresh(a.optString("name"));
                try {
                    long now = System.currentTimeMillis();
                    JSONObject info = e9 == null ? Backup.save(sh, p, want, d, now, "backup", j) : e9.backup(want, d, now, j);
                    j.emit("result", "folder", d.getName(), "saved", info.getJSONArray("parts").length(), "failed", info.getJSONArray("failed"));
                } catch (Exception e) { if (!new File(d, Backup.INFO).isFile()) wipe(d); throw e; }
                if (a.optBoolean("zip")) { j.emit("phase", "phase", "zip"); Backup.zip(d, j); j.emit("result", "zip", d.getName() + ".zip"); }
            }
        });
    }

    private static void wipe(File d) {
        File[] f = d.listFiles();
        if (f != null) for (File x : f) if (x.isFile()) x.delete();
        d.delete();
    }

    private Object verify(final JSONObject a) throws Exception {
        final File d = existing(a);
        return start("verify", a, new Work() { @Override public void run(UiJob j) throws Exception { j.emit("result", "bad", Backup.verify(d, j)); } });
    }

    private Object zip(final JSONObject a) throws Exception {
        final File d = existing(a);
        return start("zip", a, new Work() { @Override public void run(UiJob j) throws Exception { j.emit("result", "zip", Backup.zip(d, j).getName()); } });
    }

    private Object delete(JSONObject a) throws Exception {
        if (running) throw new Fail("E_BUSY");
        File d = existing(a);
        new File(folder(), d.getName() + ".zip").delete();
        wipe(d);
        return history();
    }

    private Object restore(final JSONObject a) throws Exception {
        final File d = existing(a);
        return start("restore", a, new Work() {
            @Override public void run(UiJob j) throws Exception {
                Shell sh = shell(a);
                Phone p = phone(sh, !onUsb(a));
                List<String> names = new ArrayList<String>();
                JSONArray n = a.getJSONArray("parts");
                for (int i = 0; i < n.length(); i++) names.add(n.getString(i));
                File safe = fresh("before-restore_" + stamp());
                Flash.restore(sh, p, d, names, safe, System.currentTimeMillis(), j);
                j.emit("result", "folder", safe.getName(), "reboot", true);
            }
        });
    }

    // ---- flashing ----

    /** Called by the activity when the user has chosen a file. */
    JSONObject picked(Uri u, String name) throws Exception {
        final ParcelFileDescriptor fd = c.getContentResolver().openFileDescriptor(u, "r");
        if (fd == null || fd.getStatSize() <= 0) { Io.close(fd); throw new Fail("E_NOT_LOCAL", name); }
        Src s;
        FileKind k;
        try {
            s = new Src(name, new FileInputStream(fd.getFileDescriptor()), fd);
            k = FileKind.of(s);
        } catch (Fail f) { Io.close(fd); throw f; } catch (IOException e) { Io.close(fd); throw new Fail("E_NOT_LOCAL", name); }
        synchronized (picked) {
            // Several files may wait for their partitions at once; the oldest ones make room.
            java.util.Iterator<Src> old = picked.values().iterator();
            while (!running && picked.size() >= 48 && old.hasNext()) { old.next().close(); old.remove(); }
            String t = Integer.toString(nextPick++);
            picked.put(t, s);
            return k.json(s).put("token", t);
        }
    }

    /** Is this file right for this partition? Reads both, changes nothing. */
    private JSONObject loadCheck(JSONObject a) throws Exception {
        Shell sh = local(true);
        Part p = phone(sh, true).byDev(a.getString("dev"));
        if (p == null) throw new Fail("E_NOT_FOUND", a.getString("dev"));
        return Loader.check(sh, p, src(a)).json();
    }

    private Object load(final JSONObject a) throws Exception {
        if (!storageOk()) throw new Fail("E_STORAGE");
        final JSONArray l = a.getJSONArray("items");
        final List<Src> files = new ArrayList<Src>();
        // An item is a picked file, or the twin of the partition in the other slot.
        for (int i = 0; i < l.length(); i++) files.add(l.getJSONObject(i).has("from") ? null : src(l.getJSONObject(i)));
        return start("load", a, new Work() {
            @Override public void run(UiJob j) throws Exception {
                Shell sh = local(true);
                Phone p = phone(sh, true);
                List<Loader.Item> items = new ArrayList<Loader.Item>();
                List<File> copies = new ArrayList<File>();
                File work = new File(c.getCacheDir(), "load");
                try {
                    for (int i = 0; i < l.length(); i++) {
                        JSONObject o = l.getJSONObject(i);
                        Part x = p.byDev(o.getString("dev")), y = o.has("from") ? p.byDev(o.getString("from")) : null;
                        if (x == null) throw new Fail("E_NOT_FOUND", o.getString("dev"));
                        Src f = files.get(i);
                        if (f == null) {
                            if (y == null || !Loader.twins(x, y)) throw new Fail("E_NOT_ALLOWED", x.name);
                            File t = new File(work, y.name + ".img");
                            copies.add(t);
                            f = Loader.pull(sh, y, t, j);
                            files.set(i, f);
                        }
                        items.add(Loader.check(sh, x, f));
                    }
                    File d = fresh("before-load_" + stamp());
                    Loader.replace(sh, p, items, d, work, System.currentTimeMillis(), j);
                    StringBuilder names = new StringBuilder();
                    for (Loader.Item i : items) names.append(names.length() > 0 ? ", " : "").append(i.part.name);
                    j.emit("result", "folder", d.getName(), "count", items.size(), "names", names.toString(), "reboot", true);
                } finally { for (int i = 0; i < files.size(); i++) if (l.getJSONObject(i).has("from")) Io.close(files.get(i)); for (File t : copies) t.delete(); }
            }
        });
    }

    private Object script(final JSONObject a) throws Exception {
        final String t = a.getString("text");
        if (t.trim().isEmpty()) throw new Fail("E_COMMAND", "");
        // Linux takes at most 128 KB as one word of a command, and the quoting makes it longer.
        if (Shell.q(Shell.q(t)).getBytes("UTF-8").length > 120000) throw new Fail("E_TOO_LONG");
        final Shell sh = local(false);
        return start("script", a, new Work() { @Override public void run(UiJob j) throws Exception { j.emit("result", "code", sh.script(t, j)); } });
    }

    /** The text of a picked script file. */
    private String textFile(JSONObject a) throws Exception {
        Src s = src(a);
        if (s.size > 200000) throw new Fail("E_TOO_LONG");
        byte[] b = Io.readAll(s.open());
        for (byte x : b) if (x == 0) throw new Fail("E_NOT_TEXT", s.name);
        return new String(b, "UTF-8");
    }

    private Src src(JSONObject a) throws Fail {
        synchronized (picked) {
            Src s = picked.get(a.optString("token"));
            if (s == null) throw new Fail("E_PICK_AGAIN");
            return s;
        }
    }

    private Object flash(final JSONObject a) throws Exception {
        final Src s = src(a);
        final String how = a.getString("how");
        final JSONArray names = a.getJSONArray("parts");
        if (names.length() == 0) throw new Fail("E_NOTHING_CHOSEN");
        if (!how.equals("flash") && !storageOk()) throw new Fail("E_STORAGE");
        return start("flash", a, new Work() {
            @Override public void run(UiJob j) throws Exception {
                if (onUsb(a) && boot != null) {
                    if (!how.equals("flash")) throw new Fail("E_FASTBOOT_NO_BACKUP");
                    Fastboot f = new Fastboot(bootPipe, j);
                    for (int i = 0; i < names.length(); i++) f.flash(names.getString(i), s, a.optBoolean("any"), a.optBoolean("noVerity"));
                    j.emit("result", "reboot", true);
                    return;
                }
                Shell sh = shell(a);
                Phone p = phone(sh, !onUsb(a));
                List<Part> t = new ArrayList<Part>();
                for (int i = 0; i < names.length(); i++) {
                    Part x = p.find(names.getString(i), false);
                    if (x == null) throw new Fail("E_NOT_FOUND", names.getString(i));
                    t.add(x);
                }
                File d = how.equals("flash") ? null : fresh(t.get(0).base() + "-backup_" + stamp());
                if (how.equals("backup")) {
                    Backup.save(sh, p, t, d, System.currentTimeMillis(), "before_flash", j);
                    j.emit("result", "folder", d.getName());
                    return;
                }
                Flash.image(sh, p, s, t, d, System.currentTimeMillis(), j);
                j.emit("result", "folder", d == null ? "" : d.getName(), "reboot", true);
            }
        });
    }

    private Object kernel(final JSONObject a) throws Exception {
        final Src s = src(a);
        final boolean save = !a.getString("how").equals("flash");
        if (save && !storageOk()) throw new Fail("E_STORAGE");
        return start("flash", a, new Work() {
            @Override public void run(UiJob j) throws Exception {
                Shell sh = shell(a);
                Phone p = phone(sh, !onUsb(a));
                File d = save ? fresh("kernel-backup_" + stamp()) : null;
                Flash.kernelZip(sh, p, s, d, System.currentTimeMillis(), j);
                j.emit("result", "folder", d == null ? "" : d.getName(), "reboot", true);
            }
        });
    }

    private Object sideload(JSONObject a) throws Exception {
        final Src s = src(a);
        final Adb d = adb;
        if (d == null || !d.alive()) throw new Fail("E_USB_NOT_CONNECTED");
        if (!d.state().equals("sideload")) throw new Fail("E_NOT_SIDELOAD");
        return start("sideload", a, new Work() { @Override public void run(UiJob j) throws Exception { d.sideload(s, j); j.emit("result", "sideload", true); } });
    }

    private Object reboot(JSONObject a) throws Exception {
        if (running) throw new Fail("E_BUSY");
        String to = a.getString("to");
        if (!Arrays.asList("", "recovery", "sideload", "bootloader", "fastboot", "edl", "off").contains(to)) throw new Fail("E_UNKNOWN", to);
        if (onUsb(a)) {
            if (edl != null) {
                if (!to.isEmpty()) throw new Fail("E_EDL_ONLY_START");
                edl().restart();
            } else if (boot != null) {
                if (to.equals("sideload") || to.equals("edl") || to.equals("off")) throw new Fail("E_FASTBOOT_REFUSED", to);
                boot.reboot(to);
            } else {
                if (adb == null || !adb.alive()) throw new Fail("E_USB_NOT_CONNECTED");
                adb.reboot(to.equals("off") ? "shutdown" : to);
            }
            drop();
            push("usb", null);
            return null;
        }
        Shell sh = local(false);
        String cmd = to.equals("off") ? "reboot -p" : ("reboot " + to).trim();
        Shell.Result r = sh.run("sync; " + cmd + " || setprop sys.powerctl " + (to.equals("off") ? "shutdown" : "reboot," + to));
        if (!r.ok()) throw new Fail("E_REBOOT", r.text);
        return null;
    }

    // ---- the other phone ----

    private UsbPipe bootPipe;

    private synchronized void drop() {
        if (adb != null) adb.close();
        if (boot != null) boot.close();
        if (edl != null) edl.close();
        adb = null; remote = null; boot = null; bootPipe = null; edl = null; usbInfo = null;
    }

    private synchronized void dropIfGone() {
        if ((adb != null && !adb.alive()) || (boot != null && !boot.alive()) || (edl != null && !edl.alive()) || usb.find() == null) drop();
    }

    private JSONObject usbState() throws JSONException {
        dropIfGone();
        JSONObject o = new JSONObject().put("host", usb.supported());
        JSONObject i = usbInfo;
        if (i != null) return o.put("cable", i.getString("cable")).put("connected", true).put("info", i);
        UsbLink.Found f = usb.find();
        return o.put("connected", false).put("cable", f == null ? usb.anyDevice() ? "nodebug" : "none" : f.protocol == UsbLink.ADB ? "adb" : f.protocol == UsbLink.EDL ? "edl" : "fastboot");
    }

    private Edl edl() throws Fail { Edl e = edl; if (e == null || !e.alive()) throw new Fail("E_USB_NOT_CONNECTED"); return e; }

    private JSONObject usbConnect() throws Exception {
        if (running) throw new Fail("E_BUSY");
        drop();
        UsbLink.Found f = usb.find();
        if (f == null) throw new Fail(usb.anyDevice() ? "E_USB_NO_DEBUG" : "E_USB_NONE");
        connect(f);
        return usbState();
    }

    private void connect(UsbLink.Found f) throws Exception {
        UsbPipe pipe = usb.open(f);
        try {
            if (f.protocol == UsbLink.EDL) {
                final StringBuilder said = new StringBuilder();
                Edl e = new Edl(pipe, new Edl.Log() { @Override public void line(String s) { if (said.length() < 60000) said.append(s).append('\n'); } });
                try { e.open(loader()); } finally { if (storageOk() && (folder().isDirectory() || folder().mkdirs())) Io.writeText(new File(folder(), "last-edl.txt"), "V60 Toolkit " + version() + "\n" + stamp() + "\n" + said); }
                String id = e.chipId();
                JSONObject i = new JSONObject().put("cable", "edl").put("state", "edl").put("model", "LG V60 ThinQ").put("device", "timelm").put("slot", e.slot()).put("known", !id.isEmpty() && id.equals(chipId));
                synchronized (this) { edl = e; usbInfo = i; }
            } else if (f.protocol == UsbLink.FASTBOOT) {
                Fastboot b = new Fastboot(pipe, null);
                boolean d = b.userspace();
                String product = b.var("product"), slot = b.var("current-slot");
                JSONObject i = new JSONObject().put("cable", "fastboot").put("state", "fastboot").put("fastbootd", d).put("model", product).put("device", product);
                i.put("slot", slot.isEmpty() ? "" : slot.startsWith("_") ? slot : "_" + slot).put("unlocked", b.var("unlocked"));
                synchronized (this) { boot = b; bootPipe = pipe; usbInfo = i; }
            } else {
                Adb d = new Adb(pipe, AdbKey.load(new File(c.getFilesDir(), "adbkey")), new Adb.Watcher() {
                    @Override public void waitingForAllow() { push("allow", null); }
                    @Override public void closed() { push("usb", null); }
                });
                d.connect(60000);
                AdbShell s = new AdbShell(d);
                boolean root = !d.state().equals("sideload") && !d.state().equals("rescue") && s.probe(false);
                JSONObject i = new JSONObject().put("cable", "adb").put("state", d.state()).put("model", d.prop("ro.product.model")).put("device", d.prop("ro.product.device")).put("root", root);
                synchronized (this) { adb = d; remote = s; usbInfo = i; }
            }
            // The number that adb devices and fastboot devices show.
            String no = null;
            try { no = f.device.getSerialNumber(); } catch (SecurityException ignored) { }
            if (no == null || no.isEmpty()) no = boot != null ? boot.var("serialno") : "";
            synchronized (this) { if (usbInfo != null) usbInfo.put("serial", no); }
            recordUsb(usbInfo);
        } catch (Exception e) { pipe.close(); throw e; }
    }

    private Shell onAdbFail() throws Fail { throw new Fail("E_USB_NOT_CONNECTED"); }

    private synchronized LanShare lan() {
        if (lan == null) lan = new LanShare(new File(folder(), "Cloud"));
        return lan;
    }

    private Object lanExport(final JSONObject a) throws Exception {
        if (!storageOk()) throw new Fail("E_STORAGE");
        final File what = a.has("file") ? appFile(a) : existing(a);
        final Safe.Key k = key();
        if (k == null) throw new Fail("E_LOCK_FIRST");
        return start("cloudSend", a, new Work() {
            @Override public void run(UiJob j) throws Exception {
                File dir = sub("Cloud");
                File out = free(dir, plain(what.getName()) + ".v60safe");
                FileOutputStream o = new FileOutputStream(out);
                j.emit("phase", "phase", "cloud_send", "name", out.getName());
                try { CloudBox.send(what, new java.io.BufferedOutputStream(o, Io.BUF), k, j); } finally { Io.close(o); }
                prefs.edit().putString("ui_lastCloud", Long.toString(System.currentTimeMillis())).apply();
                j.emit("result", "cloud", true, "file", out.getName());
            }
        });
    }

    private JSONObject pickDownload(JSONObject a) throws Exception {
        String name = a.getString("name");
        if (name.isEmpty() || name.contains("/") || name.contains("..") || name.startsWith(".")) throw new Fail("E_UNKNOWN", name);
        File f = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), name);
        if (!f.isFile()) throw new Fail("E_NOT_FOUND", name);
        Src s = Src.of(f);
        FileKind k = FileKind.of(s);
        synchronized (picked) {
            String t = Integer.toString(nextPick++);
            picked.put(t, s);
            return k.json(s).put("token", t);
        }
    }

    /** Saves a non-sensitive summary of each USB-connected phone (no IMEI or serial number). */
    private void recordUsb(JSONObject info) {
        if (info == null) return;
        try {
            String model = info.optString("model", "").trim(), dev = info.optString("device", "").trim();
            if (model.isEmpty() && dev.isEmpty()) return;
            JSONObject entry = new JSONObject()
                .put("model", model).put("device", dev)
                .put("state", info.optString("state"))
                .put("slot", info.optString("slot"))
                .put("unlocked", info.optString("unlocked"))
                .put("time", System.currentTimeMillis());
            JSONArray old = new JSONArray(prefs.getString("ui_usbHist", "[]"));
            JSONArray next = new JSONArray().put(entry);
            String key = (model + "|" + dev).toLowerCase(Locale.US);
            for (int i = 0; i < old.length() && next.length() < 15; i++) {
                JSONObject o = old.getJSONObject(i);
                if ((o.optString("model") + "|" + o.optString("device")).toLowerCase(Locale.US).equals(key)) continue;
                next.put(o);
            }
            prefs.edit().putString("ui_usbHist", next.toString()).apply();
        } catch (Exception ignored) { }
    }

    /** LG's own loader for the V60, which the phone asks for before it answers anything in EDL mode. */
    private byte[] loader() throws IOException {
        InputStream in = c.getAssets().open("edl/prog_ufs_firehose_8250_lge.elf");
        try { return Io.readAll(in); } finally { in.close(); }
    }

    private JSONObject usbRoot() throws Exception {
        if (adb == null || !adb.alive() || remote == null) throw new Fail("E_USB_NOT_CONNECTED");
        if (!remote.probe(true)) throw new Fail("E_USB_NO_ROOT");
        usbInfo.put("root", true);
        return usbState();
    }

    // ---- FastbootD, whole ROMs and tools for the phone on the cable ----

    private Fastboot fast(UiJob j) throws Fail { if (boot == null || !boot.alive()) throw new Fail("E_USB_NOT_CONNECTED"); return new Fastboot(bootPipe, j); }

    /** Brings the phone on the cable to FastbootD, wherever it is now, and waits until it is there. */
    private Fastboot userspace(UiJob j) throws Exception {
        if (boot != null && boot.alive() && boot.userspace()) return fast(j);
        if (edl != null || boot == null && (adb == null || !adb.alive())) throw new Fail("E_USB_NOT_CONNECTED");
        j.emit("phase", "phase", "handoff");
        UsbLink.Found was = usb.find();
        String old = was == null ? "" : was.name();
        if (boot != null) { if (boot.var("unlocked").equals("no")) throw new Fail("E_BOOT_LOCKED"); boot.reboot("fastboot"); } else adb.reboot("fastboot");
        drop();
        long begin = System.currentTimeMillis(), seen = 0;
        while (true) {
            j.check();
            Thread.sleep(400);
            long now = System.currentTimeMillis();
            UsbLink.Found f = usb.find();
            if (f == null || f.name().equals(old)) { if (now - begin > 150000) throw new Fail("E_NO_FASTBOOTD"); if (f == null) old = ""; seen = 0; continue; }
            if (f.protocol != UsbLink.FASTBOOT) {
                // Recovery shows itself as ADB for a moment on its way; if it stays, this recovery has no FastbootD.
                if (seen == 0) seen = now;
                if (now - seen > 20000) throw new Fail("E_NO_FASTBOOTD");
                continue;
            }
            if (!usb.allowed(f)) j.emit("phase", "phase", "allow");
            connect(f);
            if (!boot.userspace()) throw new Fail("E_NO_FASTBOOTD");
            return fast(j);
        }
    }

    private Object toFastbootd(JSONObject a) throws Exception {
        return start("fastbootd", a, new Work() { @Override public void run(UiJob j) throws Exception { userspace(j); } });
    }

    private Object romFlash(final JSONObject a) throws Exception {
        final Src s = src(a);
        final FileKind k = FileKind.of(s);
        if (!k.whole) throw new Fail("E_ROM_TYPE", s.name);
        final Rom rom = Rom.of(s);
        final FastRom.Want w = new FastRom.Want();
        JSONArray n = a.getJSONArray("images");
        for (int i = 0; i < n.length(); i++) w.images.add(n.getString(i));
        w.otherSlot = a.optString("slot").equals("other");
        w.wipe = a.optBoolean("wipe");
        w.noVerity = a.optBoolean("noVerity");
        return start("romFlash", a, new Work() {
            @Override public void run(UiJob j) throws Exception {
                String slot = FastRom.flash(userspace(j), rom, k, w, j);
                j.emit("result", "slot", slot.replace("_", ""), "wiped", w.wipe, "reboot", true);
            }
        });
    }

    private Object wipeData(JSONObject a) throws Exception {
        fast(null);
        return start("wipeData", a, new Work() {
            @Override public void run(UiJob j) throws Exception {
                Fastboot f = fast(j);
                if (f.var("unlocked").equals("no")) throw new Fail("E_BOOT_LOCKED");
                j.check();
                FastRom.wipe(f, j);
                j.emit("result", "reboot", true);
            }
        });
    }

    /** Erases user-selected safe partitions on this phone (root/Shizuku-root) or another phone (Fastboot/ADB-root). */
    private Object eraseParts(final JSONObject a) throws Exception {
        final boolean usb = onUsb(a);
        final boolean save = a.optBoolean("save", !usb) && !(usb && boot != null);
        if (save && !storageOk()) throw new Fail("E_STORAGE");
        final JSONArray names = a.optJSONArray("parts");
        final JSONArray devs = a.optJSONArray("devs");
        if ((names == null || names.length() == 0) && (devs == null || devs.length() == 0)) throw new Fail("E_NOTHING_CHOSEN");
        return start("eraseParts", a, new Work() {
            @Override public void run(UiJob j) throws Exception {
                if (usb && boot != null) {
                    List<String> list = strings(names);
                    Erase.fastboot(fast(j), list, j);
                    j.emit("result", "count", list.size(), "folder", "");
                    return;
                }
                Shell sh = shell(a);
                Phone p = phone(sh, !usb);
                List<Part> targets = new ArrayList<Part>();
                if (devs != null && devs.length() > 0) {
                    for (int i = 0; i < devs.length(); i++) {
                        Part x = p.byDev(devs.getString(i));
                        if (x == null) throw new Fail("E_NOT_FOUND", devs.getString(i));
                        targets.add(x);
                    }
                } else {
                    for (int i = 0; i < names.length(); i++) {
                        Part x = p.find(names.getString(i), false);
                        if (x == null) throw new Fail("E_NOT_FOUND", names.getString(i));
                        targets.add(x);
                    }
                }
                File d = save ? fresh("before-erase_" + stamp()) : null;
                Erase.partitions(sh, p, targets, d, System.currentTimeMillis(), j);
                j.emit("result", "count", targets.size(), "folder", d == null ? "" : d.getName());
            }
        });
    }

    /** Standard factory reset: Fastboot -w on USB bootloader/fastbootd, or recovery wipe command / broadcast with root. */
    private Object factoryReset(final JSONObject a) throws Exception {
        final boolean usb = onUsb(a);
        return start("factoryReset", a, new Work() {
            @Override public void run(UiJob j) throws Exception {
                if (usb && boot != null) {
                    Fastboot f = fast(j);
                    if (f.var("unlocked").equals("no")) throw new Fail("E_BOOT_LOCKED");
                    j.check();
                    FastRom.wipe(f, j);
                    j.emit("result", "reboot", true);
                    return;
                }
                Shell sh = usb ? shell(a) : local(true);
                Erase.factoryReset(sh, j);
                j.emit("result", "reboot", false);
            }
        });
    }

    private Object setSlot(JSONObject a) throws Exception {
        if (running) throw new Fail("E_BUSY");
        String to = a.getString("to");
        if (!to.equals("a") && !to.equals("b")) throw new Fail("E_UNKNOWN", to);
        Fastboot f = fast(null);
        f.command("set_active:" + to, 30000);
        String now = f.var("current-slot").replace("_", "");
        // FastbootD goes on naming the slot it was started from.
        usbInfo.put("slot", "_" + (now.isEmpty() || f.userspace() ? to : now));
        return usbState();
    }

    /** Before the question: where a typed "fastboot flash" goes, and whether the file belongs there. Nothing is written. */
    private JSONObject typedFlash(JSONObject a) throws Exception {
        if (running) throw new Fail("E_BUSY");
        Fastboot f = fast(null);
        if (f.var("unlocked").equals("no")) throw new Fail("E_BOOT_LOCKED");
        JSONArray l = new JSONArray();
        boolean sure = true;
        for (String n : f.place(a.getString("part"), a.optString("slot"))) { l.put(n); if (a.has("token")) sure &= Fastboot.sure(n, src(a)); }
        return new JSONObject().put("parts", l).put("sure", sure);
    }

    private Object tryBoot(JSONObject a) throws Exception {
        final Src s = src(a);
        fast(null);
        return start("tryBoot", a, new Work() { @Override public void run(UiJob j) throws Exception { fast(j).boot(s); j.emit("result", "file", s.name); } });
    }

    private Object adbInstall(JSONObject a) throws Exception {
        final Src s = src(a);
        onAdb();
        final AdbShell r = remote;
        return start("adbInstall", a, new Work() { @Override public void run(UiJob j) throws Exception { r.install(s, j); j.emit("result", "file", s.name); } });
    }

    /** Runs one command on the other phone. What writes or erases comes here only after its question, with "sure". */
    private Object command(JSONObject a) throws Exception {
        if (running) throw new Fail("E_BUSY");
        String t = a.getString("text").trim();
        if (t.isEmpty() || t.length() > 2000) throw new Fail("E_COMMAND", "");
        if (boot != null) {
            t = t.replaceFirst("^fastboot +", "").replaceAll("\\s+", " ");
            if (t.matches("(oem|flashing) (lock|lock_critical|lock .*)")) throw new Fail("E_NO_LOCK");
            boolean sure = a.optBoolean("sure"), open = t.matches("(oem|flashing) unlock"), erase = t.startsWith("erase ");
            if (sure && (open || erase) || t.equals("flashing get_unlock_ability") || t.equals("continue")) {
                StringBuilder b = new StringBuilder();
                Fastboot f = fast(null);
                if (erase) for (String n : f.place(t.substring(6), "")) for (String l : f.erase(n)) b.append(l).append('\n');
                else for (String l : f.lines(t, 60000)) b.append(l).append('\n');
                if (t.equals("continue")) { drop(); push("usb", null); }
                return new JSONObject().put("text", b.toString().trim()).put("code", 0);
            }
            boolean oem = t.startsWith("oem "), get = t.startsWith("getvar ") || t.startsWith("getvar:");
            if (!oem && !get || t.toLowerCase(Locale.US).matches(".*(lock|erase|format|wipe|flash|write).*")) throw new Fail("E_COMMAND", t);
            StringBuilder b = new StringBuilder();
            for (String l : fast(null).lines(get ? t.replaceFirst(" ", ":") : t, 60000)) b.append(l).append('\n');
            return new JSONObject().put("text", b.toString().trim()).put("code", 0);
        }
        if (adb == null || !adb.alive() || remote == null) throw new Fail("E_USB_NOT_CONNECTED");
        t = t.replaceFirst("^adb +shell +", "");
        Shell.Result r = remote.typed(t);
        return new JSONObject().put("text", r.text).put("code", r.code);
    }

    private Adb onAdb() throws Fail { Adb d = adb; if (d == null || !d.alive() || d.state().equals("sideload")) throw new Fail("E_USB_NOT_CONNECTED"); return d; }

    private JSONObject files(JSONObject a) throws Exception {
        if (running) throw new Fail("E_BUSY");
        String p = a.getString("path");
        if (!p.startsWith("/")) throw new Fail("E_UNKNOWN", p);
        JSONArray l = new JSONArray();
        // The slash at the end makes the phone follow a link such as /sdcard.
        for (Adb.Item i : onAdb().list(p.endsWith("/") ? p : p + "/")) { if (l.length() >= 3000) break; l.put(new JSONObject().put("name", i.name).put("folder", i.folder).put("size", i.size).put("time", i.time)); }
        return new JSONObject().put("path", p).put("items", l);
    }

    private static String plain(String n) { n = n.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").replaceAll("^\\.+", "_"); return n.length() > 120 ? n.substring(n.length() - 120) : n; }

    private static File free(File d, String n) {
        File f = new File(d, n);
        int dot = n.lastIndexOf('.');
        for (int i = 2; f.exists(); i++) f = new File(d, dot > 0 ? n.substring(0, dot) + "-" + i + n.substring(dot) : n + "-" + i);
        return f;
    }

    private static File sub(String name) throws Fail { File d = new File(folder(), name); if (!d.isDirectory() && !d.mkdirs()) throw new Fail("E_FOLDER", name); return d; }

    private Object fileGet(final JSONObject a) throws Exception {
        if (!storageOk()) throw new Fail("E_STORAGE");
        final Adb d = onAdb();
        final String p = a.getString("path");
        return start("fileGet", a, new Work() {
            @Override public void run(UiJob j) throws Exception {
                File to = free(sub("Files"), plain(p.substring(p.lastIndexOf('/') + 1)));
                long size = a.optLong("size");
                if (folder().getUsableSpace() < size + (64 << 20)) throw new Fail("E_SPACE", Long.toString(size + (64 << 20)));
                d.pull(p, size, to, j);
                j.emit("result", "folder", "Files", "file", to.getName());
            }
        });
    }

    private Object fileSend(final JSONObject a) throws Exception {
        final Adb d = onAdb();
        final Src s = src(a);
        final String dir = a.getString("path");
        return start("fileSend", a, new Work() {
            @Override public void run(final UiJob j) throws Exception {
                String n = plain(s.name);
                for (Adb.Item i : d.list(dir + "/")) if (i.name.equals(n)) throw new Fail("E_EXISTS", n);
                d.push(s.open(), s.size, dir + "/" + n, new Shell.Progress() {
                    @Override public void at(long done, long total) throws IOException { j.check(); j.emit("bytes", "name", s.name, "dev", "", "done", done, "size", total, "all", done, "total", total); }
                });
                j.emit("result", "file", n, "to", dir);
            }
        });
    }

    private Object logs(final JSONObject a) throws Exception {
        if (!storageOk()) throw new Fail("E_STORAGE");
        final boolean other = onUsb(a);
        final Fastboot f = other && boot != null ? fast(null) : null;
        final Shell sh = f != null ? null : other ? remote : local(false);
        if (other && f == null) onAdb();
        return start("logs", a, new Work() {
            @Override public void run(UiJob j) throws Exception {
                File z = free(sub("Logs"), (other ? "other-phone_" : "this-phone_") + stamp() + ".zip");
                List<String> l = f != null ? Logs.save(f, z, j) : Logs.save(sh, z, j);
                j.emit("result", "folder", "Logs", "file", z.getName(), "count", l.size());
            }
        });
    }

    /** Takes images out of a ROM and puts them in the backup folder, checked. */
    private Object extract(final JSONObject a) throws Exception {
        if (!storageOk()) throw new Fail("E_STORAGE");
        final Src s = src(a);
        final Rom rom = Rom.of(s);
        final List<Img> l = new ArrayList<Img>();
        JSONArray n = a.getJSONArray("images");
        for (int i = 0; i < n.length(); i++) { Img x = rom.find(n.getString(i)); if (x != null) l.add(x); }
        if (l.isEmpty()) throw new Fail("E_NOTHING_CHOSEN");
        return start("extract", a, new Work() {
            @Override public void run(UiJob j) throws Exception {
                File base = sub("Images"), d = new File(base, plain(s.name.replaceAll("(?i)\\.(zip|bin)$", "")));
                if (!d.isDirectory() && !d.mkdirs()) throw new Fail("E_FOLDER", d.getName());
                Rom.save(l, d, j);
                j.emit("result", "folder", "Images/" + d.getName(), "count", l.size(), "boot", new File(d, "boot.img").isFile() && rom.find("boot") != null && l.contains(rom.find("boot")));
            }
        });
    }

    /** Opens an image that extract() saved, as if it had been picked. */
    private JSONObject imageFile(JSONObject a) throws Exception {
        String d = a.getString("folder"), n = a.getString("name");
        if (!d.startsWith("Images/") || d.contains("..") || n.contains("/") || n.contains("..")) throw new Fail("E_UNKNOWN", n);
        Src s = Src.of(new File(new File(folder(), d), n));
        FileKind k = FileKind.of(s);
        synchronized (picked) { String t = Integer.toString(nextPick++); picked.put(t, s); return k.json(s).put("token", t); }
    }

    // ---- PC tool and updates ----

    private JSONObject tool() throws Exception {
        if (!storageOk()) throw new Fail("E_STORAGE");
        AssetManager as = c.getAssets();
        File d = new File(folder(), "V60-PC-Tool");
        if (!d.isDirectory() && !d.mkdirs()) throw new Fail("E_FOLDER", d.getName());
        for (String n : as.list("pctool")) {
            InputStream in = as.open("pctool/" + n);
            FileOutputStream o = new FileOutputStream(new File(d, n));
            try { o.write(Io.readAll(in)); } finally { Io.close(in); Io.close(o); }
        }
        return new JSONObject().put("folder", "V60-Backup/V60-PC-Tool");
    }

    // ---- published data, people online, app update ----

    private final Object cloudLock = new Object();

    private JSONObject cloud(boolean fresh) throws Exception {
        synchronized (cloudLock) {
            Cloud k = new Cloud(new File(c.getFilesDir(), "published.json"));
            JSONObject d = fresh ? k.fetch(System.currentTimeMillis()) : k.saved();
            if (d != null) prefs.edit().putString("seen", news(d).toString()).apply();
            return new JSONObject().put("data", d == null ? JSONObject.NULL : d);
        }
    }

    private JSONObject online(boolean count) throws Exception {
        synchronized (cloudLock) {
            JSONObject done = new JSONObject(prefs.getString("counted", "{}"));
            JSONObject r = Cloud.online(System.currentTimeMillis(), count, done);
            prefs.edit().putString("counted", done.toString()).apply();
            r.remove("done");
            prefs.edit().putLong("w_online", r.optLong("now")).apply();
            Widget.draw(c);
            return r;
        }
    }

    private String updateChannel() { return prefs.getString("ui_updateChannel", "stable"); }

    /** Fetch and verify only a known publisher APK, never a path or URL supplied by the interface. */
    private byte[] publishedApk(String from, JSONObject u) throws Exception {
        if (!UpdateTrack.valid(u)) throw new Fail("E_BAD_UPDATE");
        Web w = Web.send("GET", from + Cloud.DIR + u.getString("file"), null, null, UpdateTrack.MAX_APK);
        if (w.code != 200) throw new Fail("E_OFFLINE");
        if (w.body.length != u.getLong("size") || !Io.hex(Io.sha().digest(w.body)).equalsIgnoreCase(u.getString("sha256"))) throw new Fail("E_BAD_UPDATE");
        return w.body;
    }

    /** The Android package manager checks the package and signer, before anything is submitted. */
    private JSONObject checkedApk(byte[] bytes) throws Exception {
        File f = File.createTempFile("update-", ".apk", c.getCacheDir());
        try {
            FileOutputStream o = new FileOutputStream(f);
            try { o.write(bytes); } finally { Io.close(o); }
            return apk(f).put("sha256", Io.hex(Io.sha().digest(bytes)));
        } finally { f.delete(); }
    }

    /** Verifies the exact offer selected by the user, with the current app signer. */
    private byte[] verifiedUpdate(JSONObject a, JSONObject result, boolean installing) throws Exception {
        JSONObject d = cloud(true).optJSONObject("data"), u = UpdateTrack.choose(d, updateChannel());
        if (u == null || u.optInt("code") <= code()) throw new Fail("E_NO_UPDATE");
        String track = u == d.optJSONObject(UpdateTrack.BETA) ? "beta" : "stable";
        // A newly published build, or a preference change, must be shown to the user before download.
        if (!UpdateTrack.matchesOffer(a, u, track)) throw new Fail("E_BAD_UPDATE");
        push("updateCenter", new JSONObject().put("step", "download"));
        if (installing) push("pub", new JSONObject().put("step", "download"));
        byte[] bytes = publishedApk(Cloud.home.equals(d.optString("from")) ? Cloud.home : Cloud.site, u);
        push("updateCenter", new JSONObject().put("step", "verify"));
        JSONObject info = checkedApk(bytes);
        if (info.getInt("code") != u.getInt("code") || info.getInt("code") <= code() || !u.getString("version").equals(info.getString("version"))) throw new Fail("E_BAD_UPDATE");
        for (java.util.Iterator<String> keys = info.keys(); keys.hasNext();) {
            String k = keys.next(); result.put(k, info.get(k));
        }
        result.put("verified", true);
        return bytes;
    }

    /** Downloads the selected publisher APK, verifies it, then asks Android to install it. */
    private Object install(JSONObject a) throws Exception {
        byte[] bytes = verifiedUpdate(a, new JSONObject(), true);
        push("updateCenter", new JSONObject().put("step", "install"));
        PackageInstaller pi = c.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams sp = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        sp.setAppPackageName(c.getPackageName());
        int id = pi.createSession(sp);
        PackageInstaller.Session ses = null;
        boolean committed = false;
        try {
            ses = pi.openSession(id);
            java.io.OutputStream out = ses.openWrite("app", 0, bytes.length);
            try { out.write(bytes); ses.fsync(out); } finally { Io.close(out); }
            ses.commit(Compat.reply(c, INSTALLED, 2).getIntentSender());
            committed = true;
            push("updateCenter", new JSONObject().put("step", "submitted"));
        } finally {
            if (ses != null) ses.close();
            // Do not leave a half-written installation session when a write or commit fails.
            if (!committed) try { pi.abandonSession(id); } catch (Exception ignored) { }
        }
        return null;
    }

    private static final String INSTALLED = "dev.lgv60.toolkit.INSTALLED";

    private void onInstall(Intent i) {
        int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent ask = i.getParcelableExtra(Intent.EXTRA_INTENT);
            if (ask != null) try { c.startActivity(ask.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception e) { toast("E_INSTALL"); }
            else toast("E_INSTALL");
        } else if (st == PackageInstaller.STATUS_FAILURE_ABORTED) toast("E_CANCELLED_INSTALL");
        else if (st != PackageInstaller.STATUS_SUCCESS) toast("E_INSTALL");
    }

    private static void toast(String code) { Ui u = ui; if (u != null) u.push("toast", JSONObject.quote(code)); }

    /** Reads an APK's version. Refuses anything that is not this app. */
    private JSONObject apk(File f) throws Exception {
        PackageInfo p = c.getPackageManager().getPackageArchiveInfo(f.getPath(), PackageManager.GET_SIGNATURES);
        if (p == null || !c.getPackageName().equals(p.packageName)) throw new Fail("E_NOT_THIS_APP");
        PackageInfo mine = c.getPackageManager().getPackageInfo(c.getPackageName(), PackageManager.GET_SIGNATURES);
        if (p.signatures == null || p.signatures.length == 0 || mine.signatures == null || mine.signatures.length == 0 || !Arrays.equals(p.signatures, mine.signatures)) throw new Fail("E_OTHER_KEY");
        List<String> fingerprints = new ArrayList<>();
        for (android.content.pm.Signature sig : p.signatures) fingerprints.add(Io.hex(Io.sha().digest(sig.toByteArray())));
        java.util.Collections.sort(fingerprints);
        return new JSONObject().put("version", p.versionName).put("code", p.versionCode).put("size", f.length())
                .put("packageName", p.packageName).put("signerSha256", new JSONArray(fingerprints));
    }

    private int code() {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionCode; } catch (Exception e) { return 0; }
    }

    private BackupVault backupVault() { return new BackupVault(new File(c.getFilesDir(), "backup-vault"), folder()); }

    private Object vaultWork(final String m, final JSONObject a) throws Exception {
        if (!m.equals("vaultVerify") && !storageOk()) throw new Fail("E_STORAGE");
        final String password = a.getString("password"); a.remove("password");
        final String kind = a.optString("kind"), source = a.optString("source"), id = a.optString("id");
        return start(m, new JSONObject().put("title", a.optString("title", m)), new Work() {
            @Override public void run(UiJob j) throws Exception {
                BackupVault v = backupVault();
                j.emit("phase", "phase", "check", "name", "Vault");
                if (m.equals("vaultSeal")) j.emit("result", "id", v.seal(kind, source, password, j));
                else {
                    JSONObject r = m.equals("vaultRestore") ? v.restore(id, password, j) : v.verify(id, password, j);
                    j.emit("result", "verified", r.getBoolean("verified"), "folder", r.optString("folder"));
                }
            }
        });
    }

    // ---- admin: only useful with the owner's GitHub token ----

    private static final long STAY_OPEN = 15 * 60000L;
    private JSONObject secret;
    private long secretAt;
    private byte[] base;

    private Vault vault() { return new Vault(new File(c.getFilesDir(), "admin.json")); }

    private synchronized JSONObject secret() throws Fail {
        long now = android.os.SystemClock.elapsedRealtime();
        if (secret == null || now - secretAt > STAY_OPEN) { secret = null; base = null; throw new Fail("E_LOCKED"); }
        secretAt = now;
        return secret;
    }

    private synchronized void unlock(JSONObject s) { secret = s; secretAt = android.os.SystemClock.elapsedRealtime(); }

    private JSONObject adminState() throws JSONException {
        boolean open;
        String repo = "";
        try { repo = secret().getString("repo"); open = true; } catch (Fail f) { open = false; }
        return new JSONObject().put("exists", vault().exists()).put("open", open).put("repo", repo).put("home", Cloud.REPO).put("finger", Finger.on(c)).put("fingerCan", Finger.can(c));
    }

    /** For the fingerprint: what is locked behind it, and what opening it gives back. */
    byte[] fingerSecret() throws Exception { return secret().toString().getBytes("UTF-8"); }
    JSONObject fingerOpened(byte[] s) throws Exception { if (s != null) unlock(new JSONObject(new String(s, "UTF-8"))); return adminState(); }

    private static JSONObject check(JSONObject a) throws Exception {
        String token = a.getString("token").trim();
        return new GitHub(a.getString("repo").trim(), token).find(Cloud.SITE).put("token", token);
    }

    private Object admin(String m, JSONObject a) throws Exception {
        if (m.equals("adminState")) return adminState();
        if (m.equals("adminCheck")) { JSONObject r = check(a); r.remove("token"); return r; }
        if (m.equals("adminSetup")) {
            JSONObject s = check(a);
            vault().save(a.getString("password"), s);
            Finger.off(c);
            unlock(s);
            return adminState();
        }
        if (m.equals("adminFingerOff")) { Finger.off(c); return adminState(); }
        if (m.equals("adminOpen")) { unlock(vault().open(a.getString("password"), System.currentTimeMillis())); return adminState(); }
        if (m.equals("adminLock")) { synchronized (this) { secret = null; base = null; } return adminState(); }
        if (m.equals("adminForget")) { vault().delete(); Finger.off(c); synchronized (this) { secret = null; base = null; } return adminState(); }
        if (m.equals("adminPassword")) {
            JSONObject s = vault().open(a.getString("old"), System.currentTimeMillis());
            vault().save(a.getString("password"), s);
            unlock(s);
            return adminState();
        }
        JSONObject s = secret();
        GitHub g = new GitHub(s.getString("repo"), s.getString("token"));
        String dir = s.getString("dir") + Cloud.DIR, branch = s.getString("branch");
        if (m.equals("adminLoad")) {
            byte[] d = g.read(dir + Cloud.FILE, branch);
            base = d == null ? new byte[0] : d;
            return new JSONObject().put("data", d == null ? JSONObject.NULL : new JSONObject(new String(d, "UTF-8")));
        }
        if (m.equals("adminReleaseCheck")) {
            JSONObject old = checkedPublishedRevision(g, dir, branch, base);
            return inspectRelease(Cloud.base(s.getString("repo")), old, a.optString("apkTrack"),
                    readPickedApk(a.getString("apk")), a);
        }
        if (m.equals("publish")) return publish(g, Cloud.base(s.getString("repo")), dir, branch, a);
        throw new Fail("E_UNKNOWN", m);
    }

    /** Refresh the exact revision observed by the owner, before preflight or any release upload. */
    private JSONObject checkedPublishedRevision(GitHub g, String dir, String branch, byte[] expected) throws Exception {
        if (expected == null) throw new Fail("E_CONFLICT");
        byte[] current = g.read(dir + Cloud.FILE, branch);
        if (expected.length == 0 ? current != null : !Arrays.equals(expected, current)) throw new Fail("E_CONFLICT");
        return expected.length == 0 ? new JSONObject() : new JSONObject(new String(expected, "UTF-8"));
    }

    private byte[] readPickedApk(String token) throws Exception {
        Src s = src(new JSONObject().put("token", token));
        InputStream in = s.open();
        try {
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            copyApk(in, out); return out.toByteArray();
        } finally { Io.close(in); }
    }

    /** A read-only, honest release report; production publish calls the same gate again. */
    private JSONObject inspectRelease(String from, JSONObject old, String track, byte[] bytes, JSONObject shown) throws Exception {
        JSONObject info = checkedApk(bytes);
        if (shown.optInt("code") != info.getInt("code") || !info.getString("version").equals(shown.optString("version"))
                || shown.optLong("size") != bytes.length) throw new Fail("E_BAD_UPDATE", "Picked APK changed; select it again");
        JSONObject report = ReleaseCheck.policy(old, info, track);
        JSONObject stable = old.optJSONObject(UpdateTrack.STABLE), beta = old.optJSONObject(UpdateTrack.BETA);
        JSONObject baseline = stable != null ? stable : beta;
        if (baseline != null) {
            JSONObject previous = checkedApk(publishedApk(from, baseline));
            if (previous.getInt("code") != baseline.optInt("code") || !previous.getString("version").equals(baseline.optString("version")))
                throw new Fail("E_BAD_UPDATE", "Published baseline version does not match its APK");
            report.put("baseline", stable != null ? "stable" : "beta").put("baselineSha256", previous.getString("sha256"))
                    .put("originalSignerVerified", true);
        } else report.put("baseline", "none").put("originalSignerVerified", JSONObject.NULL);
        return report.put("ready", true).put("track", track).put("revision", old.optInt("rev"))
                .put("code", info.getInt("code")).put("version", info.getString("version")).put("size", bytes.length)
                .put("packageName", info.getString("packageName")).put("sha256", info.getString("sha256"))
                .put("signerSha256", info.getJSONArray("signerSha256"));
    }

    private JSONObject publish(GitHub g, String from, String dir, String branch, JSONObject a) throws Exception {
        JSONObject data = a.getJSONObject("data");
        byte[] expected = base;
        JSONObject old = checkedPublishedRevision(g, dir, branch, expected);
        int rev = old.optInt("rev") + 1;
        if (!data.has(UpdateTrack.BETA) && old.has(UpdateTrack.BETA)) data.put(UpdateTrack.BETA, old.opt(UpdateTrack.BETA));
        String apkToken = a.optString("apk");
        if (!apkToken.isEmpty()) {
            String track = a.optString("apkTrack", "stable");
            if (!"stable".equals(track) && !"beta".equals(track)) throw new Fail("E_BAD_UPDATE");
            boolean beta = "beta".equals(track);
            String key = beta ? UpdateTrack.BETA : UpdateTrack.STABLE;
            byte[] b = readPickedApk(apkToken);
            JSONObject u = data.getJSONObject(key);
            JSONObject info = inspectRelease(from, old, track, b, u);
            if (!ReleaseCheck.matchesPin(a.optJSONObject("releasePin"), info, track, old.optInt("rev")))
                throw new Fail("E_BAD_UPDATE", "APK or channel changed since review; verify it again");
            int code = info.getInt("code");
            push("pub", new JSONObject().put("step", "apk"));
            String name = "V60-Toolkit-" + (beta ? "beta-" : "") + code + ".apk";
            g.create(dir + name, branch, b, "V60 Toolkit " + u.getString("version") + (beta ? " Beta" : "") + " APK");
            u.put("file", name).put("size", b.length).put("sha256", info.getString("sha256"));
            if (beta) u.put("must", false);
        }
        push("pub", new JSONObject().put("step", "save"));
        byte[] out = data.put("v", 1).put("rev", rev).put("time", System.currentTimeMillis()).toString(1).getBytes("UTF-8");
        if (out.length > 900000) throw new Fail("E_TOO_LONG");
        g.write(dir + Cloud.FILE, branch, out, a.optString("message", "V60 Toolkit data"), expected);
        base = out;
        push("pub", new JSONObject().put("step", "wait"));
        boolean live = false;
        for (int i = 0; i < 36 && !live; i++) {
            Thread.sleep(5000);
            try {
                Web w = Web.send("GET", from + Cloud.DIR + Cloud.FILE + "?r=" + rev + "." + i, null, null, 4 << 20);
                live = w.code == 200 && new JSONObject(w.text()).optInt("rev") >= rev;
            } catch (Exception retry) { android.util.Log.i("V60Toolkit", "not live yet"); }
        }
        if (live) cloud(true);
        return new JSONObject().put("live", live).put("data", data);
    }

    /** A picked picture, made small enough for the interface to crop. */
    private JSONObject image(JSONObject a) throws Exception {
        Src s = src(a);
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        BitmapFactory.decodeStream(s.open(), null, o);
        if (o.outWidth <= 0) throw new Fail("E_NOT_IMAGE", s.name);
        o.inJustDecodeBounds = false;
        o.inSampleSize = 1;
        while (Math.min(o.outWidth, o.outHeight) / (o.inSampleSize * 2) >= 640) o.inSampleSize *= 2;
        Bitmap b = BitmapFactory.decodeStream(s.open(), null, o);
        if (b == null) throw new Fail("E_NOT_IMAGE", s.name);
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        b.compress(Bitmap.CompressFormat.JPEG, 90, out);
        return new JSONObject().put("src", "data:image/jpeg;base64," + dev.lgv60.toolkit.core.Base64.encode(out.toByteArray()));
    }

    private static void copyApk(InputStream in, java.io.OutputStream out) throws IOException {
        byte[] buffer = new byte[16384];
        long total = 0;
        int n;
        while ((n = in.read(buffer)) != -1) {
            if (n == 0) continue;
            total += n;
            if (total > UpdateTrack.MAX_APK) throw new Fail("E_BAD_UPDATE");
            out.write(buffer, 0, n);
        }
        if (total == 0) throw new Fail("E_BAD_UPDATE");
    }

    private JSONObject apkInfo(JSONObject a) throws Exception {
        Src s = src(a);
        File f = File.createTempFile("picked-", ".apk", c.getCacheDir());
        try {
            InputStream in = s.open();
            try {
                FileOutputStream o = new FileOutputStream(f);
                try { copyApk(in, o); } finally { Io.close(o); }
            } finally { Io.close(in); }
            return apk(f);
        } finally { f.delete(); }
    }

    /** The app as it runs on this phone, ready to be published: its own APK, without looking for the file. */
    private JSONObject myApk() throws Exception {
        File f = new File(c.getApplicationInfo().sourceDir);
        JSONObject r = apk(f);
        synchronized (picked) { String t = Integer.toString(nextPick++); picked.put(t, Src.of(f)); return r.put("token", t); }
    }

    private Object draft(JSONObject a) throws Exception {
        File f = new File(c.getFilesDir(), "draft.json");
        if (a.has("text")) { if (a.isNull("text")) f.delete(); else Io.writeText(f, a.getString("text")); return null; }
        return f.isFile() ? Io.readText(f) : null;
    }

    // ---- apps with their data ----

    private JSONObject appSizes() throws Exception {
        Access x = access(false);
        JSONObject k = new JSONObject();
        if (x.full) for (Map.Entry<Integer, Integer> e : Apps.keys(c, x.sh).entrySet()) k.put(e.getKey().toString(), e.getValue());
        return new JSONObject().put("sizes", Apps.sizes(x.sh, x.full)).put("keys", k).put("full", x.full).put("why", x.why);
    }

    /** How far this phone lets the app in: with logins, or only to the apps and their shared files. */
    private static final class Access { Shell sh; boolean full; String why = ""; }

    /** The way that worked last. Every use looks again whether it still does. */
    private static volatile Shell open;

    /** Tries root and Shizuku, each in all its ways. Without needing logins, less than root will do. */
    private Access access(boolean logins) throws Exception {
        Access x = new Access();
        List<Shell> l = new ArrayList<Shell>();
        // Started again after an update, the app may not have asked for its root yet.
        if (!RootShell.granted && "1".equals(prefs.getString("ui_root", ""))) RootShell.ask();
        if (RootShell.granted) for (String o : new String[] {null, "-M", "-mm"}) l.add(new RootShell(o));
        if (ShizukuLink.allowed() && ShizukuLink.uid() == 0) l.add(ShizukuLink.shell(c));
        Shell last = open;
        StringBuilder log = new StringBuilder();
        x.full = true;
        if (last != null && !l.isEmpty()) x.sh = GlobalShell.find(java.util.Collections.singletonList(last), null);
        if (x.sh == null) x.sh = GlobalShell.find(l, log);
        if (x.sh != null) { open = x.sh; checkOn(x.sh); return x; }
        open = null;
        if (!l.isEmpty() && storageOk() && (folder().isDirectory() || folder().mkdirs())) Io.writeText(new File(folder(), "last-access.txt"), "V60 Toolkit " + version() + ", " + Build.MODEL + ", Android " + Build.VERSION.RELEASE + "\n" + stamp() + "\n" + log);
        // A root shell that does not answer any more is no root: the permission was taken back.
        boolean gone = RootShell.granted && !RootShell.ask(), hidden = RootShell.granted || ShizukuLink.allowed() && ShizukuLink.uid() == 0;
        if (logins) throw new Fail(hidden ? "E_APP_HIDDEN" : gone ? "E_NO_ROOT" : ShizukuLink.allowed() ? "E_SHIZUKU_NOT_ROOT" : "E_NEED_ROOT");
        if (gone && !ShizukuLink.allowed()) throw new Fail("E_NO_ROOT");
        x.full = false;
        x.why = hidden ? "hidden" : "shizuku";
        x.sh = local(false);
        checkOn(x.sh);
        return x;
    }

    // ---- installing a saved app ----

    private static final String ASKED = "dev.lgv60.toolkit.ASKED", CHECK = "verifier_verify_adb_installs";
    private final java.util.concurrent.LinkedBlockingQueue<Intent> answers = new java.util.concurrent.LinkedBlockingQueue<Intent>();
    /** Android's install screen that could not be shown yet, because this app was not in front. */
    private volatile Intent unseen;

    /** Called when this app comes to the front. */
    void showUnseen() { Intent i = unseen; Ui u = ui; if (i != null && u != null && u.show(i)) unseen = null; }

    /** Puts Play Protect's look at quiet installs back as it was, also when this app was closed in the middle of one. */
    private void checkOn(Shell sh) {
        String old = prefs.getString("pp_old", null);
        if (old == null) return;
        try {
            sh.run(old.matches("[0-9]+") ? "settings put global " + CHECK + " " + old : "settings delete global " + CHECK);
            if (!sh.run("settings get global " + CHECK).text.trim().equals("0") || old.equals("0")) prefs.edit().remove("pp_old").commit();
        } catch (IOException later) { android.util.Log.w("V60Toolkit", "play protect", later); }
    }

    private final class Ask extends AppPack.Installer {
        Ask(String way) { screen = way.equals("screen"); unchecked = way.equals("unchecked"); }

        @Override public void before(Shell sh) throws IOException {
            prefs.edit().putString("pp_old", sh.run("settings get global " + CHECK).text.trim()).commit();
            sh.run("settings put global " + CHECK + " 0");
        }

        @Override public void after(Shell sh) { checkOn(sh); }

        @Override public void ask(String pkg, String label, List<AppPack.Piece> parts, dev.lgv60.toolkit.core.Job job) throws IOException {
            PackageInstaller pi = c.getPackageManager().getPackageInstaller();
            long total = 0;
            for (AppPack.Piece p : parts) total += p.size();
            int id = -1;
            boolean ok = false;
            try {
                PackageInstaller.SessionParams sp = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                sp.setAppPackageName(pkg);
                sp.setSize(total);
                answers.clear();
                id = pi.createSession(sp);
                PackageInstaller.Session s = pi.openSession(id);
                try {
                    byte[] b = new byte[Io.BUF];
                    for (AppPack.Piece p : parts) {
                        java.io.OutputStream o = s.openWrite(p.name(), 0, p.size());
                        InputStream in = null;
                        try {
                            in = p.open();
                            int n;
                            while ((n = in.read(b)) > 0) { job.check(); o.write(b, 0, n); }
                            s.fsync(o);
                        } finally { Io.close(in); Io.close(o); }
                    }
                    s.commit(Compat.reply(c, ASKED, id).getIntentSender());
                } finally { s.close(); }
                long end = android.os.SystemClock.elapsedRealtime() + 20 * 60000L;
                while (true) {
                    job.check();
                    Intent i;
                    try { i = answers.poll(300, java.util.concurrent.TimeUnit.MILLISECONDS); } catch (InterruptedException e) { throw new Fail("E_CANCELLED"); }
                    if (i == null) { if (android.os.SystemClock.elapsedRealtime() > end) throw new Fail("E_APP_DECLINED", label); continue; }
                    if (i.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, id) != id) continue;
                    int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
                    if (st == PackageInstaller.STATUS_SUCCESS) { ok = true; return; }
                    if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                        Intent q = i.getParcelableExtra(Intent.EXTRA_INTENT);
                        if (q == null) throw new Fail("E_APP_INSTALL", "");
                        unseen = q;
                        showUnseen();
                        if (unseen != null) Compat.tell(c, 74, urdu() ? label + " install karein" : "Install " + label, urdu() ? "Restore aap ke jawab ka intezar kar raha he" : "The restore is waiting for your answer", q);
                        continue;
                    }
                    Fail f = AppPack.why(i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE), label, total);
                    if (f.code.equals("E_APP_INSTALL") && (st == PackageInstaller.STATUS_FAILURE_ABORTED || st == PackageInstaller.STATUS_FAILURE_BLOCKED)) f = new Fail(st == PackageInstaller.STATUS_FAILURE_BLOCKED ? "E_APP_BLOCKED" : "E_APP_DECLINED", label);
                    throw f;
                }
            } catch (RuntimeException e) { throw new Fail("E_APP_INSTALL", String.valueOf(e.getMessage())); }
            finally {
                unseen = null;
                ((android.app.NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).cancel(74);
                if (!ok && id >= 0) try { pi.abandonSession(id); } catch (RuntimeException gone) { /* it ended by itself */ }
            }
        }
    }

    private static File appsFolder() { return new File(folder(), "Apps"); }

    private static boolean ours(String name) { return name.endsWith(AppPack.EXT) || name.endsWith(DataPack.EXT); }
    private static boolean data(File f) { return f.getName().endsWith(DataPack.EXT); }
    private static JSONObject about(File f) throws IOException, JSONException { return data(f) ? DataPack.info(f) : AppPack.info(f); }

    private static File appFile(JSONObject a) throws Fail, JSONException {
        String n = a.getString("file");
        File f = new File(appsFolder(), n);
        if (n.contains("/") || n.startsWith(".") || !ours(n) || !f.isFile()) throw new Fail("E_NOT_FOUND", n);
        return f;
    }

    byte[] savedIcon(String file) { try { if (!file.endsWith(AppPack.EXT)) return null; return AppPack.icon(appFile(new JSONObject().put("file", file))); } catch (Exception e) { return null; } }

    private JSONArray appFiles() throws JSONException {
        File[] all = appsFolder().listFiles();
        List<JSONObject> l = new ArrayList<JSONObject>();
        if (all != null) for (File f : all) {
            if (!ours(f.getName())) continue;
            try {
                JSONObject i = about(f);
                if (data(f)) {
                    l.add(new JSONObject().put("file", f.getName()).put("pkg", i.getString("pkg")).put("label", i.optString("label")).put("count", i.optLong("count")).put("time", i.optLong("time")).put("size", f.length()).put("locked", i.optBoolean("locked")).put("kind", i.optString("kind", "backup")));
                    continue;
                }
                JSONArray parts = i.getJSONArray("parts");
                boolean big = false;
                long apk = 0, inside = 0, large = 0;
                for (int k = 0; k < parts.length(); k++) {
                    JSONObject x = parts.getJSONObject(k);
                    String area = x.getString("area");
                    if (area.equals("apk")) apk += x.optLong("size"); else if (area.equals("data") || area.equals("device")) inside += x.optLong("size"); else { large += x.optLong("size"); big = true; }
                }
                JSONArray perms = i.optJSONArray("perms");
                JSONObject ops = i.optJSONObject("ops");
                l.add(new JSONObject().put("file", f.getName()).put("pkg", i.getString("pkg")).put("label", i.optString("label")).put("version", i.optString("version")).put("code", i.optInt("code")).put("time", i.optLong("time"))
                    .put("size", f.length()).put("locked", i.optBoolean("locked")).put("kind", i.optString("kind", "backup")).put("keys", i.optInt("keys")).put("light", i.optBoolean("light")).put("apk", apk).put("inside", inside).put("large", large).put("allowed", (perms == null ? 0 : perms.length()) + (ops == null ? 0 : ops.length())).put("big", big).put("installed", Apps.installed(c, i.getString("pkg"))));
            } catch (Exception broken) { android.util.Log.w("V60Toolkit", "app file " + f, broken); }
        }
        java.util.Collections.sort(l, new Comparator<JSONObject>() {
            @Override public int compare(JSONObject x, JSONObject y) { long d = y.optLong("time") - x.optLong("time"); return d > 0 ? 1 : d < 0 ? -1 : 0; }
        });
        JSONArray r = new JSONArray();
        for (JSONObject o : l) r.put(o);
        return r;
    }

    private static List<String> strings(JSONArray a) throws JSONException {
        List<String> l = new ArrayList<String>();
        for (int i = 0; a != null && i < a.length(); i++) l.add(a.getString(i));
        return l;
    }

    private Object appsBackup(final JSONObject a) throws Exception {
        if (!storageOk()) throw new Fail("E_STORAGE");
        final List<String> pkgs = strings(a.getJSONArray("pkgs"));
        if (pkgs.isEmpty()) throw new Fail("E_NOTHING_CHOSEN");
        return start("apps", a, new Work() { @Override public void run(UiJob j) throws Exception { saveApps(pkgs, a.optBoolean("big"), a.optBoolean("same"), "backup", j); } });
    }

    /** Saves apps one after another. One that fails does not stop the others. Returns how many were saved. */
    private int saveApps(List<String> pkgs, boolean big, boolean skipSame, String kind, UiJob j) throws Exception {
        Access x = access(false);
        Shell sh = x.sh;
        PackageManager pm = c.getPackageManager();
        Map<Integer, Integer> keys = x.full ? Apps.keys(c, sh) : new HashMap<Integer, Integer>();
        JSONObject sizes = Apps.sizes(sh, x.full);
        List<PackageInfo> todo = new ArrayList<PackageInfo>();
        List<String> kinds = new ArrayList<String>();
        long total = 0;
        for (String p : pkgs) {
            if (PhoneData.KINDS.contains(p)) { kinds.add(p); total += DATA_GUESS; continue; }
            PackageInfo i;
            try { i = pm.getPackageInfo(p, PackageManager.GET_PERMISSIONS); } catch (PackageManager.NameNotFoundException gone) { continue; }
            if (!Apps.mayTouch(c, i.applicationInfo)) continue;
            todo.add(i);
            if (big) sizes.put(p, sizes.optLong(p) + AppPack.bigSize(sh, p));
            total += guess(i, sizes);
        }
        if (!folder().isDirectory() && !folder().mkdirs()) throw new Fail("E_FOLDER", folder().getName());
        if (folder().getUsableSpace() < total + (200L << 20)) throw new Fail("E_SPACE", Long.toString(total + (200L << 20)));
        Safe.Key key = key();
        JSONArray failed = new JSONArray();
        int done = 0, left = 0, same = 0, count = kinds.size() + todo.size();
        Map<String, String> marks = skipSame ? marks() : new HashMap<String, String>();
        long before = 0;
        for (String kind1 : kinds) {
            String label = PhoneData.label(kind1);
            j.check();
            j.emit("part_start", "name", label, "dev", kind1, "index", kinds.indexOf(kind1), "count", count);
            JSONObject o = new JSONObject().put("pkg", kind1).put("label", label).put("kind", kind).put("android", Build.VERSION.RELEASE).put("model", Build.MODEL).put("guess", DATA_GUESS).put("before", before).put("total", total);
            String name = PhoneData.fileName(kind1) + "_" + stamp();
            File out = new File(appsFolder(), name + DataPack.EXT);
            for (int n = 2; out.exists(); n++) out = new File(appsFolder(), name + "-" + n + DataPack.EXT);
            try {
                JSONObject i = PhoneData.save(c, sh, kind1, o, key, out, System.currentTimeMillis(), j);
                done++;
                j.emit("part_ok", "name", label, "dev", kind1, "blank", false, "entries", i.optLong("count"));
            } catch (Fail f) {
                if (f.code.equals("E_CANCELLED") || f.code.equals("E_WRITE") || f.code.equals("E_NEED_ROOT")) throw f;
                failed.put(label);
                j.emit("part_fail", "name", label, "dev", kind1, "code", f.code);
            }
            before += DATA_GUESS;
        }
        for (int k = 0; k < todo.size(); k++) {
            PackageInfo i = todo.get(k);
            String pkg = i.packageName;
            j.check();
            JSONObject app = Apps.describe(c, i).put("kind", kind).put("android", Build.VERSION.RELEASE).put("model", Build.MODEL).put("keys", keys.containsKey(i.applicationInfo.uid) ? keys.get(i.applicationInfo.uid) : 0);
            String label = app.getString("label");
            j.emit("part_start", "name", label, "dev", pkg, "index", kinds.size() + k, "count", count);
            long g = guess(i, sizes);
            String nice = label.replaceAll("[^A-Za-z0-9 ._-]", "").trim();
            File out = new File(appsFolder(), (nice.isEmpty() ? pkg : nice.length() > 40 ? nice.substring(0, 40).trim() : nice) + "_" + stamp() + AppPack.EXT);
            for (int n = 2; out.exists(); n++) out = new File(appsFolder(), pkg + "_" + stamp() + "-" + n + AppPack.EXT);
            try {
                JSONObject r = AppPack.save(sh, app.put("guess", g).put("before", before).put("total", total).put("last", marks.containsKey(pkg) ? marks.get(pkg) : ""), Apps.apks(i.applicationInfo), Apps.icon(c, pkg), x.full, big, key, out, System.currentTimeMillis(), j);
                left += r.optInt("left");
                if (r.optBoolean("same")) same++; else done++;
                j.emit("part_ok", "name", label, "dev", pkg, "blank", false, "same", r.optBoolean("same"));
            } catch (Fail f) {
                if (f.code.equals("E_CANCELLED") || f.code.equals("E_WRITE") || f.code.equals("E_NEED_ROOT")) throw f;
                failed.put(label);
                j.emit("part_fail", "name", label, "dev", pkg, "code", f.code);
            }
            before += g;
        }
        if (done + same == 0) throw new Fail("E_APP_NONE");
        j.emit("result", "saved", done, "failed", failed, "locked", key != null, "light", !x.full, "left", left, "same", same);
        return done + same;
    }

    /** Room set aside for messages, calls or networks, which are small. */
    private static final long DATA_GUESS = 4 << 20;

    /** The change mark of the newest file of each app. */
    private static Map<String, String> marks() {
        final Map<String, String> r = new HashMap<String, String>();
        Map<String, Long> at = new HashMap<String, Long>();
        File[] all = appsFolder().listFiles();
        if (all != null) for (File f : all) if (f.getName().endsWith(AppPack.EXT)) try {
            JSONObject i = AppPack.info(f);
            String p = i.getString("pkg");
            if (at.containsKey(p) && at.get(p) > i.optLong("time")) continue;
            at.put(p, i.optLong("time"));
            r.put(p, i.optString("mark"));
        } catch (Exception unreadable) { /* not a finished one */ }
        return r;
    }

    private static long guess(PackageInfo i, JSONObject sizes) {
        long n = sizes.optLong(i.packageName);
        for (String f : Apps.apks(i.applicationInfo)) n += new File(f).length();
        return Math.max(1, n);
    }

    private Object appRestore(final JSONObject a) throws Exception {
        final File f = appFile(a);
        if (data(f)) {
            new DataPack.Reader(f, key(), a.optString("password")).close();
            return start("dataRestore", a, new Work() {
                @Override public void run(UiJob j) throws Exception {
                    JSONObject r = PhoneData.restore(c, access(false).sh, f, key(), a.optString("password"), j);
                    j.emit("result", "type", r.getString("type"), "added", r.getLong("added"), "had", r.getLong("had"), "failed", r.optJSONArray("left") == null ? new JSONArray() : r.getJSONArray("left"), "lost", r.getLong("failed"));
                }
            });
        }
        // A wrong password should be said at once, not after the progress screen has opened.
        final JSONObject info = AppPack.info(f);
        if (info.optBoolean("locked")) firstPiece(f, a.optString("password"));
        return start("appRestore", a, new Work() {
            @Override public void run(UiJob j) throws Exception {
                Shell sh = access(a.optBoolean("data")).sh;
                JSONObject r = AppPack.restore(sh, f, key(), a.optString("password"), a.optBoolean("app"), a.optBoolean("data"), a.optBoolean("big"), Apps.installed(c, info.getString("pkg")), Build.VERSION.SDK_INT, new Ask(a.optString("way")), j);
                j.emit("result", "label", info.optString("label"), "pkg", info.getString("pkg"), "keys", info.optInt("keys"), "light", !a.optBoolean("data"), "later", r.optBoolean("later"));
            }
        });
    }

    private void firstPiece(File f, String password) throws Exception {
        Src s = Src.of(f);
        try { Safe.open(new dev.lgv60.toolkit.core.ZipPeek(s).open(AppPack.info(f).getJSONArray("parts").getJSONObject(0).getString("file")), key(), password); } finally { s.close(); }
    }

    /** Brings back several saved files, one after another. One that fails does not stop the others. */
    private Object appsRestore(final JSONObject a) throws Exception {
        final List<File> files = new ArrayList<File>();
        for (String n : strings(a.getJSONArray("files"))) files.add(appFile(new JSONObject().put("file", n)));
        if (files.isEmpty()) throw new Fail("E_NOTHING_CHOSEN");
        final String pass = a.optString("password");
        // A wrong password is said at once. Files locked with yet another one are named at the end.
        for (File f : files) if (about(f).optBoolean("locked")) { if (data(f)) new DataPack.Reader(f, key(), pass).close(); else firstPiece(f, pass); break; }
        return start("appsRestore", a, new Work() {
            @Override public void run(UiJob j) throws Exception {
                Access x = access(false);
                JSONArray failed = new JSONArray(), blocked = new JSONArray(), later = new JSONArray();
                int done = 0, light = 0, keys = 0;
                for (int k = 0; k < files.size(); k++) {
                    File f = files.get(k);
                    j.check();
                    JSONObject i = about(f);
                    String label = i.optString("label"), pkg = i.getString("pkg");
                    j.emit("part_start", "name", label, "dev", f.getName(), "index", k, "count", files.size());
                    try {
                        if (data(f)) PhoneData.restore(c, x.sh, f, key(), pass, j);
                        else {
                            int here = Apps.installed(c, pkg);
                            boolean inside = a.optBoolean("data") && x.full && !i.optBoolean("light"), big = a.optBoolean("big") && AppPack.hasBig(i);
                            if (!inside) light++;
                            if (here < i.optLong("code") || inside || big) {
                                JSONObject r = AppPack.restore(x.sh, f, key(), pass, true, inside, big, here, Build.VERSION.SDK_INT, new Ask(a.optString("way")), j);
                                if (r.optBoolean("later")) later.put(label);
                                if (inside && i.optInt("keys") > 0) keys++;
                            }
                        }
                        done++;
                        j.emit("part_ok", "name", label, "dev", f.getName(), "blank", false);
                    } catch (Fail e) {
                        if (e.code.equals("E_CANCELLED") || e.code.equals("E_NO_ROOT")) throw e;
                        failed.put(label);
                        if (e.code.equals("E_APP_BLOCKED") || e.code.equals("E_APP_DECLINED")) blocked.put(f.getName());
                        j.emit("part_fail", "name", label, "dev", f.getName(), "code", e.code, "detail", e.detail);
                    } catch (JSONException e) { failed.put(label); j.emit("part_fail", "name", label, "dev", f.getName(), "code", "E_APP_DAMAGED"); }
                }
                j.emit("result", "restored", done, "failed", failed, "blocked", blocked, "later", later, "lights", light, "keyed", keys);
            }
        });
    }

    private Object appCheck(final JSONObject a) throws Exception {
        final File f = appFile(a);
        if (data(f)) {
            new DataPack.Reader(f, key(), a.optString("password")).close();
            return start("verify", a, new Work() { @Override public void run(UiJob j) throws Exception { j.emit("phase", "phase", "data_check", "name", a.optString("label")); DataPack.check(f, key(), a.optString("password"), j); j.emit("result", "bad", new JSONArray()); } });
        }
        if (AppPack.info(f).optBoolean("locked")) firstPiece(f, a.optString("password"));
        return start("verify", a, new Work() { @Override public void run(UiJob j) throws Exception { j.emit("phase", "phase", "app_check", "name", a.optString("label")); AppPack.check(f, key(), a.optString("password"), null, j); j.emit("result", "bad", new JSONArray()); } });
    }

    // ---- the password for app backups and cloud files ----

    private Safe.Key key() {
        String s = prefs.getString("lock", "");
        return s.isEmpty() ? null : Safe.Key.load(s);
    }

    private JSONObject lock(JSONObject a) throws Exception {
        if (a.optBoolean("off")) prefs.edit().remove("lock").apply();
        else if (a.has("password")) prefs.edit().putString("lock", Safe.Key.create(a.getString("password")).store()).apply();
        return new JSONObject().put("on", key() != null);
    }

    // ---- one locked file for Google Drive or another place ----

    private final Map<String, Uri> places = new HashMap<String, Uri>();
    private final HashSet<String> createdPlaces = new HashSet<String>();

    /** Called by the activity when the user has chosen where a file goes, or which one to bring back. */
    JSONObject place(Uri u, String name, long size) throws JSONException {
        return place(u, name, size, false);
    }
    JSONObject place(Uri u, String name, long size, boolean created) throws JSONException {
        synchronized (places) {
            String t = "u" + nextPick++;
            places.put(t, u);
            if (created && "content".equals(u.getScheme())) createdPlaces.add(t);
            return new JSONObject().put("token", t).put("name", name).put("size", size);
        }
    }

    private Uri place(JSONObject a) throws Fail {
        synchronized (places) {
            String t = a.optString("token"); Uri u = places.get(t);
            if (u == null) throw new Fail("E_PICK_AGAIN");
            createdPlaces.remove(t); // A token used by another operation cannot be reused for download export.
            return u;
        }
    }
    private Uri takeCreatedPlace(JSONObject a) throws Fail {
        synchronized (places) {
            String t = a.optString("token");
            Uri u = places.get(t);
            if (u == null || !"content".equals(u.getScheme()) || !createdPlaces.remove(t)) throw new Fail("E_PICK_AGAIN");
            places.remove(t); // New-document selection is single use; a fetched document is never accepted.
            return u;
        }
    }

    private Object cloudSend(final JSONObject a) throws Exception {
        final File what = a.has("file") ? appFile(a) : existing(a);
        final Uri to = place(a);
        final Safe.Key k = key();
        if (k == null) throw new Fail("E_LOCK_FIRST");
        return start("cloudSend", a, new Work() {
            @Override public void run(UiJob j) throws Exception {
                java.io.OutputStream o = c.getContentResolver().openOutputStream(to, "w");
                if (o == null) throw new Fail("E_CLOUD_WRITE");
                j.emit("phase", "phase", "cloud_send", "name", what.getName());
                try { CloudBox.send(what, new java.io.BufferedOutputStream(o, Io.BUF), k, j); } finally { Io.close(o); }
                prefs.edit().putString("ui_lastCloud", Long.toString(System.currentTimeMillis())).apply();
                j.emit("result", "cloud", true);
            }
        });
    }

    private Object cloudGet(final JSONObject a) throws Exception {
        if (!storageOk()) throw new Fail("E_STORAGE");
        final Uri from = place(a);
        InputStream probe = c.getContentResolver().openInputStream(from);
        if (probe == null) throw new Fail("E_CLOUD_READ");
        try { Safe.open(probe, key(), a.optString("password")); } finally { Io.close(probe); }
        return start("cloudGet", a, new Work() {
            @Override public void run(UiJob j) throws Exception {
                InputStream in = c.getContentResolver().openInputStream(from);
                if (in == null) throw new Fail("E_CLOUD_READ");
                if (!folder().isDirectory() && !folder().mkdirs()) throw new Fail("E_FOLDER", folder().getName());
                j.emit("phase", "phase", "cloud_get", "name", a.optString("file"));
                try {
                    File f = CloudBox.get(new java.io.BufferedInputStream(in, Io.BUF), key(), a.optString("password"), folder(), a.optLong("size"), j);
                    j.emit("result", "folder", f.isDirectory() ? f.getName() : "Apps/" + f.getName());
                } finally { Io.close(in); }
            }
        });
    }

    // ---- before flashing ----

    private Object inspect(JSONObject a) throws Exception {
        final Src s = src(a);
        return start("inspect", a, new Work() { @Override public void run(UiJob j) throws Exception { j.emit("phase", "phase", "check", "name", s.name); JSONObject r = AppPack.inspect(s, j); j.emit("result", "sha256", r.getString("sha256"), "bad", r.getJSONArray("bad"), "zip", r.getBoolean("zip")); } });
    }

    private JSONObject preflight() throws Exception {
        java.lang.Process p = new ProcessBuilder("sh", "-c", "getprop ro.boot.flash.locked; echo @; getprop ro.boot.vbmeta.device_state; echo @; getprop ro.boot.verifiedbootstate; echo @; getprop ro.boot.slot_suffix").start();
        String[] f = new String(Io.readAll(p.getInputStream()), "UTF-8").split("@", -1);
        String locked = f[0].trim(), state = f.length > 1 ? f[1].trim() : "", color = f.length > 2 ? f[2].trim() : "";
        Object open = locked.equals("0") || state.equals("unlocked") || color.equals("orange") ? Boolean.TRUE : locked.equals("1") || state.equals("locked") || color.equals("green") ? Boolean.FALSE : JSONObject.NULL;
        return new JSONObject().put("unlocked", open).put("slot", f.length > 3 ? f[3].trim() : "");
    }

    // ---- by itself ----

    private static volatile UiJob autoJob;

    static void stopAuto() { UiJob j = autoJob; if (j != null) j.cancel(); }

    /** Reads or changes the settings of the regular backup and of the news check. */
    private JSONObject autoSettings(JSONObject a) throws Exception {
        JSONObject o = a.has("auto") ? a.getJSONObject("auto") : new JSONObject(prefs.getString("auto", "{}"));
        boolean news = a.has("news") ? a.getBoolean("news") : prefs.getBoolean("news", false), change = a.has("auto") || a.has("news");
        // A setting is kept only when Android took the job. When the settings are just read, a refused job must not hide them.
        try { AutoJobs.plan(c, o, news); } catch (RuntimeException e) { if (change) throw e; android.util.Log.w("V60Toolkit", "plan", e); }
        if (change) prefs.edit().putString("auto", o.toString()).putBoolean("news", news).apply();
        return new JSONObject().put("auto", o).put("news", prefs.getBoolean("news", false)).put("last", new JSONObject(prefs.getString("auto_last", "{}"))).put("used", used(folder()));
    }

    private static long used(File d) {
        long n = 0;
        File[] f = d.listFiles();
        if (f != null) for (File x : f) n += x.isDirectory() ? used(x) : x.length();
        return n;
    }

    private Object autoNow() throws Exception {
        if (running) throw new Fail("E_BUSY");
        new Thread("auto-now") { @Override public void run() { try { autoBackup(true); } catch (Exception e) { android.util.Log.w("V60Toolkit", "auto", e); } } }.start();
        return null;
    }

    /** True when this automatic backup was made in the last twelve hours: a second try after a stop does not repeat it. */
    private static boolean recent(JSONObject i) { return i.optString("kind").equals("auto") && System.currentTimeMillis() - i.optLong("time") < 43200000L; }

    private static boolean partsRecent() {
        File[] all = folder().listFiles();
        if (all != null) for (File d : all) if (d.getName().startsWith("Auto_") && new File(d, Backup.INFO).isFile()) try { if (recent(Backup.info(d))) return true; } catch (Exception unreadable) { /* not a finished one */ }
        return false;
    }

    private static List<String> appsLeft(List<String> apps) {
        List<String> l = new ArrayList<String>(apps);
        File[] all = appsFolder().listFiles();
        if (all != null) for (File f : all) if (ours(f.getName())) try { JSONObject i = about(f); if (recent(i)) l.remove(i.getString("pkg")); } catch (Exception unreadable) { /* not a finished one */ }
        return l;
    }

    /** The regular backup. Returns false when Android should try again later. */
    boolean autoBackup(boolean all) throws Exception {
        JSONObject a = new JSONObject(prefs.getString("auto", "{}"));
        if (!a.optBoolean("on")) return true;
        UiJob j;
        synchronized (this) {
            if (running) return false;
            running = true;
            j = new UiJob("auto", "auto");
            autoJob = j;
        }
        JSONObject last = new JSONObject().put("time", System.currentTimeMillis());
        try {
            if (!storageOk()) throw new Fail("E_STORAGE");
            boolean parts = a.optBoolean("parts", true);
            // Apps can be saved over Shizuku; partitions need root.
            // Woken up by Android, this app gets its line to Shizuku a moment later.
            for (int i = 0; i < 20 && !RootShell.granted && !ShizukuLink.running() && ShizukuLink.installed(c); i++) Thread.sleep(250);
            if (!RootShell.granted && ShizukuLink.uid() != 0 && !RootShell.ask() && (parts || !ShizukuLink.allowed())) throw new Fail("E_NO_ROOT");
            int keep = Math.max(1, a.optInt("keep", 3));
            if (parts && (all || !partsRecent())) {
                Shell sh = local(true);
                Phone p = phone(sh, true);
                List<Part> want = new ArrayList<Part>();
                for (String n : Phone.MAIN) if (p.find(n, false) != null) want.add(p.find(n, false));
                for (String n : Phone.LUN5) if (p.find(n, true) != null) want.add(p.find(n, true));
                File d = fresh("Auto_" + stamp());
                try {
                    JSONObject i = Backup.save(sh, p, want, d, System.currentTimeMillis(), "auto", j);
                    last.put("parts", i.getJSONArray("parts").length());
                    if (i.getJSONArray("failed").length() > 0) last.put("missed", i.getJSONArray("failed").length());
                } catch (Exception e) { if (!new File(d, Backup.INFO).isFile()) wipe(d); throw e; }
                tidyFolders(keep);
            }
            List<String> apps = strings(a.optJSONArray("apps"));
            if (!all) apps = appsLeft(apps);
            if (!apps.isEmpty()) { last.put("apps", saveApps(apps, false, true, "auto", j)); tidyApps(keep); }
            last.put("ok", true);
        } catch (Fail f) { last.put("ok", false).put("code", f.code).put("detail", f.detail); }
        catch (Exception e) { last.put("ok", false).put("code", "E_OTHER").put("detail", String.valueOf(e.getMessage())); }
        finally { running = false; autoJob = null; }
        boolean stopped = "E_CANCELLED".equals(last.optString("code"));
        if (stopped) return false;
        prefs.edit().putString("auto_last", last.toString()).apply();
        remember(j, last, last.optLong("time"));
        try { history(); } catch (JSONException ignored) { }
        boolean ur = urdu(), ok = last.optBoolean("ok");
        String what = (last.has("parts") ? last.optInt("parts") + " partitions" : "") + (last.has("apps") ? (last.has("parts") ? ", " : "") + last.optInt("apps") + " apps" : "");
        Compat.tell(c, 71, ok ? ur ? "Backup khud ban gaya" : "Automatic backup saved" : ur ? "Khud wala backup nahi ho saka" : "Automatic backup did not work", ok ? what : ur ? "App kholein, Backup me Auto par wajah likhi he" : "Open the app: the reason is under Backup, Auto");
        push("env", null);
        return true;
    }

    private boolean urdu() { return "ur".equals(prefs.getString("ui_lang", "en")); }

    /** Keeps the newest automatic backups and removes older automatic ones. Backups made by hand are never touched. */
    private static void tidyFolders(int keep) {
        File[] all = folder().listFiles();
        if (all == null) return;
        final Map<File, Long> t = new HashMap<File, Long>();
        for (File d : all) if (new File(d, Backup.INFO).isFile()) try { JSONObject i = Backup.info(d); if (i.optString("kind").equals("auto")) t.put(d, i.optLong("time")); } catch (Exception unreadable) { /* leave it alone */ }
        for (File d : beyond(t, keep)) { new File(folder(), d.getName() + ".zip").delete(); wipe(d); }
    }

    private static void tidyApps(int keep) {
        File[] all = appsFolder().listFiles();
        if (all == null) return;
        Map<String, Map<File, Long>> by = new HashMap<String, Map<File, Long>>();
        for (File f : all) if (ours(f.getName())) try {
            JSONObject i = about(f);
            if (!i.optString("kind").equals("auto")) continue;
            String p = i.getString("pkg");
            if (!by.containsKey(p)) by.put(p, new HashMap<File, Long>());
            by.get(p).put(f, i.optLong("time"));
        } catch (Exception unreadable) { /* leave it alone */ }
        for (Map<File, Long> t : by.values()) for (File f : beyond(t, keep)) f.delete();
    }

    private static List<File> beyond(final Map<File, Long> t, int keep) {
        List<File> l = new ArrayList<File>(t.keySet());
        java.util.Collections.sort(l, new Comparator<File>() { @Override public int compare(File x, File y) { return t.get(y).compareTo(t.get(x)); } });
        return l.size() <= keep ? new ArrayList<File>() : l.subList(keep, l.size());
    }

    /** What could be new in the published data: the update's number, the notice, and the posts. */
    private JSONObject news(JSONObject d) {
        JSONObject r = new JSONObject();
        try {
            JSONObject u = UpdateTrack.choose(d, updateChannel()), n = d.optJSONObject("notice");
            r.put("code", u == null ? 0 : u.optInt("code"));
            r.put("notice", n != null && n.optBoolean("on") ? String.valueOf(n.opt("text")) : "");
            JSONArray posts = d.optJSONArray("posts"), p = new JSONArray();
            for (int i = 0; posts != null && i < posts.length(); i++) if (posts.getJSONObject(i).optBoolean("on", true)) p.put(posts.getJSONObject(i).optLong("time") + "|" + words(posts.getJSONObject(i).opt("title"), false));
            r.put("posts", p);
        } catch (JSONException e) { android.util.Log.w("V60Toolkit", "news", e); }
        return r;
    }

    private static String words(Object o, boolean ur) {
        if (!(o instanceof JSONObject)) return "";
        String en = ((JSONObject) o).optString("en"), u = ((JSONObject) o).optString("ur");
        return ur && !u.isEmpty() ? u : en.isEmpty() ? u : en;
    }

    /** Runs a few times a day when the user switched it on. Looks at the website; no push service is involved. */
    void lookForNews() throws Exception {
        String old = prefs.getString("seen", "");
        JSONObject d;
        synchronized (cloudLock) { d = new Cloud(new File(c.getFilesDir(), "published.json")).fetch(System.currentTimeMillis()); }
        if (d == null) return;
        JSONObject now = news(d);
        prefs.edit().putString("seen", now.toString()).apply();
        if (old.isEmpty()) return;
        JSONObject was = new JSONObject(old);
        boolean ur = urdu();
        JSONObject u = UpdateTrack.choose(d, updateChannel());
        if (u != null && now.optInt("code") > was.optInt("code") && now.optInt("code") > code()) {
            String version = u.optString("version") + (u == d.optJSONObject(UpdateTrack.BETA) ? " (Beta)" : "");
            Compat.tell(c, 72, ur ? "V60 Toolkit " + version + " aa gaya he" : "V60 Toolkit " + version + " is out", words(u.opt("text"), ur));
        }
        if (!now.optString("notice").isEmpty() && !now.optString("notice").equals(was.optString("notice"))) Compat.tell(c, 73, "V60 Toolkit", words(d.getJSONObject("notice").opt("text"), ur));
        List<String> known = strings(was.optJSONArray("posts"));
        JSONArray posts = d.optJSONArray("posts");
        int shown = 0;
        for (int i = 0; posts != null && i < posts.length() && shown < 3; i++) {
            JSONObject p = posts.getJSONObject(i);
            if (!p.optBoolean("on", true) || known.contains(p.optLong("time") + "|" + words(p.opt("title"), false))) continue;
            Compat.tell(c, 80 + shown++, words(p.opt("title"), ur), words(p.opt("text"), ur));
        }
    }

    /** The widget only reads the number; it never counts the phone. */
    void widgetOnline() throws Exception { online(false); }

    // ---- jobs ----

    private synchronized Object start(String kind, final JSONObject a, final Work w) throws Exception {
        if (running) throw new Fail("E_BUSY");
        running = true;
        final UiJob j = new UiJob(kind, a.optString("title", kind));
        job = j;
        WorkService.begin(c, j.title);
        final long begin = System.currentTimeMillis();
        new Thread("work") {
            @Override public void run() {
                JSONObject r = new JSONObject();
                try {
                    try { w.run(j); r.put("ok", true); }
                    catch (Fail f) { r.put("ok", false).put("code", f.code).put("detail", f.detail); }
                    catch (Throwable t) { android.util.Log.e("V60Toolkit", "job", t); r.put("ok", false).put("code", "E_OTHER").put("detail", String.valueOf(t.getMessage())); }
                } catch (JSONException impossible) { }
                running = false;
                j.finish(r);
                WorkService.end();
                saveLog(j);
                remember(j, r, begin);
            }
        }.start();
        return null;
    }

    // ---- what this app has done ----

    private final Object activityLock = new Object();

    /** The list of finished work, newest first. With "clear" it is emptied. */
    private JSONArray activity(JSONObject a) throws JSONException {
        synchronized (activityLock) {
            File f = new File(c.getFilesDir(), "activity.json");
            if (a.optBoolean("clear")) f.delete();
            try { return f.isFile() ? new JSONArray(Io.readText(f)) : new JSONArray(); } catch (IOException e) { return new JSONArray(); } catch (JSONException broken) { f.delete(); return new JSONArray(); }
        }
    }

    private void remember(UiJob j, JSONObject r, long begin) {
        try {
            String log = j.text();
            JSONObject o = new JSONObject().put("kind", j.kind).put("time", begin).put("took", System.currentTimeMillis() - begin).put("ok", r.optBoolean("ok")).put("code", r.optString("code")).put("detail", r.optString("detail")).put("parts", r.optInt("parts")).put("result", j.result()).put("log", log.length() > 6000 ? log.substring(log.length() - 6000) : log);
            synchronized (activityLock) {
                JSONArray old = activity(new JSONObject()), l = new JSONArray().put(o);
                for (int i = 0; i < old.length() && i < 59; i++) l.put(old.get(i));
                Io.writeText(new File(c.getFilesDir(), "activity.json"), l.toString());
            }
            push("activity", null);
        } catch (Exception e) { android.util.Log.w("V60Toolkit", "activity", e); }
    }

    /** The last job's log, in the backup folder, so a problem can be reported with it. It holds no IMEI or serial number. */
    private void saveLog(UiJob j) {
        try {
            File d = folder();
            if (!storageOk() || !d.isDirectory() && !d.mkdirs()) return;
            Io.writeText(new File(d, "last-log.txt"), "V60 Toolkit " + version() + ", " + Build.MODEL + " (" + Build.DEVICE + "), Android " + Build.VERSION.RELEASE + "\n" + stamp() + " " + j.kind + "\n" + j.text());
        } catch (IOException e) { android.util.Log.w("V60Toolkit", "log", e); }
    }
}
