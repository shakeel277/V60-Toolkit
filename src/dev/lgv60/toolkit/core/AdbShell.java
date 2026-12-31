package dev.lgv60.toolkit.core;

import java.io.IOException;
import java.io.InputStream;

/** Commands on the other phone, with su when it is needed and there. */
public class AdbShell extends Shell {
    private final Adb adb;
    private boolean root;
    private boolean viaSu;
    private String tmp = "/data/local/tmp";

    public AdbShell(Adb adb) { this.adb = adb; }

    /** Finds out whether root is there. With trySu the other phone may ask its owner for root permission. */
    public boolean probe(boolean trySu) throws IOException {
        if (root) return true;
        root = run("id -u").text.trim().equals("0");
        if (!root && trySu) {
            viaSu = true;
            root = run("id -u").text.trim().equals("0");
            if (!root) viaSu = false;
        }
        if (!run("[ -d /data/local/tmp ] && touch /data/local/tmp/.v60 && rm /data/local/tmp/.v60").ok()) tmp = "/tmp";
        return root;
    }

    @Override public Proc start(String cmd) throws IOException { return adb.open("exec:" + (viaSu ? "su -c " + q(cmd) : cmd)); }
    @Override public void put(InputStream src, long size, String path, Progress p) throws IOException { adb.push(src, size, path, p); }
    /** Installs an APK as adb install -r does. The phone's own answer is the detail of the error. */
    public void install(final Src apk, final Job job) throws IOException {
        String to = "/data/local/tmp/v60-install.apk";
        job.emit("phase", "phase", "apk", "name", apk.name);
        try {
            adb.push(apk.open(), apk.size, to, new Progress() { @Override public void at(long done, long total) throws IOException { job.check(); job.emit("bytes", "name", apk.name, "dev", "", "done", done, "size", total, "all", done, "total", total); } });
            Result r = typed("pm install -r " + to, 180000);
            if (!r.text.contains("Success")) throw new Fail("E_ADB_INSTALL", r.text.trim());
        } finally { if (adb.alive()) run("rm -f " + to); }
    }
    @Override public boolean isRoot() { return root; }
    @Override public String tmpDir() { return tmp; }
}
