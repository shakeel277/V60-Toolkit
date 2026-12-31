package dev.lgv60.toolkit.core;

import java.io.*;
import java.nio.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;
import java.util.zip.CRC32;

/** A V60 in EDL mode on the other end of the cable: Sahara first, then LG's loader. Behaves like a USB endpoint, packet by packet. */
class FakeEdl implements UsbPipe, Runnable {
    static final int S = 4096;
    final byte[] loader; final byte[][] luns; final List<String> asked = Collections.synchronizedList(new ArrayList<String>()); final List<String> wrong = Collections.synchronizedList(new ArrayList<String>());
    boolean running, refuse, mute, together, noNum, small; String tail = "", badRead = "", lie = ""; int badLun = -1, cutAt = -1;
    private final BlockingDeque<byte[]> toHost = new LinkedBlockingDeque<byte[]>(); private final PipedInputStream in; private final PipedOutputStream fromHost; volatile boolean open = true; private volatile boolean gone;

    FakeEdl(byte[] loader) throws IOException { this.loader = loader; luns = v60(); in = new PipedInputStream(1 << 21); fromHost = new PipedOutputStream(in); }
    FakeEdl on() { Thread t = new Thread(this, "fake-edl"); t.setDaemon(true); t.start(); return this; }

    // ---- the USB side ----
    public int read(byte[] b, int off, int len, int ms) throws IOException {
        if (!open) return -1;
        byte[] t; try { t = toHost.poll(ms, TimeUnit.MILLISECONDS); } catch (InterruptedException e) { return -1; }
        if (t == null) { if (gone) open = false; return -1; }
        // A transfer that ends inside a packet loses data on a real cable.
        if (len < t.length && len % 512 != 0) { wrong.add("overflow " + len); return -1; }
        int n = Math.min(len, t.length); System.arraycopy(t, 0, b, off, n);
        if (n < t.length) toHost.addFirst(Arrays.copyOfRange(t, n, t.length));
        return n;
    }
    public void write(byte[] b, int off, int len, int ms) throws IOException { if (!open || gone) throw new Fail("E_USB_GONE"); fromHost.write(b, off, len); fromHost.flush(); }
    public int maxPacket() { return 512; }
    public boolean open() { return open; }
    public void close() { open = false; try { fromHost.close(); } catch (IOException e) { } }

    void out(byte[] b) { for (int i = 0; i < b.length; i += 16384) toHost.add(Arrays.copyOfRange(b, i, Math.min(b.length, i + 16384))); if (b.length % 512 == 0) toHost.add(new byte[0]); }
    byte[] in(int n) throws IOException { byte[] b = new byte[n]; Io.readFully(in, b, 0, n); return b; }

