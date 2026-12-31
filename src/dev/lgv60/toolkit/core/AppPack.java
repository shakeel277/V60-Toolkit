package dev.lgv60.toolkit.core;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;
import java.util.zip.CRC32;
import java.util.zip.GZIPInputStream;
import java.util.zip.GZIPOutputStream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * One app in one file: its APK parts, its private data (that is where logins live) and, when asked, its big files.
 * The file is an ordinary ZIP. With a password every part inside it is locked; only the name and icon stay readable.
 */
public final class AppPack {
    public static final String EXT = ".v60app", INFO = "info.json", ICON = "icon.png";
    /** Tests point these at a fake phone. */
    public static String data = "/data/user/0", device = "/data/user_de/0", media = "/data/media/0/Android";
    /** The same shared folders the way a shell without root reaches them. */
    public static String shared = "/storage/emulated/0/Android";
    /** Leaves out what an app can make again, and this app's own working folders. */
    private static final String EACH = "for f in * .[!.]* ..?*; do case \"$f\" in cache|code_cache|lib|.v60new|.v60old) continue;; esac; [ -e \"$f\" ] || [ -h \"$f\" ] || continue; ";

    private AppPack() {}

    public static boolean goodName(String pkg) { return pkg.matches("[A-Za-z][A-Za-z0-9_]*(\\.[A-Za-z0-9_]+)+") && pkg.length() < 256; }

    private static String[][] areas(String pkg, boolean root) {
        String big = root ? media : shared;
        return new String[][] {{"data", data + "/" + pkg}, {"device", device + "/" + pkg}, {"ext", big + "/data/" + pkg}, {"media", big + "/media/" + pkg}, {"obb", big + "/obb/" + pkg}};
    }

    private static boolean big(String area) { return !area.equals("data") && !area.equals("device"); }

    /** Whether a saved file holds big files. */
    public static boolean hasBig(JSONObject info) throws JSONException {
        JSONArray p = info.getJSONArray("parts");
        for (int i = 0; i < p.length(); i++) { String a = p.getJSONObject(i).getString("area"); if (!a.equals("apk") && big(a)) return true; }
        return false;
    }

    // ---- saving ----

    /** app holds pkg, label, version, code, perms and whatever else the list should show. Returns the finished info. */
    public static JSONObject save(Shell sh, JSONObject app, List<String> apks, byte[] icon, boolean withBig, Safe.Key key, File out, long now, Job job) throws IOException, JSONException { return save(sh, app, apks, icon, true, withBig, key, out, now, job); }

    /** How many bytes lie in the app's shared folders. */
    public static long bigSize(Shell sh, String pkg) throws IOException {
        StringBuilder l = new StringBuilder();
        for (String[] a : areas(pkg, sh.isRoot())) if (big(a[0])) l.append(' ').append(a[1]);
        long n = 0;
        for (String s : sh.run("du -s -k" + l + " 2>/dev/null").text.split("\n")) { String k = s.trim().split("\\s+")[0]; if (k.matches("[0-9]{1,15}")) n += Long.parseLong(k) * 1024; }
        return n;
    }

