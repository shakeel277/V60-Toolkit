package dev.lgv60.toolkit.core;

import java.io.*;
import java.nio.file.*;
import java.util.*;
import org.json.*;

/** Every way out of Android's hidden view of /data, and what can be saved over Shizuku when there is no root at all. */
public class AccessTests {
    static void ok(boolean c, String w) { Tests.ok(c, w); }

    /** Runs each command through some other program first, the way su or Shizuku would. */
    static class Through extends Shell {
        final LocalShell sh; final String before; final boolean root; final String name; String shut = "@none";
        Through(LocalShell sh, String before, boolean root, String name) { this.sh = sh; this.before = before; this.root = root; this.name = name; }
        @Override public Proc start(String cmd) throws IOException { if (cmd.contains(shut)) cmd = "exit 1"; return sh.start(before.replace("@CMD", q(cmd))); }
        @Override public void put(InputStream s, long n, String p, Progress x) throws IOException { sh.put(s, n, p, x); }
        @Override public boolean isRoot() { return root; }
        @Override public String tmpDir() { return sh.tmpDir(); }
        @Override public String toString() { return name; }
    }

    static List<Shell> one(Shell... s) { return Arrays.asList(s); }

    static void run(File r, final LocalShell sh) throws Exception {
        final String d0 = AppPack.data, v0 = AppPack.device, m0 = AppPack.media, s0 = AppPack.shared, mi0 = GlobalShell.mirror; final long f0 = GlobalShell.first;
        final File root = new File(r, "access"), bin = new File(LocalShell.path);
        for (File f = root; f != null && f.getPath().length() > 4; f = f.getParentFile()) { f.mkdirs(); f.setExecutable(true, false); f.setReadable(true, false); }
        AppPack.data = root + "/user/0"; AppPack.device = root + "/user_de/0"; AppPack.media = root + "/media"; AppPack.shared = root + "/shared";
        for (int i = 0; i < 30; i++) for (String a : new String[] {AppPack.data, AppPack.device, root + "/mirror/data_ce/null/0", root + "/mirror/data_de/null/0"}) { File f = new File(a, "com.app" + i); f.mkdirs(); Files.write(new File(f, "login").toPath(), ("token " + i).getBytes()); }
        ok(root.isDirectory(), "thirty apps are on this phone");
        Process system = new ProcessBuilder("sleep", "120").start();
        GlobalShell.first = system.pid(); GlobalShell.mirror = root + "/mirror";
        // An app's own view: an empty folder lies over all apps, with only itself in it.
        String away = "/usr/bin/unshare -m /usr/bin/mksh -c '/usr/bin/mount -t tmpfs none " + AppPack.data + "; mkdir " + AppPack.data + "/dev.lgv60.toolkit; /usr/bin/mount -t tmpfs none " + AppPack.device + "; exec /usr/bin/mksh -c \"$0\"' @CMD";
        Through hidden = new Through(sh, away, true, "su");
        if (!hidden.run("true").ok()) System.out.println("  --  this computer does not allow separate views; skipped");
        else {
            System.out.println("Root that Android shows no apps");
            ok(hidden.run("ls " + AppPack.data + " | wc -l").text.trim().equals("1"), "at first only this app itself is to be seen");
            StringBuilder log = new StringBuilder();
            String read = "cat " + AppPack.data + "/com.app7/login; cat '" + AppPack.device + "/com.app8/login'";
            Shell g = GlobalShell.find(one(hidden), log);
            ok(g != null && g.toString().contains("nsenter") && g.run(read).text.equals("token 7token 8"), "one: into the view of the first process");
            hidden.shut = "ns/mnt";
            g = GlobalShell.find(one(hidden), log);
            ok(g != null && g.toString().startsWith("/proc/") && g.run(read).text.equals("token 7token 8"), "two: through the first process's own root folder");
            ok(g.run("cd " + AppPack.data + "/com.app3 && tar -c -f - . | tar -t -f -").text.contains("login"), "and an app can be packed that way");
            GlobalShell.proc = root + "/nothing";
            g = GlobalShell.find(one(hidden), log);
            ok(g != null && g.toString().contains("mirror") && g.run(read).text.equals("token 7token 8"), "three: through the place Android itself takes the folders from");
            ok(g.run("echo " + AppPack.data + "1 " + AppPack.data + "/x x" + AppPack.data).text.equals(AppPack.data + "1 " + root + "/mirror/data_ce/null/0/x x" + AppPack.data), "only the folder itself gets another name, nothing that merely looks like it");
            GlobalShell.mirror = root + "/nothing";
            Through master = new Through(sh, "/usr/bin/mksh -c @CMD", true, "su -M");
            log.setLength(0);
            ok(GlobalShell.find(one(hidden, master), log) == master, "four: su itself, asked for the view of the whole system");
            ok(log.toString().contains("su | as it is | 1\n") && log.toString().contains("su -M | as it is | 30\n"), "and every step is written down");
            Through dead = new Through(sh, "true @CMD", true, "su");
            ok(GlobalShell.find(one(dead, hidden), log) == null, "when all are closed, that is said");
            ok(GlobalShell.find(one(dead, master), null) == master, "a root that does not answer is passed over");
            GlobalShell.proc = "/proc";
        }
        system.destroy();

        System.out.println("Shizuku over ADB: the app and its big files, without root");
        final String P = "com.big.game"; final int U = 10321;
        new File(AppPack.data, P).mkdirs(); Tests.sh("chmod", "700", AppPack.data + "/" + P);
        File ext = new File(AppPack.shared, "data/" + P), obb = new File(AppPack.shared, "obb/" + P), med = new File(AppPack.shared, "media/" + P);
        byte[] level = Tests.rnd(700000, 1), main = Tests.rnd(900000, 2), pic = Tests.rnd(50000, 3), apk = Tests.rnd(300000, 4);
        for (File f : new File[] {ext, obb, med}) new File(f, "files/deep").mkdirs();
        Files.write(new File(ext, "files/deep/level 1.dat").toPath(), level); Files.write(new File(ext, "files/secret").toPath(), pic); Files.write(new File(obb, "main.obb").toPath(), main); Files.write(new File(med, "pic.jpg").toPath(), pic); Files.write(new File(root, "base.apk").toPath(), apk);
        // The way Android 11 and later keep these folders: the app owns them, and a group that ADB belongs to may write.
        Tests.sh("chown", "-R", U + ":1078", ext.getPath()); Tests.sh("chown", "-R", U + ":1079", obb.getPath()); Tests.sh("chown", "-R", U + ":1023", med.getPath());
        for (File f : new File[] {ext, obb, med}) { Tests.sh("sh", "-c", "find " + f + " -type d -exec chmod 2770 {} +; find " + f + " -type f -exec chmod 660 {} +"); }
        Tests.sh("chmod", "600", ext + "/files/secret"); Tests.sh("chmod", "755", AppPack.shared, AppPack.shared + "/data", AppPack.shared + "/obb", AppPack.shared + "/media"); Tests.sh("chmod", "644", root + "/base.apk");
        final File st = new File(root, "pm"); st.mkdirs(); Tests.sh("chmod", "777", st.getPath());
        Map<String, byte[]> old = new HashMap<String, byte[]>();
        for (String[] s : new String[][] {{"pm", "#!/bin/sh\nST=" + st + "\nPATH=/usr/bin:/bin\ncase $1 in\ninstall-create) rm -f $ST/apk; echo \"Success: created install session [9]\";;\ninstall-write) cat > $ST/apk; echo Success;;\ninstall-commit) echo Success; touch $ST/there;;\npath) [ -f $ST/there ] && echo package:/data/app/base.apk;;\ngrant) echo \"$3\" >> $ST/grants;;\nesac\n"}, {"am", "#!/bin/sh\necho \"$@\" >> " + st + "/am\n"}}) { File f = new File(bin, s[0]); if (f.exists()) old.put(s[0], Files.readAllBytes(f.toPath())); Files.write(f.toPath(), s[1].getBytes()); Tests.sh("chmod", "755", f.getPath()); }
        final Through adb = new Through(sh, "/usr/bin/setpriv --reuid 2000 --regid 2000 --groups 1078,1079,1023 /usr/bin/mksh -c @CMD", false, "Shizuku 2000");
        ok(adb.run("ls " + AppPack.data + "/" + P + " 2>/dev/null").text.isEmpty(), "this shell cannot look into the app's private folder");
        ok(GlobalShell.find(one(adb), null) == null && GlobalShell.of(adb) == adb, "and nobody takes it for root");
        final JSONObject app = new JSONObject().put("pkg", P).put("label", "Big game").put("code", 7).put("perms", new JSONArray(Arrays.asList("android.permission.CAMERA")));
        final List<String> apks = Arrays.asList(root + "/base.apk");
        final File out = new File(root, "out/Game.v60app"); out.getParentFile().mkdirs();
        JSONObject i = AppPack.save(adb, app, apks, null, false, true, null, out, 5L, new Tests.J());
        ok(i.getBoolean("light") && i.getJSONArray("parts").length() == 4, "APK, data, OBB and media folder are saved, and marked as a backup without logins");
        long big = AppPack.bigSize(adb, P); ok(big > 1650000 && big < 1800000 && AppPack.bigSize(adb, "com.not.there") == 0, "the size of the big files is known before");
        ok(i.getInt("left") == 1, "a file the game keeps to itself is counted, not hidden");
        final File small = new File(root, "out/Small.v60app");
        ok(AppPack.save(adb, app, apks, null, false, false, null, small, 5L, new Tests.J()).getJSONArray("parts").length() == 1, "without big files only the app");
        Tests.fails("E_APP_READ", "logins are not promised", new Tests.Run() { public void go() throws Exception { AppPack.save(adb, app, apks, null, true, false, null, new File(root, "out/no.v60app"), 5L, new Tests.J()); } });
        Tests.fails("E_APP_NEED_ROOT", "and not put back either", new Tests.Run() { public void go() throws Exception { AppPack.restore(adb, out, null, null, true, true, true, -1, 34, new Tests.J()); } });
        Tests.fails("E_APP_LIGHT", "root cannot find logins in a file that has none", new Tests.Run() { public void go() throws Exception { AppPack.restore(sh, out, null, null, true, true, true, -1, 34, new Tests.J()); } });
        Tests.sh("sh", "-c", "rm -rf " + ext + "/files " + obb + "/files " + obb + "/main.obb " + med + "/pic.jpg"); Tests.sh("sh", "-c", "echo old > " + ext + "/old.txt; chown " + U + ":1078 " + ext + "/old.txt");
        JSONObject b = AppPack.restore(adb, out, null, null, true, false, true, -1, 34, new Tests.J());
        ok(!b.optBoolean("later") && Arrays.equals(Files.readAllBytes(new File(st, "apk").toPath()), apk), "the app is installed over Shizuku");
        ok(Arrays.equals(Files.readAllBytes(new File(ext, "files/deep/level 1.dat").toPath()), level) && Arrays.equals(Files.readAllBytes(new File(obb, "main.obb").toPath()), main) && Arrays.equals(Files.readAllBytes(new File(med, "pic.jpg").toPath()), pic), "and its big files are back, byte for byte");
        String rights = Tests.sh("stat", "-c", "%g %A", ext + "/files/deep/level 1.dat").trim();
        ok(rights.startsWith("1078 -rw-rw"), "in the shared group, which may read and write: " + rights);
        ok(!new File(ext, ".v60new").exists() && !new File(ext, ".v60old").exists() && new String(Files.readAllBytes(new File(st, "grants").toPath())).contains("CAMERA"), "nothing of ours stays behind, and permissions are given");
        Tests.sh("rm", "-rf", ext.getPath(), obb.getPath());
        b = AppPack.restore(adb, out, null, null, false, false, true, 7, 34, new Tests.J());
        ok(b.optBoolean("later") && !ext.exists(), "a folder Android has not made yet is left to Android, and that is said");

        System.out.println("Messages and calls without root");
        String[] cols = {"address", "date", "type", "subject", "body"};
        String said = "Row: 0 address=+923001234567, date=1700000000001, type=1, subject=NULL, body=Salam, date=kal, type=pucca\nRow: 7 address=fake\r\nakhri line\n\nRow: 1 address=0300, date=1700000000002, type=2, subject=NULL, body=0042\nRow: 2 address=NULL, date=5, type=1, subject=a, b=c, body=\u0633\u0644\u0627\u0645 \ud83d\ude00\n";
        List<JSONObject> l = ContentRows.read(new BufferedReader(new StringReader(said)), cols);
        ok(l.size() == 3 && l.get(0).getString("body").equals("Salam, date=kal, type=pucca\nRow: 7 address=fake\r\nakhri line\n"), "a message over several lines stays one, even when it looks like the list itself");
        ok(l.get(0).getLong("date") == 1700000000001L && l.get(1).get("address").equals("0300") && l.get(1).get("body").equals("0042") && !l.get(1).has("subject"), "numbers, names and codes keep their form, and nothing stays nothing");
        ok(l.get(2).getString("subject").equals("a, b=c") && l.get(2).getString("body").equals("\u0633\u0644\u0627\u0645 \ud83d\ude00") && !l.get(2).has("address"), "Urdu and smileys arrive whole");
        ok(ContentRows.read(new BufferedReader(new StringReader("No result found.\n")), cols).isEmpty() && ContentRows.read(new BufferedReader(new StringReader("")), cols) == null && ContentRows.read(new BufferedReader(new StringReader("Error while accessing provider:sms\n")), cols) == null, "an empty list is not mistaken for a refusal");
        String nets = "Network Id      SSID                         Security type\n0            Ghar ka WiFi                     wpa2-psk\n1            \"Dukan\"                          open^\n";
        ok(WifiList.listed(nets, "Ghar ka WiFi") && WifiList.listed(nets, "Dukan") && !WifiList.listed(nets, "Ghar") && !WifiList.listed(nets, "SSID") && !WifiList.listed("No networks", "x"), "networks the phone has are known by their whole name");

        for (String s : new String[] {"pm", "am"}) if (old.containsKey(s)) Files.write(new File(bin, s).toPath(), old.get(s)); else new File(bin, s).delete();
        AppPack.data = d0; AppPack.device = v0; AppPack.media = m0; AppPack.shared = s0; GlobalShell.first = f0; GlobalShell.mirror = mi0;
    }
}
