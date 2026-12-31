package dev.lgv60.toolkit.core;

import java.io.IOException;

/** The computer side of fastboot, for the bootloader and for FastbootD. */
public final class Fastboot {
    private final UsbPipe pipe;
    private final Job job;

    public Fastboot(UsbPipe pipe, Job job) { this.pipe = pipe; this.job = job; }

    public boolean alive() { return pipe.open(); }
    public void close() { pipe.close(); }

    private String answer(int timeoutMs, String want) throws IOException { return answer(timeoutMs, want, null); }

    private String answer(int timeoutMs, String want, java.util.List<String> into) throws IOException {
        byte[] b = new byte[Math.max(512, pipe.maxPacket())];
        long end = System.currentTimeMillis() + timeoutMs;
        while (true) {
            int n = pipe.read(b, 0, b.length, 1000);
            if (n < 0) {
                if (!pipe.open()) throw new Fail("E_USB_GONE");
                if (System.currentTimeMillis() > end) throw new Fail("E_FASTBOOT_NO_ANSWER");
                continue;
            }
            if (n < 4) continue;
            String s = new String(b, 0, n, "UTF-8"), k = s.substring(0, 4), v = s.substring(4).replace("\0", "");
            if (k.equals("INFO") || k.equals("TEXT")) { end = System.currentTimeMillis() + timeoutMs; if (into != null) into.add(v.trim()); else if (job != null) job.emit("line", "text", v.trim()); continue; }
            if (k.equals("FAIL")) throw new Fail("E_FASTBOOT_REFUSED", v.trim());
            if (k.equals(want)) return v.trim();
            throw new Fail("E_FASTBOOT_REFUSED", s.trim());
        }
    }

    public synchronized String command(String c, int timeoutMs) throws IOException {
        byte[] d = c.getBytes("UTF-8");
        pipe.write(d, 0, d.length, 5000);
        return answer(timeoutMs, "OKAY");
    }

    /** Every line the phone answers with, its last word included. */
    public synchronized java.util.List<String> lines(String c, int timeoutMs) throws IOException {
        byte[] d = c.getBytes("UTF-8");
        java.util.List<String> l = new java.util.ArrayList<String>();
        pipe.write(d, 0, d.length, 5000);
        String last = answer(timeoutMs, "OKAY", l);
        if (!last.isEmpty()) l.add(last);
        return l;
    }

    /** FastbootD can change the system partitions; the bootloader cannot. */
    public boolean userspace() throws IOException { return var("is-userspace").equals("yes"); }

    /** The biggest download the phone takes, or limit when it does not say. */
    long max(long limit) throws IOException {
        String m = var("max-download-size");
        try { long n = m.isEmpty() ? limit : Long.decode(m.trim()); return n < 1 << 20 ? 1 << 20 : Math.min(limit, n); } catch (NumberFormatException e) { return limit; }
    }

    // A transfer that is not a multiple of the packet size tells the phone that the data is over, so bytes are collected first.
    private final byte[] full = new byte[1 << 20];
    private int held;

    synchronized void begin(long size) throws IOException {
        byte[] d = String.format("download:%08x", size).getBytes("UTF-8");
        pipe.write(d, 0, d.length, 5000);
        long ready;
        try { ready = Long.parseLong(answer(20000, "DATA"), 16); } catch (NumberFormatException e) { throw new Fail("E_FASTBOOT_REFUSED"); }
        if (ready != size) throw new Fail("E_FASTBOOT_REFUSED");
        held = 0;
    }
    synchronized void put(byte[] b, int off, int len) throws IOException {
        while (len > 0) {
            int n = Math.min(len, full.length - held);
            System.arraycopy(b, off, full, held, n);
            held += n;
            off += n;
            len -= n;
            if (held == full.length) { pipe.write(full, 0, held, 30000); held = 0; }
        }
    }
    synchronized void end() throws IOException { if (held > 0) pipe.write(full, 0, held, 30000); held = 0; answer(60000, "OKAY"); }

    /** Empty when the bootloader does not know the variable. */
    public String var(String name) throws IOException {
        try { return command("getvar:" + name, 5000); } catch (Fail f) { if (f.code.equals("E_FASTBOOT_REFUSED")) return ""; throw f; }
    }

    /** What a typed erase may empty. Nothing here holds the identity of the phone or its bootloader. */
    private static final java.util.List<String> ERASE = java.util.Arrays.asList("boot", "init_boot", "vendor_boot", "recovery", "dtbo", "vbmeta", "vbmeta_system", "cache", "misc", "system", "system_ext", "product", "vendor", "odm");