    /** Without logins only the app and its shared files are saved: that is all a shell without root may read. */
    public static JSONObject save(Shell sh, JSONObject app, List<String> apks, byte[] icon, boolean logins, boolean withBig, Safe.Key key, File out, long now, Job job) throws IOException, JSONException {
        String pkg = app.getString("pkg");
        if (!goodName(pkg) || apks.isEmpty()) throw new Fail("E_APP_NAME", pkg);
        File dir = out.getParentFile();
        if (!dir.isDirectory() && !dir.mkdirs()) throw new Fail("E_FOLDER", dir.getPath());
        // A running app would change its databases while they are copied.
        sh.run("am force-stop " + pkg);
        String mark = mark(sh, app, apks, logins, withBig, key != null);
        if (!mark.isEmpty() && mark.equals(app.optString("last"))) return new JSONObject().put("same", true).put("mark", mark);
        File tmp = new File(out.getPath() + ".part");
        JSONArray parts = new JSONArray();
        long[] seen = {0, Math.max(1, app.optLong("guess"))};
        boolean ok = false;
        FileOutputStream file = new FileOutputStream(tmp);
        ZipOutputStream zip = new ZipOutputStream(new java.io.BufferedOutputStream(file, Io.BUF));
        try {
            zip.setLevel(0);
            if (icon != null) { zip.putNextEntry(new ZipEntry(ICON)); zip.write(icon); zip.closeEntry(); }
            int i = 0;
            for (String a : apks) {
                String size = sh.run("stat -c %s " + Shell.q(a)).text.trim();
                String name = i++ == 0 ? "base.apk" : new File(a).getName().replaceAll("[^A-Za-z0-9._-]", "_");
                JSONObject p = part(sh, "cat " + Shell.q(a) + " 2>/dev/null", "apk/" + name, null, false, key, zip, app, seen, job);
                if (!size.equals(Long.toString(p.getLong("size")))) throw new Fail("E_APP_READ", app.optString("label", pkg));
                parts.put(p.put("area", "apk"));
            }
            int left = 0;
            for (String[] a : areas(pkg, sh.isRoot())) {
                if (big(a[0]) ? !withBig : !logins) continue;
                if (!sh.run("[ -d " + a[1] + " ]").ok()) {
                    if (a[0].equals("data")) throw new Fail("E_APP_READ", app.optString("label", pkg));
                    continue;
                }
                String want = sh.run("cd " + a[1] + " && { set --; " + EACH + "set -- \"$@\" \"./$f\"; done; [ $# = 0 ] && echo none || find \"$@\" -type f | wc -l; }").text.trim();
                if (want.equals("none")) continue;
                int files;
                try { files = Integer.parseInt(want); } catch (NumberFormatException e) { throw new Fail("E_APP_READ", app.optString("label", pkg)); }
                Tar t = new Tar();
                JSONObject p = part(sh, "cd " + a[1] + " && { set --; " + EACH + "set -- \"$@\" \"./$f\"; done; exec tar -c -f - \"$@\" 2>/dev/null; }", a[0] + ".tar.gz", t, true, key, zip, app, seen, job);
                // Without root an app can keep single files to itself. They are counted and named, not passed over in silence.
                if (!t.whole() || t.files < files && sh.isRoot()) throw new Fail("E_APP_PARTIAL", app.optString("label", pkg));
                left += Math.max(0, files - t.files);
                parts.put(p.put("area", a[0]).put("files", t.files));
            }
            JSONObject info = new JSONObject(app.toString()).put("v", 1).put("time", now).put("locked", key != null).put("parts", parts);
            info.put("mark", mark);
            special(sh, pkg, info);
            if (!logins) info.put("light", true);
            if (left > 0) info.put("left", left);
            for (String x : new String[] {"guess", "before", "total", "last"}) info.remove(x);
            zip.putNextEntry(new ZipEntry(INFO));
            zip.write(info.toString(1).getBytes("UTF-8"));
            zip.closeEntry();
            zip.finish();
            zip.flush();
            file.getFD().sync();
            zip.close();
            job.emit("part_check", "name", app.optString("label", pkg), "dev", pkg);
            check(tmp, key, null, null, job);
            if (!tmp.renameTo(out)) throw new Fail("E_WRITE", out.getName());
            ok = true;
            return info;
        } finally {
            Io.close(file);
            if (!ok) tmp.delete();
        }
    }

