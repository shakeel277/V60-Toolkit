package dev.lgv60.toolkit.core;

import java.io.*;
import java.nio.*;
import java.util.*;

/** FastbootD of an unlocked V60: slots, system partitions that change size, a full super, and the way a USB gadget reads a download. */
class FakeFastbootd implements UsbPipe {
    final Map<String, byte[]> parts = new TreeMap<String, byte[]>(); final Set<String> logical = new TreeSet<String>(), grouped = new HashSet<String>(); final List<String> log = new ArrayList<String>(), wrong = new ArrayList<String>(), wiped = new ArrayList<String>();
    long superSize = 24 << 20, group = 1L << 40; int max = 1 << 20; String slot = "a", active = "a", product = "timelm", unlocked = "yes", snap = "none", dieAt = ""; boolean userspace = true, open = true; File dump;
    private final Deque<byte[]> out = new ArrayDeque<byte[]>(); private byte[] down; private int got, want = -1;

    FakeFastbootd() {
        for (String s : new String[] {"_a", "_b"}) { for (Object[] p : new Object[][] {{"boot", 1 << 21}, {"dtbo", 1 << 20}, {"vbmeta", 65536}, {"abl", 1 << 20}}) parts.put(p[0] + s, new byte[(Integer) p[1]]); }
        for (String n : new String[] {"system", "system_ext", "vendor", "odm"}) { logical.add(n + "_a"); grouped.add(n + "_a"); parts.put(n + "_a", Tests.rnd(1 << 20, n.hashCode())); logical.add(n + "_b"); grouped.add(n + "_b"); parts.put(n + "_b", new byte[0]); }
        parts.put("userdata", new byte[4096]); parts.put("metadata", new byte[4096]);
    }
    void say(String s) { out.add(s.getBytes()); }
    long used(String but) { long n = 0; for (String l : logical) if (!l.equals(but)) n += parts.get(l).length; return n; }
    long inGroup(String but) { long n = 0; for (String l : grouped) if (!l.equals(but) && l.endsWith(but.substring(but.length() - 2))) n += parts.get(l).length; return n; }

    public int read(byte[] b, int off, int len, int t) { byte[] x = out.poll(); if (x == null) return -1; System.arraycopy(x, 0, b, off, x.length); return x.length; }
    public void write(byte[] b, int off, int len, int t) throws IOException {
        if (!open) throw new Fail("E_USB_GONE");
        if (want >= 0) {
            System.arraycopy(b, off, down, got, len); got += len;
            // A gadget takes a packet that is not full for the end of the download.
            if (got < want && len % 512 != 0) wrong.add("short packet after " + got);
            if (got >= want) { want = -1; say("OKAY"); }
            return;
        }
        one(new String(b, off, len));
    }
    public int maxPacket() { return 512; }
    public boolean open() { return open; }
    public void close() { open = false; }

    void one(String c) throws IOException {
        log.add(c); String[] a = c.split(":");
        if (!dieAt.isEmpty() && c.startsWith(dieAt)) { open = false; return; }
        if (a[0].equals("getvar")) {
            String k = a[1], p = a.length > 2 ? a[2] : "";
            if (!userspace && (k.equals("is-userspace") || k.equals("is-logical") || k.equals("all"))) { say("FAILunknown"); return; }
            if (k.equals("all")) { say("INFOproduct:" + product); say("INFOversion-bootloader:x:y"); for (String n : parts.keySet()) { say("INFOis-logical:" + n + ":" + (logical.contains(n) ? "yes" : "no")); say("INFOpartition-size:" + n + ":" + String.format("0x%X", parts.get(n).length)); } say("OKAY"); return; }
            String v = k.equals("is-userspace") ? "yes" : k.equals("unlocked") ? unlocked : k.equals("product") ? product : k.equals("current-slot") ? slot : k.equals("snapshot-update-status") ? snap : k.equals("super-partition-name") ? "super" : k.equals("max-download-size") ? String.format("0x%X", max)
                : k.equals("partition-size") ? p.equals("super") ? "0x" + Long.toHexString(superSize) : parts.containsKey(p) ? "0x" + Integer.toHexString(parts.get(p).length) : null : k.equals("is-logical") ? !parts.containsKey(p) ? null : logical.contains(p) ? "yes" : "no" : null;
            say(v == null ? "FAILUnknown variable" : "OKAY" + v);
        } else if (a[0].equals("download")) { want = Integer.parseInt(a[1], 16); if (want > max) { want = -1; say("FAILtoo big"); return; } got = 0; down = new byte[want]; say(String.format("DATA%08x", want)); }
        else if (a[0].equals("resize-logical-partition") || a[0].equals("create-logical-partition")) {
            boolean make = a[0].startsWith("create"); int n = Integer.parseInt(a[2]);
            if (make == parts.containsKey(a[1])) { say("FAILPartition " + (make ? "already exists" : "does not exist")); return; }
            if (used(a[1]) + n > superSize || !make && grouped.contains(a[1]) && inGroup(a[1]) + n > group) { say("FAILNot enough space to resize partition"); return; }
            logical.add(a[1]); parts.put(a[1], Tests.rnd(n, 5)); say("OKAY");
        } else if (a[0].equals("delete-logical-partition")) { logical.remove(a[1]); grouped.remove(a[1]); parts.remove(a[1]); say("OKAY"); }
        else if (a[0].equals("flash")) {
            byte[] p = parts.get(a[1]); if (p == null) { say("FAILNo such file or directory"); return; }
            if (ByteBuffer.wrap(down).order(ByteOrder.LITTLE_ENDIAN).getInt(0) == 0xed26ff3a) { if (dump != null) { FileOutputStream o = new FileOutputStream(new File(dump, a[1] + "." + String.format("%03d", log.size()))); o.write(down); o.close(); } sparse(p); } else { if (down.length > p.length) { say("FAILFile too large"); return; } System.arraycopy(down, 0, p, 0, down.length); }
            say("INFOWriting '" + a[1] + "'"); say("OKAY");
        } else if (a[0].equals("erase")) { wiped.add(a[1]); say("OKAY"); }
        else if (a[0].equals("set_active")) { active = a[1]; say("OKAY"); }
        else say("OKAY");
    }
    void sparse(byte[] p) {
        ByteBuffer b = ByteBuffer.wrap(down).order(ByteOrder.LITTLE_ENDIAN); int total = b.getInt(16), chunks = b.getInt(20), at = 0, x = 28; if ((long) total * 4096 != p.length && !logicalFits(total, p)) wrong.add("size " + total);
        for (int i = 0; i < chunks; i++) { int t = b.getShort(x) & 0xffff, n = b.getInt(x + 4), s = b.getInt(x + 8); if (t == 0xcac1) { if (s != 12 + n * 4096) wrong.add("raw chunk"); System.arraycopy(down, x + 12, p, at, Math.min(n * 4096, p.length - at)); } else if (t == 0xcac2) { for (int k = 0; k < n * 4096; k++) p[at + k] = down[x + 12 + (k & 3)]; } else if (t != 0xcac3) wrong.add("chunk " + t); x += s; at += n * 4096; }
        if (x != down.length || at != total * 4096) wrong.add("sparse length " + x + " " + down.length);
    }
    boolean logicalFits(int total, byte[] p) { return total * 4096L <= (p.length + 4095) / 4096 * 4096L; }
}
