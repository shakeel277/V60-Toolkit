package dev.lgv60.toolkit.core;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.HashMap;
import java.util.LinkedList;
import java.util.Map;

/** The computer side of ADB, so this phone can drive another phone over a USB cable. */
public final class Adb {
    static final int CNXN = 0x4e584e43, AUTH = 0x48545541, OPEN = 0x4e45504f, OKAY = 0x59414b4f, CLSE = 0x45534c43, WRTE = 0x45545257;
    static final int VERSION = 0x01000001, NO_SUM = 0x01000001, MAX = 256 * 1024;

    public interface Watcher {
        /** The other phone is showing its "Allow USB debugging?" question. */
        void waitingForAllow();
        void closed();
    }

    private final UsbPipe pipe;
    private final AdbKey key;
    private final Watcher watcher;
    private final Object lock = new Object();
    private final Object writeLock = new Object();
    private final Map<Integer, Stream> streams = new HashMap<Integer, Stream>();
    private int nextId = 1;
    private int maxData = 4096;
    private int peerVersion = 0x01000000;
    private String banner;
    private volatile boolean dead;
    private boolean signed;

    public Adb(UsbPipe pipe, AdbKey key, Watcher watcher) {
        this.pipe = pipe;
        this.key = key;
        this.watcher = watcher;
    }

    /** Connects and waits, up to waitMs, for the owner of the other phone to tap Allow. */
    public void connect(long waitMs) throws IOException {
        send(CNXN, VERSION, MAX, "host::\0".getBytes("UTF-8"));
        Thread t = new Thread("adb-reader") { @Override public void run() { readLoop(); } };
        t.setDaemon(true);
        t.start();
        long end = System.currentTimeMillis() + waitMs;
        synchronized (lock) {
            while (banner == null && !dead) {
                long left = end - System.currentTimeMillis();
                if (left <= 0) break;
                await(left);
            }
        }
        if (banner == null) { close(); throw new Fail(signed ? "E_ADB_NOT_ALLOWED" : "E_ADB_NO_ANSWER"); }
    }

    /** device, recovery, sideload or rescue. */
    public String state() { int i = banner.indexOf(':'); return i < 0 ? banner : banner.substring(0, i); }

    public String prop(String name) {
        int i = banner.indexOf(name + "=");
        if (i < 0) return "";
        int e = banner.indexOf(';', i);
        return banner.substring(i + name.length() + 1, e < 0 ? banner.length() : e).replace("\0", "").trim();
    }

    public boolean alive() { return !dead && banner != null; }

    public void close() {
        synchronized (lock) {
            if (dead) return;
            dead = true;
            for (Stream s : streams.values()) s.closed = true;
            streams.clear();
            lock.notifyAll();
        }
        pipe.close();
        if (watcher != null) watcher.closed();
    }

    private void await(long ms) throws IOException {
        try { lock.wait(Math.max(1, ms)); } catch (InterruptedException e) { throw new Fail("E_CANCELLED"); }
    }

    // ---- packets ----

    private void send(int cmd, int a0, int a1, byte[] d) throws IOException { send(cmd, a0, a1, d, 0, d == null ? 0 : d.length); }

    private void send(int cmd, int a0, int a1, byte[] d, int off, int len) throws IOException {
        int sum = 0;
        if (peerVersion < NO_SUM || cmd == CNXN || cmd == AUTH) for (int i = 0; i < len; i++) sum += d[off + i] & 255;
        ByteBuffer h = ByteBuffer.allocate(24).order(ByteOrder.LITTLE_ENDIAN);
        h.putInt(cmd).putInt(a0).putInt(a1).putInt(len).putInt(sum).putInt(~cmd);
        synchronized (writeLock) {
            pipe.write(h.array(), 0, 24, 10000);
            if (len > 0) {
                pipe.write(d, off, len, 30000);
                if (len % pipe.maxPacket() == 0) pipe.write(d, off, 0, 10000);
            }
        }
    }