    /** A fingerprint of everything that would go into the file: names, sizes and times. Empty when it cannot be made. */
    static String mark(Shell sh, JSONObject app, List<String> apks, boolean logins, boolean withBig, boolean locked) throws IOException {
        StringBuilder c = new StringBuilder("stat -c '%n %s'");
        for (String a : apks) c.append(' ').append(Shell.q(a));
        c.append(" || echo @BAD\n");
        for (String[] a : areas(app.optString("pkg"), sh.isRoot())) {
            if (big(a[0]) ? !withBig : !logins) continue;
            c.append("echo '@").append(a[0]).append("'; [ -d ").append(a[1]).append(" ] && ( cd ").append(a[1]).append(" && { set --; ").append(EACH).append("set -- \"$@\" \"./$f\"; done; [ $# = 0 ] || find \"$@\" ! -type d -exec stat -c '%n %s %Y' {} + || echo @BAD; } )\n");
        }
        String said = sh.run(c.toString()).text;
        if (said.contains("@BAD") || said.length() < 10) return "";
        String[] l = said.split("\n");
        java.util.Arrays.sort(l);
        MessageDigest m = Io.sha();
        m.update((app.optLong("code") + "|" + logins + withBig + locked + "\n").getBytes("UTF-8"));
        for (String x : l) m.update((x + "\n").getBytes("UTF-8"));
        return Io.hex(m.digest()).substring(0, 32);
    }

    /** Switches from Android's settings that are not ordinary permissions, such as drawing over other apps. */
    private static final java.util.Set<String> OPS = new java.util.HashSet<String>(java.util.Arrays.asList("SYSTEM_ALERT_WINDOW", "WRITE_SETTINGS", "GET_USAGE_STATS", "REQUEST_INSTALL_PACKAGES", "MANAGE_EXTERNAL_STORAGE", "SCHEDULE_EXACT_ALARM", "PICTURE_IN_PICTURE", "RUN_ANY_IN_BACKGROUND", "RUN_IN_BACKGROUND", "USE_FULL_SCREEN_INTENT", "MANAGE_MEDIA"));

    private static void special(Shell sh, String pkg, JSONObject info) throws IOException, JSONException {
        String said = sh.run("appops get " + pkg + " 2>/dev/null; echo @@; dumpsys deviceidle whitelist 2>/dev/null").text;
        int cut = said.indexOf("@@");
        JSONObject ops = ops(cut < 0 ? said : said.substring(0, cut));
        if (ops.length() > 0) info.put("ops", ops);
        if (cut >= 0 && said.substring(cut).contains("user," + pkg + ",")) info.put("awake", true);
    }

    static JSONObject ops(String said) throws JSONException {
        JSONObject o = new JSONObject();
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("(?m)^\\s*(?:Uid mode: )?([A-Z_]+): (allow|ignore|deny|foreground)\\b").matcher(said);
        // The mode set for the package itself comes after the one for its number, and counts.
        while (m.find()) if (OPS.contains(m.group(1))) o.put(m.group(1), m.group(2));
        return o;
    }

    private static JSONObject part(Shell sh, String cmd, String name, Tar t, boolean pack, Safe.Key key, ZipOutputStream zip, JSONObject app, long[] seen, Job job) throws IOException, JSONException {
        final ZipOutputStream z = zip;
        OutputStream keep = new java.io.FilterOutputStream(z) {
            @Override public void write(byte[] b, int o, int n) throws IOException { try { z.write(b, o, n); } catch (IOException e) { throw new Fail("E_WRITE"); } }
            @Override public void close() { /* the ZIP goes on after this part */ }
        };
        zip.putNextEntry(new ZipEntry(name));
        OutputStream o = key == null ? keep : Safe.lock(keep, key);
        if (pack) o = new GZIPOutputStream(o, 65536);
        MessageDigest m = Io.sha();
        long size = 0;
        Shell.Proc p = sh.start(cmd);
        try {
            InputStream in = p.out();
            byte[] b = new byte[Io.BUF];
            int n;
            while ((n = in.read(b)) > 0) {
                job.check();
                if (t != null) t.feed(b, 0, n);
                m.update(b, 0, n);
                o.write(b, 0, n);
                size += n;
                seen[0] += n;
                job.emit("bytes", "name", app.optString("label"), "dev", app.getString("pkg"), "done", Math.min(seen[0], seen[1]), "size", seen[1], "all", app.optLong("before") + Math.min(seen[0], seen[1]), "total", Math.max(1, app.optLong("total", seen[1])));
            }
        } finally { p.kill(); }
        o.close();
        zip.closeEntry();
        return new JSONObject().put("file", name).put("size", size).put("sha256", Io.hex(m.digest()));
    }

