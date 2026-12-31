package dev.lgv60.toolkit.core;

import java.io.*;
import java.net.*;
import java.nio.*;
import java.util.*;

/**
 * A phone's adbd, over TCP. Google's own adb client is run against it first, so what the app's
 * client is tested with is known to speak the real protocol.
 */
class FakePhone implements Runnable {
    final ServerSocket ss;
    final String state;
    final int version;
    java.security.PublicKey trusted;
    boolean allowNew = true;
    volatile String rebootedTo;
    volatile File sideloaded;
    volatile boolean failSideload;
    volatile boolean sawPublicKey;
    FakePhone(String state, int version) throws IOException { ss = new ServerSocket(0, 5, InetAddress.getByName("127.0.0.1")); this.state = state; this.version = version; Thread t = new Thread(this); t.setDaemon(true); t.start(); }
    int port() { return ss.getLocalPort(); }
    public void run() { try { while (true) { final Socket s = ss.accept(); s.setTcpNoDelay(true); Thread t = new Thread() { public void run() { try { new Conn(s).loop(); } catch (Exception e) { } try { s.close(); } catch (IOException e) { } } }; t.setDaemon(true); t.start(); } } catch (IOException e) { } }

    class Conn {
        final DataInputStream in; final OutputStream out; final Map<Integer, St> streams = Collections.synchronizedMap(new HashMap<Integer, St>()); int next = 100; int max = 4096; int peer; byte[] token = new byte[20]; int authTry;
        Conn(Socket s) throws IOException { in = new DataInputStream(s.getInputStream()); out = s.getOutputStream(); new Random(5).nextBytes(token); }
        synchronized void send(int c, int a, int b, byte[] d) throws IOException {
            int sum = 0; if (d != null) for (byte x : d) sum += x & 255;
            ByteBuffer h = ByteBuffer.allocate(24 + (d == null ? 0 : d.length)).order(ByteOrder.LITTLE_ENDIAN);
            h.putInt(c).putInt(a).putInt(b).putInt(d == null ? 0 : d.length).putInt(sum).putInt(~c); if (d != null) h.put(d);
            out.write(h.array()); out.flush();
        }
        void hello() throws IOException { send(Adb.CNXN, version, 1 << 20, (state + "::ro.product.name=timelm;ro.product.model=LM-V600;ro.product.device=timelm;features=cmd").getBytes()); }
        void loop() throws Exception {
            while (true) {
                byte[] h = new byte[24]; in.readFully(h); ByteBuffer b = ByteBuffer.wrap(h).order(ByteOrder.LITTLE_ENDIAN);
                int c = b.getInt(), a0 = b.getInt(), a1 = b.getInt(), n = b.getInt(), sum = b.getInt(); byte[] d = new byte[n]; in.readFully(d);
                if (peer < 0x01000001 && c == Adb.WRTE) { int s = 0; for (byte x : d) s += x & 255; if (s != sum) throw new IOException("checksum"); }
                if (c == Adb.CNXN) { peer = Math.min(a0, version); max = Math.min(a1, 1 << 20); if (trusted == null) hello(); else send(Adb.AUTH, 1, 0, token); }
                else if (c == Adb.AUTH && a0 == 2) {
                    javax.crypto.Cipher ci = javax.crypto.Cipher.getInstance("RSA/ECB/PKCS1Padding"); boolean ok;
                    try { ci.init(javax.crypto.Cipher.DECRYPT_MODE, trusted); byte[] p = ci.doFinal(d); ok = p.length == 35 && Arrays.equals(Arrays.copyOfRange(p, 15, 35), token); } catch (Exception e) { ok = false; }
                    if (ok && !allowNew) hello(); else if (ok && authTry++ > 0) hello(); else if (ok && allowNew) hello(); else send(Adb.AUTH, 1, 0, token);
                } else if (c == Adb.AUTH && a0 == 3) { sawPublicKey = true; if (allowNew) { Thread.sleep(200); hello(); } }
                else if (c == Adb.OPEN) { St s = new St(this, next++, a0); streams.put(s.id, s); s.begin(new String(d, "UTF-8").replace("\0", "")); }
                else if (c == Adb.WRTE) { St s = streams.get(a1); if (s != null) { if (d.length > (1 << 20)) throw new IOException("too big"); s.q.put(d); } }
                else if (c == Adb.OKAY) { St s = streams.get(a1); if (s != null) s.credit.release(); }
                else if (c == Adb.CLSE) { St s = streams.remove(a1); if (s != null) { s.q.put(new byte[0]); s.gone = true; s.credit.release(1000); } }
            }
        }
    }