    private void readLoop() {
        byte[] h = new byte[24];
        int junk = 0;
        try {
            while (!dead) {
                int n = pipe.read(h, 0, 24, 1000);
                if (n < 0) { if (!pipe.open()) break; continue; }
                if (n != 24) { if (++junk > 4096) break; continue; }
                ByteBuffer b = ByteBuffer.wrap(h).order(ByteOrder.LITTLE_ENDIAN);
                int cmd = b.getInt(), a0 = b.getInt(), a1 = b.getInt(), len = b.getInt();
                b.getInt();
                if (b.getInt() != ~cmd || len < 0 || len > MAX) { if (++junk > 4096) break; continue; }
                byte[] d = new byte[len];
                int got = 0;
                while (got < len) {
                    int r = pipe.read(d, got, Math.min(16384, len - got), 10000);
                    if (r < 0) throw new IOException("short payload");
                    got += r;
                }
                handle(cmd, a0, a1, d);
            }
        } catch (IOException e) {
            // falls through: the cable was pulled or the phone restarted
        } finally {
            close();
        }
    }

    private void handle(int cmd, int a0, int a1, byte[] d) throws IOException {
        if (cmd == CNXN) {
            synchronized (lock) {
                peerVersion = a0;
                maxData = Math.max(4096, Math.min(a1, MAX));
                banner = new String(d, "UTF-8");
                lock.notifyAll();
            }
        } else if (cmd == AUTH && a0 == 1) {
            if (!signed) { signed = true; send(AUTH, 2, 0, key.sign(d)); }
            else {
                send(AUTH, 3, 0, key.publicLine());
                if (watcher != null) watcher.waitingForAllow();
            }
        } else {
            Stream s;
            synchronized (lock) { s = streams.get(a1); }
            if (s == null) { if (cmd == WRTE || cmd == OKAY) send(CLSE, 0, a0, null); return; }
            synchronized (lock) {
                if (cmd == OKAY) { s.remote = a0; s.credit = true; }
                else if (cmd == WRTE) s.in.add(d);
                else if (cmd == CLSE) { s.closed = true; streams.remove(a1); }
                lock.notifyAll();
            }
        }
    }

    // ---- streams ----

    public Stream open(String service) throws IOException {
        Stream s = new Stream();
        synchronized (lock) {
            if (dead) throw new Fail("E_USB_GONE");
            s.local = nextId++;
            streams.put(s.local, s);
        }
        send(OPEN, s.local, 0, (service + "\0").getBytes("UTF-8"));
        long end = System.currentTimeMillis() + 20000;
        synchronized (lock) {
            while (s.remote == 0 && !s.closed) {
                long left = end - System.currentTimeMillis();
                if (left <= 0) throw new Fail("E_ADB_NO_ANSWER");
                await(left);
            }
            if (s.remote == 0) throw new Fail(dead ? "E_USB_GONE" : "E_ADB_REFUSED", service.split(":")[0]);
        }
        return s;
    }

    public final class Stream implements Shell.Proc {
        private int local, remote;
        private boolean credit, closed;
        private final LinkedList<byte[]> in = new LinkedList<byte[]>();
        private byte[] cur;
        private int pos;

        private final InputStream input = new InputStream() {
            @Override public int read() throws IOException { byte[] b = new byte[1]; return read(b, 0, 1) < 0 ? -1 : b[0] & 255; }
            @Override public int read(byte[] b, int off, int len) throws IOException {
                if (len == 0) return 0;
                if (cur == null || pos == cur.length) {
                    boolean ack;
                    synchronized (lock) {
                        while (in.isEmpty() && !closed) await(60000);
                        if (in.isEmpty()) { if (dead) throw new Fail("E_USB_GONE"); return -1; }
                        cur = in.removeFirst();
                        pos = 0;
                        ack = !closed;
                    }
                    // Acknowledge only what the caller takes, so a slow disk slows the other phone down.
                    if (ack) send(OKAY, local, remote, null);
                    if (cur.length == 0) return read(b, off, len);
                }
                int n = Math.min(len, cur.length - pos);
                System.arraycopy(cur, pos, b, off, n);
                pos += n;
                return n;
            }
        };