    // ---- reading ----

    public static JSONObject info(File f) throws IOException, JSONException {
        Src s = Src.of(f);
        try {
            byte[] b = new ZipPeek(s).entry(INFO, 4 << 20);
            if (b == null) throw new Fail("E_APP_DAMAGED", f.getName());
            JSONObject o = new JSONObject(new String(b, "UTF-8"));
            if (!goodName(o.getString("pkg"))) throw new Fail("E_APP_DAMAGED", f.getName());
            return o;
        } finally { s.close(); }
    }

    public static byte[] icon(File f) throws IOException {
        Src s = Src.of(f);
        try { return new ZipPeek(s).entry(ICON, 4 << 20); } finally { s.close(); }
    }

    private static InputStream open(ZipPeek z, JSONObject info, JSONObject p, Safe.Key key, String password) throws IOException, JSONException {
        InputStream in = z.open(p.getString("file"));
        if (info.optBoolean("locked")) in = Safe.open(in, key, password);
        return p.getString("area").equals("apk") ? in : new GZIPInputStream(in, 65536);
    }

    /** Reads every part once and compares it with what was saved. areas limits it to some parts; null means all. */
    public static JSONObject check(File f, Safe.Key key, String password, List<String> areas, Job job) throws IOException, JSONException {
        JSONObject info = info(f);
        Src s = Src.of(f);
        try {
            ZipPeek z = new ZipPeek(s);
            JSONArray parts = info.getJSONArray("parts");
            byte[] b = new byte[Io.BUF];
            for (int i = 0; i < parts.length(); i++) {
                JSONObject p = parts.getJSONObject(i);
                if (areas != null && !areas.contains(p.getString("area"))) continue;
                Tar t = p.getString("area").equals("apk") ? null : new Tar();
                MessageDigest m = Io.sha();
                try {
                    InputStream in = open(z, info, p, key, password);
                    int n;
                    while ((n = in.read(b)) > 0) { if (job != null) job.check(); m.update(b, 0, n); if (t != null) t.feed(b, 0, n); }
                } catch (Fail e) { throw e; } catch (IOException e) { throw new Fail("E_APP_DAMAGED", info.optString("label")); }
                if (!Io.hex(m.digest()).equals(p.getString("sha256")) || t != null && (!t.whole() || t.files != p.getInt("files"))) throw new Fail("E_APP_DAMAGED", info.optString("label"));
            }
            return info;
        } finally { s.close(); }
    }

    // ---- restoring ----

    /** One APK part of a backup, readable as often as needed. */
    public interface Piece { String name(); long size(); InputStream open() throws IOException; }

    /**
     * What a restore needs from the app around it. Installing without a question is refused when Play Protect does not
     * like the app. Then Android's own install screen takes over, where the person sees the warning and decides.
     */
    public abstract static class Installer {
        /** Straight to Android's install screen, without trying quietly first. */
        public boolean screen;
        /** The person chose to install this one without Play Protect's look at it. */
        public boolean unchecked;
        /** Shows Android's install screen and waits. Throws E_APP_BLOCKED, E_APP_DECLINED or E_APP_INSTALL when it did not install. */
        public abstract void ask(String pkg, String label, List<Piece> parts, Job job) throws IOException;
        /** Called around an unchecked install. */
        public void before(Shell sh) throws IOException {}
        public void after(Shell sh) throws IOException {}
    }

