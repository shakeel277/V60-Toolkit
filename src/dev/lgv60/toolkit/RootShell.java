package dev.lgv60.toolkit;

import dev.lgv60.toolkit.core.Fail;
import dev.lgv60.toolkit.core.Io;
import dev.lgv60.toolkit.core.Shell;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/** Commands through su: Magisk, KernelSU or APatch. */
final class RootShell extends Shell {
    static volatile boolean granted;
    /** Asks su for something more, such as the view of the whole system; null for nothing. */
    private final String option;

    RootShell() { this(null); }
    RootShell(String option) { this.option = option; }

    /** Asks for root. The root manager shows its own question, so this can take as long as the user does. */
    static boolean ask() {
        try {
            granted = new RootShell().run("id -u").text.trim().equals("0");
        } catch (IOException e) { granted = false; }
        return granted;
    }

    @Override public Proc start(String cmd) throws IOException {
        final Process p;
        try { p = (option == null ? new ProcessBuilder("su", "-c", cmd) : new ProcessBuilder("su", option, "-c", cmd)).start(); } catch (IOException e) { throw new Fail("E_NO_ROOT"); }
        final InputStream err = p.getErrorStream();
        Thread t = new Thread("su-stderr") { @Override public void run() { try { byte[] b = new byte[4096]; while (err.read(b) > 0) { } } catch (IOException ignored) { } } };
        t.setDaemon(true);
        t.start();
        return new Proc() {
            @Override public InputStream out() { return p.getInputStream(); }
            @Override public OutputStream in() { return p.getOutputStream(); }
            @Override public void kill() { Io.close(p.getOutputStream()); Io.close(p.getInputStream()); p.destroy(); }
        };
    }

    @Override public void put(InputStream src, long size, String path, Progress p) throws IOException { LocalPut.put(this, src, size, path, p); }
    @Override public boolean isRoot() { return true; }
    @Override public String toString() { return "su" + (option == null ? "" : " " + option); }
}