    // ---- what is on it ----
    static byte[] lun(int seed, Object... p) {
        int n = 6; for (int i = 1; i < p.length; i += 2) n += (Integer) p[i];
        ByteBuffer b = ByteBuffer.allocate((n + 6) * S).order(ByteOrder.LITTLE_ENDIAN); byte[] a = b.array(); int at = 6;
        for (int i = 0; i * 2 < p.length; i++) {
            int e = 2 * S + i * 128, k = (Integer) p[2 * i + 1]; String name = (String) p[2 * i];
            Arrays.fill(a, e, e + 32, (byte) (seed + i + 1)); b.putLong(e + 32, at); b.putLong(e + 40, at + k - 1); a[e + 54] = (byte) (name.endsWith("_b") ? 0x37 | 4 : 0x3b & ~4);
            for (int c = 0; c < name.length(); c++) b.putChar(e + 56 + 2 * c, name.charAt(c));
            if (!name.equals("fsc")) {
                byte[] d = new byte[k * S]; new Random(seed * 100 + i).nextBytes(d); System.arraycopy(d, 0, a, at * S, d.length);
                // Something that looks like an answer in the middle of the data must not confuse anybody.
                byte[] trap = "<?xml version=\"1.0\" encoding=\"UTF-8\" ?><data><response value=\"NAK\" rawmode=\"false\" /></data>".getBytes(); System.arraycopy(trap, 0, a, at * S + 100, trap.length);
            }
            at += k;
        }
        System.arraycopy("EFI PART".getBytes(), 0, a, S, 8); b.putInt(S + 8, 0x10000); b.putInt(S + 12, 92); b.putLong(S + 24, 1); b.putLong(S + 72, 2); b.putInt(S + 80, 128); b.putInt(S + 84, 128); b.putInt(S + 88, crc(a, 2 * S, 128 * 128)); b.putInt(S + 16, crc(a, S, 92));
        return a;
    }
    static int crc(byte[] b, int o, int n) { CRC32 c = new CRC32(); c.update(b, o, n); return (int) c.getValue(); }
    static byte[][] v60() {
        return new byte[][] {lun(1, "persist", 8, "super", 900, "userdata", 64, "last_parti", 1), lun(2, "xbl_a", 40, "ALIGN_TO_128K_1", 2, "last_parti", 1), lun(3, "xbl_b", 40, "last_parti", 1), lun(4, "cdt", 1, "last_parti", 1),
            lun(5, "abl_a", 256, "abl_b", 256, "boot_a", 300, "boot_b", 300, "ftm", 64, "op_a", 128, "op_b", 128, "modem_a", 700, "modem_b", 700, "sid_a", 2, "sid_b", 2, "last_parti", 1),
            lun(6, "ALIGN_TO_128K_2", 31, "modemst1", 768, "modemst2", 768, "fsg", 768, "fsc", 32, "mdm1m9kefs1", 16, "mdm1m9kefs2", 16, "mdm1m9kefs3", 16, "last_parti", 1)};
    }
    byte[] content(String name, int lun) { ByteBuffer b = ByteBuffer.wrap(luns[lun]).order(ByteOrder.LITTLE_ENDIAN); for (int e = 2 * S; e < 6 * S; e += 128) { StringBuilder n = new StringBuilder(); for (int k = 56; k < 128 && b.getChar(e + k) != 0; k += 2) n.append(b.getChar(e + k)); if (n.toString().equals(name)) return Arrays.copyOfRange(luns[lun], (int) b.getLong(e + 32) * S, (int) (b.getLong(e + 40) + 1) * S); } return null; }