    /**
     * Brings an app back. installed is the version code on the phone now, or -1. The new data is unpacked next to the
     * old and only swapped in once it is complete, so a failure on the way leaves the app as it was.
     */
    public static JSONObject restore(Shell sh, File f, Safe.Key key, String password, boolean withApp, boolean withData, boolean withBig, long installed, int sdk, Job job) throws IOException, JSONException { return restore(sh, f, key, password, withApp, withData, withBig, installed, sdk, null, job); }

    public static JSONObject restore(Shell sh, File f, Safe.Key key, String password, boolean withApp, boolean withData, boolean withBig, long installed, int sdk, Installer by, Job job) throws IOException, JSONException {
        JSONObject info = info(f);
        String pkg = info.getString("pkg"), label = info.optString("label", pkg);
        List<String> want = new ArrayList<String>();
        boolean install = withApp && installed < info.optLong("code");
        if (install) want.add("apk");
        if (withData) { want.add("data"); want.add("device"); }
        if (withBig) { want.add("ext"); want.add("media"); want.add("obb"); }
        if (!install && !withData && !withBig) throw new Fail("E_NOTHING_CHOSEN");
        if (!install && installed < 0) throw new Fail("E_APP_NOT_INSTALLED", label);
        if (withData && (!sh.isRoot() || info.optBoolean("light"))) throw new Fail(sh.isRoot() ? "E_APP_LIGHT" : "E_APP_NEED_ROOT", label);
        job.emit("phase", "phase", "app_check", "name", label);
        check(f, key, password, want, job);
        Src s = Src.of(f);
        try {
            ZipPeek z = new ZipPeek(s);
            JSONArray parts = info.getJSONArray("parts");
            if (install) { job.emit("phase", "phase", "app_install", "name", label); install(sh, z, info, parts, key, password, sdk, by, job); }
            if (withData || withBig) {
                boolean root = sh.isRoot();
                String uid = root ? sh.run("stat -c %u " + data + "/" + pkg).text.trim() : "";
                // Where the app's own folder is hidden, Android's list still knows its number.
                if (root && !withData && !uid.matches("[0-9]+")) for (String l : sh.run("pm list packages -U --user 0 " + pkg).text.split("\n")) if (l.startsWith("package:" + pkg + " uid:")) uid = l.substring(l.lastIndexOf(':') + 1).trim();
                if (root ? !uid.matches("[0-9]+") || uid.equals("0") : !sh.run("pm path " + pkg).text.contains("package:")) throw new Fail("E_APP_NOT_INSTALLED", label);
                sh.run("am force-stop " + pkg);
                for (String[] a : areas(pkg, root)) {
                    if (!want.contains(a[0])) continue;
                    for (int i = 0; i < parts.length(); i++) {
                        JSONObject p = parts.getJSONObject(i);
                        if (!p.getString("area").equals(a[0])) continue;
                        // Android itself makes this folder when the app first runs, with the rights the app needs in it.
                        if (!root && !a[0].equals("media") && !sh.run("[ -d " + a[1] + " ]").ok()) { info.put("later", true); continue; }
                        job.emit("phase", "phase", "app_data", "name", label);
                        putBack(sh, open(z, info, p, key, password), a[0], a[1], uid, p.getInt("files"), label, job);
                    }
                }
                StringBuilder g = new StringBuilder();
                JSONArray perms = info.optJSONArray("perms");
                for (int i = 0; perms != null && i < perms.length(); i++) if (perms.getString(i).matches("[A-Za-z0-9_.]+")) g.append("pm grant ").append(pkg).append(' ').append(perms.getString(i)).append(" 2>/dev/null; ");
                JSONObject ops = info.optJSONObject("ops");
                if (ops != null) for (java.util.Iterator<String> o = ops.keys(); o.hasNext(); ) { String k = o.next(); if (OPS.contains(k) && ops.getString(k).matches("allow|ignore|deny|foreground")) g.append("appops set ").append(k.equals("MANAGE_EXTERNAL_STORAGE") ? "--uid " : "").append(pkg).append(' ').append(k).append(' ').append(ops.getString(k)).append(" 2>/dev/null; "); }
                if (info.optBoolean("awake")) g.append("dumpsys deviceidle whitelist +").append(pkg).append(" >/dev/null 2>&1; ");
                sh.run(g + "am force-stop " + pkg + "; true");
            }
            return info;
        } finally { s.close(); }
    }

