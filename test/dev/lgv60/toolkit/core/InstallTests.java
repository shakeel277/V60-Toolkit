package dev.lgv60.toolkit.core;

import java.io.*;
import java.nio.file.*;
import java.util.*;
import org.json.*;

/** Putting an app back when Play Protect says no, and leaving out apps that did not change. */
public class InstallTests {
    static void ok(boolean c, String w) { Tests.ok(c, w); }

    static class By extends AppPack.Installer {
        final List<String> said = new ArrayList<String>(); final File there; String answer = ""; final byte[] apk, split;
        By(File there, byte[] apk, byte[] split) { this.there = there; this.apk = apk; this.split = split; }
        @Override public void ask(String pkg, String label, List<AppPack.Piece> parts, Job job) throws IOException {
            boolean whole = parts.size() == 2 && Arrays.equals(Io.readAll(parts.get(0).open()), apk) && Arrays.equals(Io.readAll(parts.get(1).open()), split) && parts.get(0).size() == apk.length;
            said.add("ask " + pkg + " " + label + " " + whole);
            if (!answer.isEmpty()) throw new Fail(answer, label);
            try { Tests.sh("sh", "-c", there.getPath()); } catch (Exception e) { throw new IOException(e); }
        }
        @Override public void before(Shell sh) { said.add("before"); }
        @Override public void after(Shell sh) { said.add("after"); }
    }