    // ---- what it says ----
    void say(String resp, String... logs) { for (String l : logs) out(("<?xml version=\"1.0\" encoding=\"UTF-8\" ?>\n<data>\n<log value=\"" + l + "\" /></data>").getBytes()); if (resp != null) out(("<?xml version=\"1.0\" encoding=\"UTF-8\" ?>\n<data>\n<response " + resp + " /></data>").getBytes()); }
    byte[] want(long off, int n) throws IOException { out(ByteBuffer.allocate(32).order(ByteOrder.LITTLE_ENDIAN).putInt(0x12).putInt(0x20).putLong(13).putLong(off).putLong(n).array()); return in(n); }
    boolean sahara() throws IOException {
        out(Edl.words(1, 0x30, 2, 1, 1024, 0, 0, 0, 0, 0, 0, 0)); ByteBuffer h = ByteBuffer.wrap(in(0x30)).order(ByteOrder.LITTLE_ENDIAN);
        if (h.getInt(0) != 2 || h.getInt(4) != 0x30 || h.getInt(20) != 0) { wrong.add("hello"); return false; }
        want(0, 64); want(64, 784);
        if (refuse) { out(Edl.words(4, 0x10, 13, 0x1f)); return false; }
        ByteArrayOutputStream got = new ByteArrayOutputStream(); for (int o = 0; o < loader.length; o += 100000) got.write(want(o, 100000));
        byte[] g = got.toByteArray(); if (!Arrays.equals(Arrays.copyOf(g, loader.length), loader)) wrong.add("loader"); for (int i = loader.length; i < g.length; i++) if (g[i] != -1) { wrong.add("padding"); break; }
        out(Edl.words(4, 0x10, 13, 0)); if (!Arrays.equals(in(8), Edl.words(5, 8))) wrong.add("done"); out(Edl.words(6, 0xc, 0)); return true;
    }
    public void run() { try { talk(); } catch (Exception e) { if (!(e instanceof IOException)) wrong.add(e.toString()); } }
    void talk() throws Exception {
        if (mute) return;
        String[] chip = {"Binary build date: Apr 24 2020 @ 16:38:22", noNum ? "nothing" : "Chip serial num: 305419896 (0x12345678)", "Supported Functions (15):", "program", "read", "nop", "End of supported functions 15"};
        if (!running) { if (!sahara()) return; Thread.sleep(30); say(null, chip); }
        for (int tries = 0; ; ) {
            StringBuilder x = new StringBuilder(); while (x.indexOf("</data>") < 0) { int c = in.read(); if (c < 0) return; x.append((char) c); }
            String body = x.substring(x.indexOf("<data>") + 7, x.indexOf("</data>")), name = body.split("\\s")[0]; Map<String, String> at = new HashMap<String, String>(); Matcher m = Pattern.compile("([A-Za-z_0-9]+)=\"([^\"]*)\"").matcher(body); while (m.find()) at.put(m.group(1), m.group(2)); asked.add(name);
            int lun = num(at, "physical_partition_number"), start = num(at, "start_sector"), count = num(at, "num_partition_sectors"); String spot = lun + ":" + start;
            if (name.equals("nop")) say("value=\"ACK\" rawmode=\"false\"", chip);
            else if (name.equals("configure")) {
                if (small && ++tries == 1) { say("value=\"NAK\" rawmode=\"false\" MemoryName=\"ufs\" MaxPayloadSizeToTargetInBytes=\"524288\""); continue; }
                if (small && !"524288".equals(at.get("MaxPayloadSizeToTargetInBytes"))) wrong.add("size ignored");
                say("value=\"ACK\" rawmode=\"false\" MinVersionSupported=\"1\" Version=\"1\" MaxPayloadSizeToTargetInBytes=\"1048576\"", "Calling handler for configure");
            } else if (name.equals("getstorageinfo")) say("value=\"ACK\" rawmode=\"false\"", "Device Serial Number: 0xabcdef01", "{&quot;storage_info&quot;: {&quot;total_blocks&quot;:31240192, &quot;block_size&quot;:4096, &quot;num_physical&quot;:" + luns.length + ", &quot;serial_num&quot;:1, &quot;mem_type&quot;:&quot;UFS&quot;}}");
            else if (name.equals("read")) {
                if (lun >= luns.length || lun == badLun || spot.equals(badRead) || (start + count) * S > luns[lun].length) { say("value=\"NAK\" rawmode=\"false\"", "Failed to open the UFS Device slot 0 partition " + lun); continue; }
                byte[] d = Arrays.copyOfRange(luns[lun], start * S, (start + count) * S), head = ("<?xml version=\"1.0\" encoding=\"UTF-8\" ?>\n<data>\n<response value=\"ACK\" rawmode=\"true\" /></data>" + tail).getBytes();
                if (cutAt >= 0 && count > 100) { out(head); out(Arrays.copyOf(d, cutAt)); gone = true; return; }
                if (together) { byte[] end = "<?xml version=\"1.0\" encoding=\"UTF-8\" ?>\n<data>\n<response value=\"ACK\" rawmode=\"false\" /></data>".getBytes(); ByteArrayOutputStream o = new ByteArrayOutputStream(); o.write(head); o.write(d); o.write(end); out(o.toByteArray()); continue; }
                out(head); out(d); say("value=\"ACK\" rawmode=\"false\"");
            } else if (name.equals("getsha256digest")) {
                java.security.MessageDigest h = Io.sha(); h.update(luns[lun], start * S, count * S); byte[] d = h.digest(); if (spot.equals(lie)) d[0]++; say("value=\"ACK\" rawmode=\"false\"", "Digest " + Io.hex(d).toUpperCase());
            } else if (name.equals("power")) { say("value=\"ACK\" rawmode=\"false\"", "Will issue reset/power off 1 useconds"); gone = true; return; }
            else { wrong.add("must never be sent: " + body); say("value=\"NAK\" rawmode=\"false\""); }
        }
    }
    static int num(Map<String, String> m, String k) { return m.get(k) == null ? 0 : Integer.parseInt(m.get(k)); }
}
