package dev.lgv60.toolkit.core;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/** Somewhere a command can run: this phone with root, Shizuku, or another phone over ADB. */
public abstract class Shell {

    /** A running command. out() is raw stdout, so it is safe for binary data. */
    public interface Proc {
        InputStream out() throws IOException;
        OutputStream in() throws IOException;
        void kill();
    }

    public static final class Result {
        public final int code;
        public final String text;
        Result(int code, String text) { this.code = code; this.text = text; }
        public boolean ok() { return code == 0; }
    }

    /** Starts cmd with "sh -c" semantics, as root when this shell has root. */
    public abstract Proc start(String cmd) throws IOException;

    /** Copies a stream to a file on the target. */
    public abstract void put(InputStream src, long size, String path, Progress p) throws IOException;

    public abstract boolean isRoot();

    /** A writable folder on the target for temporary files. */
    public String tmpDir() { return "/data/local/tmp"; }

    public interface Progress { void at(long done, long total) throws IOException; }

    /** Runs a text command. The exit code travels in the output, so it works over plain ADB too. */
    public Result run(String cmd) throws IOException {
        Proc p = start("{ " + cmd + "\n} 2>&1; RC=$?; echo; echo \"@@RC=$RC\"");
        try {
            String s = new String(Io.readAll(p.out()), "UTF-8");
            int at = s.lastIndexOf("@@RC=");
            if (at < 0) return new Result(-1, s.trim());
            int code;
            try { code = Integer.parseInt(s.substring(at + 5).trim()); } catch (NumberFormatException e) { code = -1; }
            return new Result(code, s.substring(0, at).trim());
        } finally {
            p.kill();
        }
    }

    /** Runs a command that a person typed: it may not wait for input, run on for ever, or fill the memory. */
    public Result typed(String cmd) throws IOException { return typed(cmd, 30000); }

    Result typed(String cmd, final long limitMs) throws IOException {
        // In a shell of its own, so that "exit" ends only the command.
        final Proc p = start("sh -c " + q(cmd) + " </dev/null 2>&1; RC=$?; echo; echo \"@@RC=$RC\"");
        final boolean[] over = {false};
        Thread watch = new Thread("command-limit") {
            @Override public void run() { try { Thread.sleep(limitMs); } catch (InterruptedException done) { return; } synchronized (over) { over[0] = true; } p.kill(); }
        };
        watch.setDaemon(true);
        watch.start();
        java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
        try {
            InputStream in = p.out();
            byte[] b = new byte[16384];
            int n;
            while (o.size() < 200000 && (n = in.read(b)) > 0) o.write(b, 0, n);
        } catch (IOException e) { synchronized (over) { if (!over[0]) throw e; } } finally { watch.interrupt(); p.kill(); }
        String s = new String(o.toByteArray(), "UTF-8");
        int at = s.lastIndexOf("@@RC="), code = -1;
        if (at < 0) return new Result(over[0] ? 124 : -1, s.trim());
        try { code = Integer.parseInt(s.substring(at + 5).trim()); } catch (NumberFormatException ignored) { }
        return new Result(code, s.substring(0, at).trim());
    }

    /** Runs a script the user wrote and tells what it says while it runs. Returns its exit code. Stopping the job stops the script. */
    public int script(String text, final Job job) throws IOException {
        // In a session of its own, so that a stop reaches everything the script has started, not only the script.
        // Older phones make that session in a second process, so the script itself has to say its number, and -w waits for it.
        final Proc p = start("S=; setsid -w true 2>/dev/null && S='setsid -w'; $S sh -c 'echo \"@@PID=$$\"; exec sh -c \"$0\"' " + q(text.replace("\r\n", "\n")) + " </dev/null 2>&1 & wait $!; RC=$?; echo; echo \"@@RC=$RC\"");
        final boolean[] done = {false};
        final String[] pid = {""};
        // The script may be silent for minutes, so a stop is looked for beside it.
        Thread watch = new Thread("script-stop") {
            @Override public void run() { while (!done[0]) { try { job.check(); Thread.sleep(150); } catch (Fail f) { end(pid[0]); p.kill(); return; } catch (InterruptedException e) { return; } } }
        };
        watch.setDaemon(true);
        watch.start();
        StringBuilder part = new StringBuilder();
        String tail = "";
        long told = 0, sent = 0;
        try {
            java.io.Reader r = new java.io.InputStreamReader(p.out(), "UTF-8");
            StringBuilder first = new StringBuilder();
            for (int ch; first.length() < 40 && (ch = r.read()) >= 0 && ch != '\n'; ) first.append((char) ch);
            if (first.indexOf("@@PID=") == 0) pid[0] = first.substring(6).trim(); else part.append(first).append('\n');
            char[] b = new char[8192];
            int n;
            while ((n = r.read(b)) > 0) {
                part.append(b, 0, n);
                // The last lines are held back: the exit code travels in them.
                int cut = part.length() > 40 ? part.lastIndexOf("\n", part.length() - 24) : -1;
                if (cut > 0 && System.currentTimeMillis() - told > 200) {
                    if (sent < 400000) job.emit("line", "text", part.substring(0, cut));
                    sent += cut;
                    part.delete(0, cut + 1);
                    told = System.currentTimeMillis();
                } else if (part.length() > 200000) part.delete(0, part.length() - 100000);
            }
        } catch (IOException e) { job.check(); throw e; } finally { done[0] = true; watch.interrupt(); p.kill(); }
        job.check();
        tail = part.toString();
        int at = tail.lastIndexOf("@@RC="), code = -1;
        if (at >= 0) { try { code = Integer.parseInt(tail.substring(at + 5).trim()); } catch (NumberFormatException ignored) { } tail = tail.substring(0, at); }
        tail = tail.replaceAll("\\s+$", "");
        if (!tail.isEmpty()) job.emit("line", "text", tail);
        return code;
    }

    private void end(String pid) {
        if (!pid.matches("\\d+")) return;
        try { run("kill -TERM -" + pid + " 2>/dev/null || kill -TERM " + pid + "; sleep 0.3; kill -KILL -" + pid + " 2>/dev/null; true"); } catch (IOException gone) { /* it ended by itself */ }
    }

    /** Quotes one shell word. */
    public static String q(String s) { return "'" + s.replace("'", "'\\''") + "'"; }
}
