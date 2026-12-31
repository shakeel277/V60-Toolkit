package dev.lgv60.toolkit.core;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Root that can see every app's data. From Android 11 on an app, and the root shell it starts, gets a view of /data
 * in which other apps are missing. There are several ways out of that view, and which one works depends on the root
 * manager and its settings, so they are tried one after another. What counts is only whether the apps are there.
 */
public final class GlobalShell extends Shell {
    /** The system's first process. Tests use another one. */
    static long first = 1;
    /** An app that is kept away from the others sees itself and hardly anybody else. */
    static int few = 10;
    static String mirror = "/data_mirror", proc = "/proc";

    private final Shell base;
    /** Goes in front of the command, or null. */
    private final String enter;
    /** Other names for the same folders, or null. */
    private final Map<String, String> names;

    private GlobalShell(Shell base, String enter, Map<String, String> names) { this.base = base; this.enter = enter; this.names = names; }

    public static Shell of(Shell base) throws IOException {
        if (!base.isRoot()) return base;
        Shell g = find(Collections.singletonList(base), null);
        if (g == null) throw new Fail("E_APP_HIDDEN");
        return g;
    }

    /** The first shell, of all that are there, in which the apps can be seen, or null. log tells what was tried. */
    public static Shell find(List<Shell> bases, StringBuilder log) throws IOException {
        for (Shell b : bases) {
            String id;
            try { id = b.run("id; getenforce 2>/dev/null; uname -r").text; } catch (Fail f) { note(log, b, "-", f.code); continue; }
            note(log, b, "id", id);
            if (!id.contains("uid=0")) continue;
            for (Shell s : ways(b)) {
                String said = s.run("ls " + AppPack.data + "/ | wc -l").text;
                note(log, b, s instanceof GlobalShell ? ((GlobalShell) s).toString() : "as it is", said);
                try { if (Integer.parseInt(said.trim()) > few) return s; } catch (NumberFormatException no) { /* this way is closed */ }
            }
        }
        return null;
    }

    private static void note(StringBuilder log, Shell b, String way, String said) { if (log != null) log.append(b).append(" | ").append(way).append(" | ").append(said.trim().replace('\n', ';')).append('\n'); }

    private static List<Shell> ways(Shell b) throws IOException {
        List<Shell> l = new ArrayList<Shell>();
        l.add(b);
        // Into the view of the first process, or of another one that Android does not keep away from the apps.
        // The view is named in full and "--" ends the options: toybox takes the c in "sh -c" for one of its own otherwise.
        String tools = b.run("for t in nsenter 'toybox nsenter' '/data/adb/ksu/bin/busybox nsenter' '/data/adb/ap/bin/busybox nsenter' '/data/adb/magisk/busybox nsenter' 'busybox nsenter'; do command -v ${t%% *} >/dev/null 2>&1 && echo \"$t\"; done; true").text;
        for (String who : new String[] {Long.toString(first), "$(pidof system_server | cut -d ' ' -f 1)"}) for (String t : tools.split("\n")) if (!t.trim().isEmpty()) l.add(new GlobalShell(b, t.trim() + " --mount=/proc/" + who + "/ns/mnt -- sh -c ", null));
        // The same folders under other names: as the first process has them, and where Android itself takes them from.
        Map<String, String> m = new HashMap<String, String>();
        for (String d : new String[] {AppPack.data, AppPack.device, "/data/data"}) m.put(d, proc + "/" + first + "/root" + d);
        l.add(new GlobalShell(b, null, m));
        m = new HashMap<String, String>();
        m.put(AppPack.data, mirror + "/data_ce/null/0");
        m.put("/data/data", mirror + "/data_ce/null/0");
        m.put(AppPack.device, mirror + "/data_de/null/0");
        l.add(new GlobalShell(b, null, m));
        return l;
    }

    private String told(String cmd) {
        if (names == null) return cmd;
        StringBuilder p = new StringBuilder();
        for (String n : names.keySet()) p.append(p.length() > 0 ? "|" : "").append(Pattern.quote(n));
        // Only whole folder names: /data/user/0 is not the beginning of /data/user/01.
        Matcher x = Pattern.compile("(?<![A-Za-z0-9_./-])(" + p + ")(?![A-Za-z0-9_.-])").matcher(cmd);
        StringBuffer o = new StringBuffer();
        while (x.find()) x.appendReplacement(o, Matcher.quoteReplacement(names.get(x.group(1))));
        x.appendTail(o);
        return o.toString();
    }

    @Override public Proc start(String cmd) throws IOException { return base.start(enter != null ? "exec " + enter + q(cmd) : told(cmd)); }
    @Override public void put(InputStream src, long size, String path, Progress p) throws IOException { base.put(src, size, path, p); }
    @Override public boolean isRoot() { return base.isRoot(); }
    @Override public String tmpDir() { return base.tmpDir(); }
    @Override public String toString() { return enter != null ? enter.trim() : names.get(AppPack.data); }
}