    class St {
        final Conn c; final int id, peer; volatile boolean gone; final java.util.concurrent.Semaphore credit = new java.util.concurrent.Semaphore(1);
        final java.util.concurrent.LinkedBlockingQueue<byte[]> q = new java.util.concurrent.LinkedBlockingQueue<byte[]>();
        byte[] cur = new byte[0]; int pos;
        St(Conn c, int id, int peer) { this.c = c; this.id = id; this.peer = peer; }
        void write(byte[] d, int off, int n) throws Exception { while (n > 0) { int k = Math.min(n, c.max); credit.acquire(); if (gone) throw new IOException(); c.send(Adb.WRTE, id, peer, Arrays.copyOfRange(d, off, off + k)); off += k; n -= k; } }
        void end() throws Exception { if (c.streams.remove(id) != null) c.send(Adb.CLSE, id, peer, null); }
        void need(byte[] b) throws Exception { for (int i = 0; i < b.length; i++) { while (pos == cur.length) { cur = q.take(); pos = 0; if (cur.length == 0) throw new IOException("closed"); c.send(Adb.OKAY, id, peer, null); } b[i] = cur[pos++]; } }
        void begin(final String svc) throws Exception {
            boolean ok = state.equals("sideload") ? svc.startsWith("sideload-host:") || svc.startsWith("reboot:") : !svc.startsWith("sideload-host:");
            if (!ok) { c.streams.remove(id); c.send(Adb.CLSE, 0, peer, null); return; }
            c.send(Adb.OKAY, id, peer, null);
            Thread t = new Thread() { public void run() { try { serve(svc); } catch (Exception e) { } try { end(); } catch (Exception e) { } } }; t.setDaemon(true); t.start();
        }
        int le(byte[] b, int o) { return ByteBuffer.wrap(b, o, 4).order(ByteOrder.LITTLE_ENDIAN).getInt(); }
        void serve(String svc) throws Exception {
            if (svc.startsWith("reboot:")) { rebootedTo = svc.substring(7); return; }
            if (svc.startsWith("exec:") || svc.startsWith("shell:")) {
                ProcessBuilder pb = new ProcessBuilder("mksh", "-c", svc.substring(svc.indexOf(':') + 1)); pb.environment().put("PATH", LocalShell.path); pb.redirectErrorStream(true);
                Process p = pb.start(); InputStream i = p.getInputStream(); byte[] b = new byte[100000]; int n; while ((n = i.read(b)) > 0) write(b, 0, n); return;
            }
            if (svc.startsWith("sync:")) {
                while (true) {
                    byte[] h = new byte[8]; need(h); String k = new String(h, 0, 4); int n = le(h, 4);
                    if (k.equals("QUIT")) return;
                    byte[] path = new byte[n]; need(path); String ps = new String(path);
                    if (k.equals("STAT")) { File f = new File(ps); write(ByteBuffer.allocate(16).order(ByteOrder.LITTLE_ENDIAN).put("STAT".getBytes()).putInt(f.isDirectory() ? 040755 : f.isFile() ? 0100644 : 0).putInt((int) f.length()).putInt((int) (f.lastModified() / 1000)).array(), 0, 16); continue; }
                    if (k.equals("LIST")) { File[] l = new File(ps).listFiles(); if (l != null) for (File f : l) { byte[] m = f.getName().getBytes("UTF-8"); write(ByteBuffer.allocate(20 + m.length).order(ByteOrder.LITTLE_ENDIAN).put("DENT".getBytes()).putInt(f.isDirectory() ? 040755 : 0100644).putInt((int) f.length()).putInt((int) (f.lastModified() / 1000)).putInt(m.length).put(m).array(), 0, 20 + m.length); } write(ByteBuffer.allocate(20).put("DONE".getBytes()).array(), 0, 20); continue; }
                    if (k.equals("RECV")) { File f = new File(ps); if (!f.isFile()) { byte[] m = "No such file or directory".getBytes(); write(ByteBuffer.allocate(8 + m.length).order(ByteOrder.LITTLE_ENDIAN).put("FAIL".getBytes()).putInt(m.length).put(m).array(), 0, 8 + m.length); continue; } FileInputStream i = new FileInputStream(f); byte[] d = new byte[65536]; int c; while ((c = i.read(d)) > 0) { write(ByteBuffer.allocate(8).order(ByteOrder.LITTLE_ENDIAN).put("DATA".getBytes()).putInt(c).array(), 0, 8); write(d, 0, c); } i.close(); write(ByteBuffer.allocate(8).put("DONE".getBytes()).array(), 0, 8); continue; }
                    if (!k.equals("SEND")) return;
                    FileOutputStream o = new FileOutputStream(ps.substring(0, ps.lastIndexOf(',')));
                    while (true) { need(h); k = new String(h, 0, 4); n = le(h, 4); if (k.equals("DONE")) break; if (!k.equals("DATA") || n > 65536) throw new IOException(k); byte[] d = new byte[n]; need(d); o.write(d); }
                    o.close(); write(new byte[] {'O', 'K', 'A', 'Y', 0, 0, 0, 0}, 0, 8);
                }
            }
            if (svc.startsWith("sideload-host:")) {
                String[] f = svc.split(":"); long size = Long.parseLong(f[1]); int bs = Integer.parseInt(f[2]); long blocks = (size + bs - 1) / bs;
                File tmp = File.createTempFile("side", ".zip"); RandomAccessFile o = new RandomAccessFile(tmp, "rw");
                // The end of the ZIP first, as recovery does, then everything in order.
                for (long i = -1; i < blocks; i++) { long k = i < 0 ? blocks - 1 : i; write(String.format("%08d", k).getBytes(), 0, 8); byte[] d = new byte[(int) Math.min(bs, size - k * bs)]; need(d); o.seek(k * bs); o.write(d); if (failSideload && i == 2) { write("FAILFAIL".getBytes(), 0, 8); return; } }
                o.close(); sideloaded = tmp; write("DONEDONE".getBytes(), 0, 8); Thread.sleep(200);
            }
        }
    }

    /** The app's USB interface, carried over a socket for the test. */
    static UsbPipe pipe(int port) throws IOException { return pipe(port, true); }
    /** whole=false returns after one packet, as a bulk endpoint does. */
    static UsbPipe pipe(int port, final boolean whole) throws IOException {
        final Socket s = new Socket("127.0.0.1", port); s.setTcpNoDelay(true); final InputStream in = s.getInputStream(); final OutputStream out = s.getOutputStream();
        return new UsbPipe() {
            boolean open = true;
            public int read(byte[] b, int off, int len, int t) throws IOException { s.setSoTimeout(t); try { int n = in.read(b, off, len); if (n < 0) { open = false; return -1; } while (whole && n < len) { int k = in.read(b, off + n, len - n); if (k < 0) return n; n += k; } return n; } catch (SocketTimeoutException e) { return -1; } }
            public void write(byte[] b, int off, int len, int t) throws IOException { out.write(b, off, len); out.flush(); }
            public int maxPacket() { return 512; }
            public boolean open() { return open && !s.isClosed(); }
            public void close() { open = false; try { s.close(); } catch (IOException e) { } }
        };
    }
}