        private final OutputStream output = new OutputStream() {
            @Override public void write(int v) throws IOException { write(new byte[] {(byte) v}, 0, 1); }
            @Override public void write(byte[] b, int off, int len) throws IOException {
                while (len > 0) {
                    int n = Math.min(len, maxData);
                    synchronized (lock) {
                        long end = System.currentTimeMillis() + 120000;
                        while (!credit && !closed) {
                            long left = end - System.currentTimeMillis();
                            if (left <= 0) throw new Fail("E_ADB_NO_ANSWER");
                            await(left);
                        }
                        if (closed) throw new Fail("E_USB_GONE");
                        credit = false;
                    }
                    send(WRTE, local, remote, b, off, n);
                    off += n;
                    len -= n;
                }
            }
        };

        public InputStream out() { return input; }
        public OutputStream in() { return output; }

        public void kill() {
            synchronized (lock) {
                if (closed) return;
                closed = true;
                streams.remove(local);
                lock.notifyAll();
            }
            try { send(CLSE, local, remote, null); } catch (IOException ignored) { }
        }
    }

    // ---- services ----

    public void reboot(String to) throws IOException {
        Stream s = open("reboot:" + to);
        try { Io.readAll(s.out()); } catch (IOException expected) { /* the phone is already going down */ } finally { s.kill(); }
    }

    /** Sends a file with the sync service, as "adb push" does. */
    public void push(InputStream src, long size, String path, Shell.Progress p) throws IOException {
        Stream s = open("sync:");
        try {
            byte[] head = (path + ",33188").getBytes("UTF-8");
            s.in().write(frame("SEND", head.length, head, head.length));
            byte[] b = new byte[64 * 1024];
            long done = 0;
            while (done < size) {
                int n = src.read(b, 0, (int) Math.min(b.length, size - done));
                if (n <= 0) throw new Fail("E_COPY", path);
                s.in().write(frame("DATA", n, b, n));
                done += n;
                if (p != null) p.at(done, size);
            }
            s.in().write(frame("DONE", (int) (System.currentTimeMillis() / 1000), null, 0));
            byte[] r = new byte[8];
            Io.readFully(s.out(), r, 0, 8);
            if (!new String(r, 0, 4, "UTF-8").equals("OKAY")) throw new Fail("E_COPY", path);
        } finally { s.kill(); }
    }

    /** One name in a folder of the other phone. */
    public static final class Item { public String name; public boolean folder; public long size, time; }

    /** A folder of the other phone, folders first. Links count as folders when they are named as one, such as /sdcard. */
    public java.util.List<Item> list(String path) throws IOException {
        Stream s = open("sync:");
        java.util.List<Item> l = new java.util.ArrayList<Item>();
        try {
            byte[] p = path.getBytes("UTF-8"), h = new byte[20];
            s.in().write(frame("LIST", p.length, p, p.length));
            while (true) {
                Io.readFully(s.out(), h, 0, 20);
                String id = new String(h, 0, 4, "UTF-8");
                ByteBuffer b = ByteBuffer.wrap(h).order(ByteOrder.LITTLE_ENDIAN);
                if (id.equals("DONE")) break;
                int n = b.getInt(16);
                if (!id.equals("DENT") || n < 0 || n > 4096) throw new Fail("E_ADB_REFUSED", "list");
                byte[] name = new byte[n];
                Io.readFully(s.out(), name, 0, n);
                Item i = new Item();
                i.name = new String(name, "UTF-8");
                int type = b.getInt(4) >>> 12 & 15;
                i.folder = type == 4 || type == 10;
                i.size = b.getInt(8) & 0xffffffffL;
                i.time = (b.getInt(12) & 0xffffffffL) * 1000;
                if (!i.name.equals(".") && !i.name.equals("..") && (type == 4 || type == 8 || type == 10)) l.add(i);
            }
        } finally { s.kill(); }
        java.util.Collections.sort(l, new java.util.Comparator<Item>() {
            @Override public int compare(Item x, Item y) { return x.folder != y.folder ? x.folder ? -1 : 1 : x.name.compareToIgnoreCase(y.name); }
        });
        return l;
    }