    private static void install(Shell sh, final ZipPeek z, final JSONObject info, JSONArray parts, final Safe.Key key, final String password, int sdk, Installer by, Job job) throws IOException, JSONException {
        String label = info.optString("label"), pkg = info.getString("pkg");
        List<Piece> l = new ArrayList<Piece>();
        for (int i = 0; i < parts.length(); i++) {
            final JSONObject p = parts.getJSONObject(i);
            if (!p.getString("area").equals("apk")) continue;
            final String name = p.getString("file").substring(4).replaceAll("[^A-Za-z0-9._-]", "_");
            final long size = p.getLong("size");
            l.add(new Piece() {
                @Override public String name() { return name; }
                @Override public long size() { return size; }
                @Override public InputStream open() throws IOException { try { return AppPack.open(z, info, p, key, password); } catch (JSONException e) { throw new Fail("E_APP_DAMAGED", info.optString("label")); } }
            });
        }
        if (by != null && by.screen) ask(by, pkg, label, l, job);
        else {
            if (by != null && by.unchecked) by.before(sh);
            try { quietly(sh, info, l, label, sdk, job); }
            catch (Fail e) {
                if (!e.code.equals("E_APP_BLOCKED") || by == null || by.unchecked) throw e;
                ask(by, pkg, label, l, job);
            } finally { if (by != null && by.unchecked) by.after(sh); }
        }
        // Android says "Success" a moment before the app is really there on a busy phone.
        for (int i = 0; i < 20 && !sh.run("pm path " + pkg).text.contains("package:"); i++) { job.check(); try { Thread.sleep(250); } catch (InterruptedException e) { throw new Fail("E_CANCELLED"); } }
    }

    private static void ask(Installer by, String pkg, String label, List<Piece> l, Job job) throws IOException {
        job.emit("phase", "phase", "app_ask", "name", label);
        by.ask(pkg, label, l, job);
    }