    /** The full name of a typed partition: boot becomes boot_b when slot B is the one in use. slot is empty, a, b, other or all. */
    public java.util.List<String> place(String name, String slot) throws IOException {
        if (!name.matches("[A-Za-z0-9_-]{1,40}")) throw new Fail("E_NOT_FOUND", name);
        Part p = new Part(name, "", "", -1, 0);
        if (Loader.ownOnly(p) || Loader.ownOnly(new Part(p.base(), "", "", -1, 0))) throw new Fail("E_OWN_ONLY", name);
        if (Loader.never(p)) throw new Fail("E_NOT_ALLOWED", name);
        if (!p.base().equals(name) || !var("has-slot:" + name).equals("yes")) return java.util.Collections.singletonList(name);
        String now = var("current-slot").replace("_", "");
        if (slot.equals("all")) return java.util.Arrays.asList(name + "_a", name + "_b");
        if (slot.equals("a") || slot.equals("b")) return java.util.Collections.singletonList(name + "_" + slot);
        if (!now.equals("a") && !now.equals("b")) return java.util.Collections.singletonList(name);
        return java.util.Collections.singletonList(name + "_" + (slot.equals("other") ? now.equals("a") ? "b" : "a" : now));
    }

    public java.util.List<String> erase(String part) throws IOException {
        if (!ERASE.contains(new Part(part, "", "", -1, 0).base())) throw new Fail("E_ERASE", part);
        return lines("erase:" + part, 300000);
    }

    /** Whether the app can tell that this image belongs into this partition. An image that surely belongs elsewhere is refused. */
    public static boolean sure(String part, Src src) throws IOException {
        Part p = new Part(part, "", "", -1, 0);
        String b = p.base();
        if (!Rom.group(b).equals("own")) { FastRom.fits(b, Rom.file(b, src)); return true; }
        if (src.size <= 0 || !FileKind.magic(Rom.file(b, src).head()).equals(FileKind.UNKNOWN)) throw new Fail("E_WRONG_IMAGE", part);
        FileKind k = FileKind.of(src);
        if (k.kind.equals(FileKind.ROM) || k.kind.equals(FileKind.KERNEL_ZIP) || k.kind.equals(FileKind.MODULE) || k.kind.equals(FileKind.ZIP)) throw new Fail("E_WRONG_IMAGE", part);
        return false;
    }

    /** Starts a boot or recovery image once, without writing it. */
    public void boot(Src src) throws IOException {
        Img i = Rom.file("boot", src);
        FastRom.fits("boot", i);
        if (i.size > max(1L << 32)) throw new Fail("E_TOO_BIG", src.name);
        job.emit("phase", "phase", "boot", "name", src.name);
        java.io.InputStream in = i.open();
        try {
            begin(i.size);
            byte[] b = new byte[1 << 18];
            long at = 0;
            int n;
            while (at < i.size && (n = in.read(b, 0, (int) Math.min(b.length, i.size - at))) > 0) { put(b, 0, n); at += n; job.emit("bytes", "name", src.name, "dev", "", "done", at, "size", i.size, "all", at, "total", i.size); }
            if (at != i.size) throw new Fail("E_READ", src.name);
            end();
        } finally { in.close(); }
        command("boot", 60000);
    }

    /** Flashes one picked image. part is a full name such as boot_a. */
    public void flash(String part, Src src) throws IOException { flash(part, src, false, false); }

    /** any: firmware too, as typed by somebody who knows its name. noVerity: the two switches fastboot has for vbmeta. */
    public void flash(String part, Src src, boolean any, boolean noVerity) throws IOException {
        Part p = new Part(part, "", "", -1, Long.MAX_VALUE);
        Img i = Rom.file(p.base(), src);
        if (any) { if (Loader.ownOnly(p) || Loader.never(p)) throw new Fail("E_NOT_ALLOWED", part); sure(part, src); } else FastRom.fits(p.base(), i);
        if (Rom.SYSTEM.contains(p.base()) && !userspace()) throw new Fail("E_NEED_FASTBOOTD", part);
        Img.Count c = new Img.Count(job, i.weight() * 2);
        c.next(src.name, i.weight() * 2);
        job.emit("phase", "phase", "look", "name", part);
        i.check(c);
        FastRom.room(this, part, i.size);
        job.check();
        job.lock(true);
        try { FastRom.write(this, part, i, noVerity, max(FastRom.PIECE), c, job); } finally { job.lock(false); }
        job.emit("written", "name", part);
    }

    public void reboot(String to) throws IOException {
        command(to.isEmpty() ? "reboot" : "reboot-" + to, 10000);
    }
}
