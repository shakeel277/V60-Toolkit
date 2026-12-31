package dev.lgv60.toolkit.core;

import java.io.*;
import java.net.*;
import java.nio.ByteBuffer;
import java.util.*;

/** A bootloader speaking fastboot. framed=true is fastboot's TCP form, for Google's own fastboot client. */
class FakeBootloader implements Runnable {
    final ServerSocket ss; final boolean framed; final List<String> log = Collections.synchronizedList(new ArrayList<String>()); byte[] data; final Map<String, byte[]> flashed = new HashMap<String, byte[]>(); boolean refuse;
    FakeBootloader(boolean framed) throws IOException { this.framed = framed; ss = new ServerSocket(0, 5, InetAddress.getByName("127.0.0.1")); Thread t = new Thread(this); t.setDaemon(true); t.start(); }
    public void run() { while (true) try { Socket s = ss.accept(); s.setTcpNoDelay(true); DataInputStream in = new DataInputStream(s.getInputStream()); OutputStream out = s.getOutputStream(); try { if (framed) { in.readFully(new byte[4]); out.write("FB01".getBytes()); } while (true) one(in, out); } catch (EOFException e) { } s.close(); } catch (Exception e) { if (ss.isClosed()) return; } }
    void say(OutputStream o, String s) throws IOException { if (framed) o.write(ByteBuffer.allocate(8).putLong(s.length()).array()); o.write(s.getBytes()); o.flush(); }
    void one(DataInputStream in, OutputStream out) throws Exception {
        String c; byte[] b;
        if (framed) { b = new byte[(int) in.readLong()]; in.readFully(b); c = new String(b); }
        else { b = new byte[64]; int n = in.read(b); if (n < 0) throw new EOFException(); c = new String(b, 0, n); }
        log.add(c);
        if (c.equals("getvar:max-download-size")) say(out, "OKAY0x10000000"); else if (c.equals("getvar:current-slot")) say(out, "OKAYb"); else if (c.equals("getvar:product")) say(out, "OKAYkona");
        else if (c.startsWith("getvar:has-slot:")) say(out, c.endsWith("_b") ? "OKAYno" : "OKAYyes"); else if (c.startsWith("getvar:slot-count")) say(out, "OKAY2"); else if (c.startsWith("getvar:")) say(out, "FAILunknown variable");
        else if (c.startsWith("download:")) { int n = Integer.parseInt(c.substring(9), 16); say(out, String.format("DATA%08x", n)); data = new byte[n]; int at = 0; if (framed) while (at < n) { int k = (int) in.readLong(); in.readFully(data, at, k); at += k; } else in.readFully(data); say(out, "OKAY"); }
        else if (c.startsWith("flash:")) { if (refuse) { say(out, "FAILFlashing is not allowed in Lock State"); return; } say(out, "INFOwriting"); Thread.sleep(20); flashed.put(c.substring(6), data); say(out, "OKAY"); }
        else say(out, "OKAY");
    }
}
