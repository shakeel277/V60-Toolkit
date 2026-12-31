package dev.lgv60.toolkit.core;

import java.io.*;

/** Runs commands with Android's own shell (mksh) and toybox, on a fake partition tree. */
class LocalShell extends Shell {
    static String path;
    final String tmp;
    /** When set, every write to this device gets one wrong byte. */
    String corrupt;
    int corruptTimes;
    LocalShell(File tmp) { this.tmp = tmp.getPath(); }
    @Override public Proc start(String cmd) throws IOException {
        ProcessBuilder pb = new ProcessBuilder("mksh", "-c", cmd);
        pb.environment().put("PATH", path);
        final Process p = pb.start();
        return new Proc() {
            public InputStream out() { return p.getInputStream(); }
            public OutputStream in() { return p.getOutputStream(); }
            public void kill() { p.destroy(); }
        };
    }
    @Override public Result run(String cmd) throws IOException {
        Result r = super.run(cmd);
        if (corrupt != null && corruptTimes > 0 && cmd.startsWith("dd if=") && cmd.contains(" of=" + corrupt)) {
            corruptTimes--;
            RandomAccessFile f = new RandomAccessFile(corrupt, "rw");
            f.seek(100); int v = f.read(); f.seek(100); f.write(v ^ 1); f.close();
        }
        return r;
    }
    @Override public void put(InputStream src, long size, String path, Progress p) throws IOException {
        OutputStream o = new FileOutputStream(path);
        byte[] b = new byte[65536]; int n; long d = 0;
        while ((n = src.read(b)) > 0) { o.write(b, 0, n); d += n; if (p != null) p.at(d, size); }
        o.close();
    }
    @Override public boolean isRoot() { return true; }
    @Override public String tmpDir() { return tmp; }
}