    /** Installs through the package manager's shell command, which asks nobody. */
    private static void quietly(Shell sh, JSONObject info, List<Piece> l, String label, int sdk, Job job) throws IOException {
        long total = 0;
        for (Piece p : l) total += p.size();
        String from = info.optString("installer"), plain = "pm install-create -r -t --user 0 -S " + total, low = sdk >= 34 ? " --bypass-low-target-sdk-block" : "";
        // Every ROM knows the last form; the first ones also say where the app came from and let old apps in.
        List<String> forms = new ArrayList<String>();
        if (goodName(from)) forms.add(plain + " -i " + from + low);
        forms.add(plain + low);
        if (!low.isEmpty()) forms.add(plain);
        String id = null, made = "";
        for (String f : forms) {
            made = sh.run(f).text;
            int a = made.lastIndexOf('['), b = made.lastIndexOf(']');
            if (made.contains("Success") && a >= 0 && b > a && made.substring(a + 1, b).matches("[0-9]+")) { id = made.substring(a + 1, b); break; }
        }
        if (id == null) throw why(made, label, total);
        boolean ok = false;
        try {
            byte[] buf = new byte[Io.BUF];
            for (Piece p : l) {
                Shell.Proc w = sh.start("pm install-write -S " + p.size() + " " + id + " " + p.name() + " - 2>&1");
                InputStream in = null;
                try {
                    OutputStream o = w.in();
                    in = p.open();
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        job.check();
                        // When Android stops listening, its answer below says why.
                        try { o.write(buf, 0, n); } catch (Fail e) { throw e; } catch (IOException shut) { break; }
                    }
                    try { o.close(); } catch (Fail e) { throw e; } catch (IOException shut) { /* as above */ }
                    String r = new String(Io.readAll(w.out()), "UTF-8");
                    if (!r.contains("Success")) throw why(r, label, total);
                } finally { Io.close(in); w.kill(); }
            }
            String r = sh.run("pm install-commit " + id).text;
            if (!r.contains("Success")) throw why(r, label, total);
            ok = true;
        } finally { if (!ok) sh.run("pm install-abandon " + id + "; true"); }
    }

    /** Turns Android's words about a failed install into one of our own errors. */
    public static Fail why(String said, String label, long total) {
        String r = said == null ? "" : said.trim();
        if (r.contains("VERIFICATION_") || r.contains("USER_RESTRICTED")) return new Fail("E_APP_BLOCKED", label);
        if (r.contains("UPDATE_INCOMPATIBLE") || r.contains("SIGNATURE")) return new Fail("E_APP_OTHER_KEY", label);
        if (r.contains("INSUFFICIENT_STORAGE") || r.contains("not enough space")) return new Fail("E_SPACE", Long.toString(total));
        if (r.contains("OLDER_SDK") || r.contains("DEPRECATED_SDK") || r.contains("NO_MATCHING_ABIS")) return new Fail("E_APP_NOT_FIT", label);
        if (r.contains("MISSING_SPLIT")) return new Fail("E_APP_SPLIT", label);
        if (r.contains("INSTALL_FAILED_ABORTED")) return new Fail("E_APP_DECLINED", label);
        return new Fail("E_APP_INSTALL", r);
    }

    private static void putBack(Shell sh, InputStream in, String area, String dir, String uid, int files, String label, Job job) throws IOException {
        // Shared folders belong to a special group from Android 11 on; private ones to the app alone.
        boolean root = sh.isRoot();
        String group = area.equals("ext") ? "1078" : area.equals("obb") ? "1079" : area.equals("media") ? "1023" : uid;
        if (!root) sh.run("mkdir -p " + dir);
        else if (big(area) && !sh.run("[ -d " + dir + " ] || { mkdir -p " + dir + " && chown " + uid + ":" + group + " " + dir + " && chmod 2770 " + dir + "; }").ok()) throw new Fail("E_APP_WRITE", label);
        if (!sh.run("cd " + dir + " && rm -rf .v60new && mkdir .v60new" + (root ? " && chmod 700 .v60new" : "")).ok()) throw new Fail("E_APP_WRITE", label);
        boolean ok = false;
        try {
            Shell.Proc w = sh.start("cd " + dir + "/.v60new && tar -x " + (root ? "-p " : "") + "-f - >/dev/null 2>&1; echo \"@@RC=$?\"");
            try {
                OutputStream o = w.in();
                byte[] b = new byte[Io.BUF];
                int n;
                while ((n = in.read(b)) > 0) { job.check(); o.write(b, 0, n); }
                o.close();
                Io.readAll(w.out());
            } catch (Fail e) { throw e; } catch (IOException e) { throw new Fail("E_APP_WRITE", label); } finally { w.kill(); }
            String got = sh.run("cd " + dir + "/.v60new && find . -type f | wc -l").text.trim();
            if (!got.equals(Integer.toString(files))) throw new Fail("E_APP_WRITE", label);
            // The files must belong to the app and carry its security label, or Android will not let it read them.
            String own = "g=" + (big(area) ? "$(stat -c %g .)" : group) + "; chown -R -h " + uid + ":$g .v60new && c=$(ls -dZ . 2>/dev/null) && c=${c%% *} && case \"$c\" in u:*) chcon -h -R \"$c\" .v60new;; *) restorecon -R -F -D \"$PWD/.v60new\";; esac";
            // Without root the folder's own rules let the app in, as long as its group may read and write.
            if (!root) own = "{ chown -R \":$(stat -c %g .)\" .v60new; chmod -R ug+rwX .v60new; find .v60new -type d -exec chmod g+s {} +; } 2>/dev/null; true";
            if (!sh.run("cd " + dir + " && " + own).ok()) throw new Fail("E_APP_WRITE", label);
            job.check();
            job.lock(true);
            try {
                String r = sh.run("cd " + dir + " || exit 3\n" + SWAP).text;
                if (!r.endsWith("@SWAPPED")) throw new Fail(r.endsWith("@UNDONE") ? "E_APP_UNDONE" : "E_APP_WRITE", label);
                ok = true;
            } finally { job.lock(false); }
        } finally { if (!ok) sh.run("cd " + dir + " && rm -rf .v60new; true"); }
    }

    private static final String LOOP = "for f in * .[!.]* ..?*; do case \"$f\" in .v60new|.v60old|lib|cache|code_cache) continue;; esac; [ -e \"$f\" ] || [ -h \"$f\" ] || continue; ";
    /** Old out, new in. When a step fails, everything goes back to where it was. */
    private static final String SWAP =
        "rm -rf .v60old; mkdir .v60old || { echo @UNDONE; exit 1; }\n"
        + "bad=0\n"
        + LOOP + "mv \"./$f\" .v60old/ || { bad=1; break; }; done\n"
        + "if [ $bad = 0 ]; then cd .v60new; for f in * .[!.]* ..?*; do [ -e \"$f\" ] || [ -h \"$f\" ] || continue; mv \"./$f\" ../ || { bad=2; break; }; done; cd ..; fi\n"
        + "if [ $bad = 2 ]; then " + LOOP + "mv \"./$f\" .v60new/ || rm -rf \"./$f\"; done; fi\n"
        + "if [ $bad != 0 ]; then cd .v60old; for f in * .[!.]* ..?*; do [ -e \"$f\" ] || [ -h \"$f\" ] || continue; mv \"./$f\" ../ || bad=3; done; cd ..; [ $bad = 3 ] && { echo @STUCK; exit 1; }; rm -rf .v60old; echo @UNDONE; exit 1; fi\n"
        + "rm -rf cache/* cache/.[!.]* code_cache/* code_cache/.[!.]* .v60old .v60new 2>/dev/null\n"
        + "echo @SWAPPED";

    // ---- checking any ZIP from end to end ----

    /** Reads a whole file: gives its SHA-256 and, for a ZIP, the names of entries that are damaged. */
    public static JSONObject inspect(Src s, Job job) throws IOException, JSONException {
        MessageDigest m = Io.sha();
        byte[] b = new byte[1 << 20];
        long done = 0;
        InputStream in = s.open();
        int n;
        boolean zip = FileKind.of(s).kind.matches("rom|kernel_zip|module|zip");
        long total = zip ? s.size * 2 : s.size;
        while ((n = in.read(b)) > 0) { job.check(); m.update(b, 0, n); done += n; job.emit("bytes", "name", s.name, "dev", "", "done", done, "size", total, "all", done, "total", total); }
        JSONArray bad = new JSONArray();
        if (zip) {
            ZipPeek z = new ZipPeek(s);
            long whole = 1;
            for (String e : z.names()) whole += z.size(e);
            long read = 0;
            for (String e : z.names()) {
                CRC32 c = new CRC32();
                try { InputStream i = z.open(e); while ((n = i.read(b)) > 0) { job.check(); c.update(b, 0, n); read += n; long at = s.size + (long) ((double) read / whole * s.size); job.emit("bytes", "name", s.name, "dev", "", "done", at, "size", total, "all", at, "total", total); } }
                catch (Fail x) { if (x.code.equals("E_CANCELLED")) throw x; bad.put(e); continue; } catch (IOException x) { bad.put(e); continue; }
                if (c.getValue() != z.crc(e)) bad.put(e);
            }
        }
        return new JSONObject().put("sha256", Io.hex(m.digest())).put("bad", bad).put("zip", zip);
    }
}