    static void run(File r, final LocalShell sh) throws Exception {
        final String d0 = AppPack.data, v0 = AppPack.device, m0 = AppPack.media;
        final File root = new File(r, "install"), bin = new File(LocalShell.path), st = new File(root, "pm"); st.mkdirs();
        AppPack.data = root + "/data"; AppPack.device = root + "/de"; AppPack.media = root + "/sd";
        final String P = "com.hitv.app"; final int U = 10222;
        // What Android does when an app arrives: it makes its folders, with a number of its own.
        final File arrive = new File(root, "arrive"); Files.write(arrive.toPath(), ("#!/bin/sh\nfor a in data de; do mkdir -p " + root + "/$a/" + P + "/cache; chown -R 10777:10777 " + root + "/$a/" + P + "; chmod 700 " + root + "/$a/" + P + "; done; touch " + st + "/there\n").getBytes()); Tests.sh("chmod", "755", arrive.getPath());
        String pm = "#!/bin/sh\nST=" + st + "\nPATH=/usr/bin:/bin\necho \"$@\" >> $ST/calls\ncase $1 in\ninstall-create) if [ -f $ST/picky ]; then case \"$*\" in *-i*|*bypass*) echo 'Error: Unknown option --bypass-low-target-sdk-block'; exit 1;; esac; fi; echo 'Success: created install session [31]';;\n"
            + "install-write) if [ -f $ST/deaf ]; then echo 'Failure [INSTALL_FAILED_INSUFFICIENT_STORAGE]'; exit 1; fi; cat > /dev/null; echo Success;;\n"
            + "install-commit) if [ -f $ST/says ]; then cat $ST/says; exit 1; fi; " + arrive + "; echo Success;;\npath) [ -f $ST/there ] && echo package:/data/app/x/base.apk;;\nesac\n";
        Map<String, byte[]> old = new HashMap<String, byte[]>();
        for (String[] s : new String[][] {{"pm", pm}, {"am", "#!/bin/sh\n:\n"}, {"appops", "#!/bin/sh\nif [ $1 = get ]; then cat " + st + "/ops; else echo \"$@\" >> " + st + "/set; fi\n"}, {"dumpsys", "#!/bin/sh\n[ $# = 2 ] && echo 'system,com.android.x,1000\nuser," + P + "," + U + "' || echo \"$@\" >> " + st + "/set\n"}, {"restorecon", "#!/bin/sh\n:\n"}}) {
            File f = new File(bin, s[0]); if (f.exists()) old.put(s[0], Files.readAllBytes(f.toPath())); Files.write(f.toPath(), s[1].getBytes()); Tests.sh("chmod", "755", f.getPath());
        }
        Files.write(new File(st, "ops").toPath(), "Uid mode: CAMERA: foreground\nMANAGE_EXTERNAL_STORAGE: allow; time=+3h\n  SYSTEM_ALERT_WINDOW: allow; time=+1d2h ago\nPOST_NOTIFICATION: ignore\nREAD_CLIPBOARD: allow\nWRITE_SETTINGS: default\n".getBytes());
        final byte[] apk = Tests.rnd(1500000, 21), split = Tests.rnd(90000, 22);
        final File data = new File(root, "data/" + P), login = new File(data, "shared_prefs/login.xml"); login.getParentFile().mkdirs(); Files.write(login.toPath(), "signed in".getBytes()); new File(root, "de/" + P).mkdirs();
        Tests.sh("chown", "-R", U + ":" + U, data.getPath()); new File(root, "app").mkdirs(); Files.write(new File(root, "app/base.apk").toPath(), apk); Files.write(new File(root, "app/split_a.apk").toPath(), split);
        final List<String> apks = Arrays.asList(root + "/app/base.apk", root + "/app/split_a.apk");
        final JSONObject app = new JSONObject().put("pkg", P).put("label", "HiTV").put("code", 9).put("installer", "com.android.browser").put("perms", new JSONArray());
        final File one = new File(root, "out/HiTV.v60app");
        JSONObject i = AppPack.save(sh, app, apks, null, true, false, null, one, 1L, new Tests.J());

        System.out.println("An app Play Protect does not let in quietly");
        final String no = "Failure [INSTALL_FAILED_VERIFICATION_FAILURE: Install not allowed for file:///data/app/vmdl643832141.tmp]\n";
        final Runnable away = new Runnable() { public void run() { try { Tests.sh("rm", "-rf", data.getPath(), root + "/de/" + P, st + "/there", st + "/calls", st + "/set", st + "/says", st + "/picky", st + "/deaf"); } catch (Exception e) { throw new RuntimeException(e); } } };
        away.run(); Files.write(new File(st, "says").toPath(), no.getBytes());
        Tests.fails("E_APP_BLOCKED", "the refusal has a name of its own", new Tests.Run() { public void go() throws Exception { AppPack.restore(sh, one, null, null, true, true, false, -1, 36, new Tests.J()); } });
        ok(new String(Files.readAllBytes(new File(st, "calls").toPath())).contains("install-abandon 31"), "and the open session is given up");
        By by = new By(arrive, apk, split); Tests.J j = new Tests.J();
        AppPack.restore(sh, one, null, null, true, true, false, -1, 36, by, j);
        ok(by.said.toString().equals("[ask " + P + " HiTV true]") && j.saw("phase=app_ask"), "then Android's own screen is asked, with every part of the app whole");
        ok(new String(Files.readAllBytes(login.toPath())).equals("signed in") && Tests.sh("stat", "-c", "%u:%g", login.getPath()).trim().equals("10777:10777"), "and after the yes the login is back, and belongs to the new installation");
        for (final String answer : new String[] {"E_APP_DECLINED", "E_APP_BLOCKED"}) { away.run(); Files.write(new File(st, "says").toPath(), no.getBytes()); final By b = new By(arrive, apk, split); b.answer = answer; Tests.fails(answer, "the person or Play Protect says no there too", new Tests.Run() { public void go() throws Exception { AppPack.restore(sh, one, null, null, true, true, false, -1, 36, b, new Tests.J()); } }); }
        ok(!data.exists(), "then nothing is left lying around");
        away.run(); by = new By(arrive, apk, split); by.screen = true; AppPack.restore(sh, one, null, null, true, true, false, -1, 36, by, new Tests.J());
        ok(by.said.size() == 1 && !Tests.sh("sh", "-c", "cat " + st + "/calls").contains("install-create"), "straight to Android's screen when that was chosen");
        away.run(); by = new By(arrive, apk, split); by.unchecked = true; AppPack.restore(sh, one, null, null, true, true, false, -1, 36, by, new Tests.J());
        ok(by.said.toString().equals("[before, after]"), "without the check only when chosen, and it is put back at once");
        away.run(); Files.write(new File(st, "says").toPath(), no.getBytes()); final By u = new By(arrive, apk, split); u.unchecked = true;
        Tests.fails("E_APP_BLOCKED", "a phone that insists on the check", new Tests.Run() { public void go() throws Exception { AppPack.restore(sh, one, null, null, true, true, false, -1, 36, u, new Tests.J()); } });
        ok(u.said.toString().equals("[before, after]"), "puts it back after a failure too");

        System.out.println("Other refusals, and older ROMs");
        away.run(); new File(st, "picky").createNewFile(); AppPack.restore(sh, one, null, null, true, true, false, -1, 36, new By(arrive, apk, split), new Tests.J());
        String calls = Tests.sh("sh", "-c", "grep install-create " + st + "/calls"); ok(calls.split("\n").length == 3 && calls.contains("-i com.android.browser") && login.isFile(), "a ROM that does not know an option gets the plain form");
        away.run(); new File(st, "deaf").createNewFile(); Tests.fails("E_SPACE", "Android stops listening because the phone is full", new Tests.Run() { public void go() throws Exception { AppPack.restore(sh, one, null, null, true, true, false, -1, 36, new Tests.J()); } });
        for (String[] x : new String[][] {{"INSTALL_FAILED_UPDATE_INCOMPATIBLE: Package signatures do not match", "E_APP_OTHER_KEY"}, {"INSTALL_FAILED_OLDER_SDK", "E_APP_NOT_FIT"}, {"INSTALL_FAILED_NO_MATCHING_ABIS", "E_APP_NOT_FIT"}, {"INSTALL_FAILED_MISSING_SPLIT", "E_APP_SPLIT"}, {"INSTALL_FAILED_ABORTED: User rejected permissions", "E_APP_DECLINED"}, {"INSTALL_FAILED_VERIFICATION_TIMEOUT", "E_APP_BLOCKED"}, {"INSTALL_FAILED_SOMETHING", "E_APP_INSTALL"}}) ok(AppPack.why("Failure [" + x[0] + "]", "X", 1).code.equals(x[1]), x[0].split(":")[0] + " is explained");
        ok(AppPack.why(null, "X", 1).code.equals("E_APP_INSTALL"), "even no words at all");

        System.out.println("What was allowed by hand");
        ok(i.getJSONObject("ops").toString().contains("SYSTEM_ALERT_WINDOW") && i.getJSONObject("ops").length() == 2 && i.getBoolean("awake"), "drawing over apps, file access and the battery exception are saved, and nothing else: " + i.getJSONObject("ops"));
        away.run(); AppPack.restore(sh, one, null, null, true, true, false, -1, 36, new By(arrive, apk, split), new Tests.J()); String set = new String(Files.readAllBytes(new File(st, "set").toPath()));
        ok(set.contains("set " + P + " SYSTEM_ALERT_WINDOW allow") && set.contains("set --uid " + P + " MANAGE_EXTERNAL_STORAGE allow") && set.contains("deviceidle whitelist +" + P), "and given back");

        System.out.println("Apps that did not change");
        Tests.sh("chown", "-R", U + ":" + U, data.getPath());
        final File two = new File(root, "out/Two.v60app"); String mark = AppPack.save(sh, app, apks, null, true, false, null, two, 1L, new Tests.J()).getString("mark"); ok(mark.length() == 32, "a backup carries a mark of what it holds");
        final File three = new File(root, "out/Three.v60app"); JSONObject same = AppPack.save(sh, new JSONObject(app.toString()).put("last", mark), apks, null, true, false, null, three, 1L, new Tests.J()); ok(same.getBoolean("same") && !three.exists() && !new File(three.getPath() + ".part").exists(), "nothing changed: no second file");
        Files.write(new File(data, "cache/x.tmp").toPath(), new byte[5]); ok(AppPack.save(sh, new JSONObject(app.toString()).put("last", mark), apks, null, true, false, null, three, 1L, new Tests.J()).optBoolean("same"), "the cache does not count");
        ok(!AppPack.save(sh, new JSONObject(app.toString()).put("last", mark), apks, null, false, false, null, three, 1L, new Tests.J()).optBoolean("same"), "a file without logins is another file"); three.delete();
        ok(!AppPack.save(sh, new JSONObject(app.toString()).put("last", mark), apks, null, true, false, Safe.Key.create("correct horse"), three, 1L, new Tests.J()).optBoolean("same"), "so is a locked one"); three.delete();
        Files.write(login.toPath(), "signed out".getBytes()); JSONObject n = AppPack.save(sh, new JSONObject(app.toString()).put("last", mark), apks, null, true, false, null, three, 1L, new Tests.J()); ok(!n.optBoolean("same") && three.isFile() && !AppPack.info(three).has("last"), "one changed file, and it is saved again");

        System.out.println("Contacts");
        JSONObject a = new JSONObject("{name:'Ali Khan',items:[{m:'name','1':'Ali Khan'},{m:'phone_v2','1':'+92 300 1234567'},{m:'email_v2','1':'Ali@x.pk'},{m:'note','1':'a'}]}"), b = new JSONObject("{name:'ali khan ',items:[{m:'email_v2','1':'ali@x.pk'},{m:'phone_v2','1':'03001234567'}]}");
        ok(DataPack.same("@contacts", a).equals(DataPack.same("@contacts", b)), "the same person is known again, with or without the country code"); b.getJSONArray("items").put(new JSONObject("{m:'phone_v2','1':'0321 7654321'}")); ok(!DataPack.same("@contacts", a).equals(DataPack.same("@contacts", b)), "one more number makes a difference"); ok(DataPack.same("@contacts", new JSONObject("{name:'',items:[{m:'note','1':'x'}]}")).isEmpty(), "nobody without a name and a number");

        for (String s : new String[] {"pm", "am", "appops", "dumpsys", "restorecon"}) if (old.containsKey(s)) Files.write(new File(bin, s).toPath(), old.get(s)); else new File(bin, s).delete();
        AppPack.data = d0; AppPack.device = v0; AppPack.media = m0;
    }
}