    /** Copies one file of the other phone to this one, as "adb pull" does. size is only for the progress. */
    public void pull(String path, long size, java.io.File out, Job job) throws IOException {
        java.io.File tmp = new java.io.File(out.getPath() + ".part");
        Stream s = open("sync:");
        java.io.FileOutputStream o = new java.io.FileOutputStream(tmp);
        boolean ok = false;
        try {
            byte[] p = path.getBytes("UTF-8"), h = new byte[8], b = new byte[64 * 1024];
            s.in().write(frame("RECV", p.length, p, p.length));
            long done = 0;
            while (true) {
                job.check();
                Io.readFully(s.out(), h, 0, 8);
                String id = new String(h, 0, 4, "UTF-8");
                int n = ByteBuffer.wrap(h).order(ByteOrder.LITTLE_ENDIAN).getInt(4);
                if (id.equals("DONE")) break;
                if (n < 0 || n > b.length || !id.equals("DATA") && !id.equals("FAIL")) throw new Fail("E_COPY", path);
                Io.readFully(s.out(), b, 0, n);
                if (id.equals("FAIL")) throw new Fail("E_COPY", new String(b, 0, n, "UTF-8"));
                try { o.write(b, 0, n); } catch (IOException e) { throw new Fail("E_WRITE", out.getName()); }
                done += n;
                job.emit("bytes", "name", out.getName(), "dev", "", "done", done, "size", Math.max(size, done), "all", done, "total", Math.max(size, done));
            }
            o.close();
            if (!tmp.renameTo(out)) throw new Fail("E_WRITE", out.getName());
            ok = true;
        } finally { Io.close(o); s.kill(); if (!ok) tmp.delete(); }
    }

    private static byte[] frame(String id, int arg, byte[] d, int len) throws IOException {
        ByteBuffer o = ByteBuffer.allocate(8 + len).order(ByteOrder.LITTLE_ENDIAN);
        o.put(id.getBytes("UTF-8")).putInt(arg);
        if (len > 0) o.put(d, 0, len);
        return o.array();
    }

    /** Serves a ROM ZIP to a recovery that is waiting in sideload. The recovery asks for the blocks it wants. */
    public void sideload(Src zip, Job job) throws IOException {
        final int block = 64 * 1024;
        Stream s = open("sideload-host:" + zip.size + ":" + block);
        job.lock(true);
        try {
            byte[] ask = new byte[8], b = new byte[block];
            long sent = 0;
            while (true) {
                try { Io.readFully(s.out(), ask, 0, 8); } catch (java.io.EOFException e) { throw new Fail("E_SIDELOAD_STOPPED"); }
                String c = new String(ask, "UTF-8");
                if (c.equals("DONEDONE")) return;
                if (c.equals("FAILFAIL")) throw new Fail("E_SIDELOAD_FAILED");
                long at;
                try { at = Long.parseLong(c.trim()) * block; } catch (NumberFormatException e) { throw new Fail("E_SIDELOAD_STOPPED"); }
                if (at < 0 || at >= zip.size) throw new Fail("E_SIDELOAD_STOPPED");
                int n = (int) Math.min(block, zip.size - at);
                zip.readAt(at, b, 0, n);
                s.in().write(b, 0, n);
                sent += n;
                // Recovery reads the file about twice: once to check the signature, once to install.
                long expect = zip.size * 2 + zip.size / 8;
                job.emit("bytes", "name", zip.name, "dev", "", "done", sent, "size", expect, "all", Math.min(sent, expect), "total", expect);
            }
        } finally { job.lock(false); s.kill(); }
    }
}
