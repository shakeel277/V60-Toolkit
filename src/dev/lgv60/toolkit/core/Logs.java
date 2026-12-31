package dev.lgv60.toolkit.core;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.List;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/** Collects what is needed to find out why a phone misbehaves, in one ZIP. Serial numbers and IMEIs are taken out. */
public final class Logs {
    private Logs() {}
    private static final int LIMIT = 12 << 20;
    private static final String[][] WANT = {
        {"logcat.txt", "logcat -d -v threadtime -b main,system,crash 2>&1 || logcat -d"}, {"radio.txt", "logcat -d -b radio"}, {"dmesg.txt", "dmesg"},
        {"last-kernel.txt", "cat /sys/fs/pstore/* /proc/last_kmsg 2>/dev/null"}, {"recovery.txt", "cat /tmp/recovery.log /cache/recovery/last_log /cache/recovery/last_kmsg 2>/dev/null"},
        {"properties.txt", "getprop"}, {"mounts.txt", "cat /proc/mounts; echo; df -h"}, {"tombstones.txt", "ls -la /data/tombstones 2>/dev/null; for f in /data/tombstones/*; do case $f in *.pb) ;; *) [ -f \"$f\" ] && head -c 200000 \"$f\";; esac; done"}};
    private static final Pattern LONG = Pattern.compile("(?<![0-9A-Za-z.])\\d{14,16}(?![0-9A-Za-z.])");

    private static String clean(String s, List<String> secrets) {
        for (String x : secrets) if (x != null && x.length() > 5) s = s.replace(x, "(hidden)");
        return LONG.matcher(s).replaceAll("(hidden)");
    }

    /** Returns the names of the files that have something in them. */
    public static List<String> save(Shell sh, File zip, Job job) throws IOException {
        List<String> secrets = new java.util.ArrayList<String>(), got = new java.util.ArrayList<String>();
        for (String s : sh.run("getprop ro.serialno; getprop ro.boot.serialno; getprop ro.boot.cid; cat /sys/devices/soc0/serial_number 2>/dev/null").text.split("\n")) secrets.add(s.trim());
        ZipOutputStream z = new ZipOutputStream(new FileOutputStream(zip));
        boolean ok = false;
        try {
            for (int i = 0; i < WANT.length; i++) {
                job.check();
                job.emit("phase", "phase", "log", "name", WANT[i][0]);
                Shell.Proc p = sh.start("{ " + WANT[i][1] + "; } | head -c " + LIMIT);
                byte[] b;
                try { InputStream in = p.out(); b = Io.readAll(in); } finally { p.kill(); }
                if (b.length < 2) continue;
                add(z, WANT[i][0], clean(new String(b, "UTF-8"), secrets));
                got.add(WANT[i][0]);
            }
            if (got.isEmpty()) throw new Fail("E_NOTHING_SAVED");
            z.close();
            ok = true;
        } finally { Io.close(z); if (!ok) zip.delete(); }
        return got;
    }

    /** What a bootloader or FastbootD tells about itself. */
    public static List<String> save(Fastboot f, File zip, Job job) throws IOException {
        job.emit("phase", "phase", "log", "name", "fastboot.txt");
        StringBuilder s = new StringBuilder();
        List<String> secrets = new java.util.ArrayList<String>();
        secrets.add(f.var("serialno"));
        for (String l : f.lines("getvar:all", 60000)) s.append(l).append('\n');
        ZipOutputStream z = new ZipOutputStream(new FileOutputStream(zip));
        try { add(z, "fastboot.txt", clean(s.toString(), secrets)); z.close(); } finally { Io.close(z); }
        return java.util.Collections.singletonList("fastboot.txt");
    }

    private static void add(ZipOutputStream z, String name, String text) throws IOException { z.putNextEntry(new ZipEntry(name)); z.write(text.getBytes("UTF-8")); z.closeEntry(); }
}
