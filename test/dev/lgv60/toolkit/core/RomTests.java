package dev.lgv60.toolkit.core;

import java.io.*;
import java.nio.ByteBuffer;
import java.util.*;
import java.util.zip.*;

/** Whole ROMs: reading them, taking images out, and flashing them through FastbootD. */
class RomTests extends Tests {
    // ---- a ROM the way update_engine's own generator writes it ----
    static class Buf extends ByteArrayOutputStream {
        Buf v(long n) { do { int b = (int) (n & 127); n >>>= 7; write(n != 0 ? b | 128 : b); } while (n != 0); return this; }
        Buf num(int f, long n) { return v(f << 3).v(n); }
        Buf bytes(int f, byte[] b) { v(f << 3 | 2).v(b.length); write(b, 0, b.length); return this; }
    }
    static byte[] tool(String cmd, byte[] in) throws Exception { final Process p = new ProcessBuilder(cmd, "-c").redirectError(ProcessBuilder.Redirect.INHERIT).start(); final byte[] d = in; Thread t = new Thread() { public void run() { try { OutputStream o = p.getOutputStream(); o.write(d); o.close(); } catch (IOException e) { } } }; t.start(); byte[] r = Io.readAll(p.getInputStream()); t.join(); return r; }
    static byte[] sha(byte[] b) { return Io.sha().digest(b); }
    static final int OP = 1 << 18;
    static byte[] payload(Map<String, byte[]> parts, int minor, int badOp) throws Exception {
        Buf man = new Buf(); ByteArrayOutputStream data = new ByteArrayOutputStream(); int k = 0; man.num(3, 4096); if (minor != 0) man.num(12, minor);
        for (Map.Entry<String, byte[]> e : parts.entrySet()) {
            Buf p = new Buf(); byte[] all = e.getValue(); p.bytes(1, e.getKey().getBytes()); p.bytes(7, new Buf().num(1, all.length).bytes(2, sha(all)).toByteArray()); List<byte[]> ops = new ArrayList<byte[]>();
            for (int at = 0; at < all.length; at += OP, k++) {
                byte[] raw = Arrays.copyOfRange(all, at, Math.min(all.length, at + OP)); boolean zero = true; for (byte b : raw) if (b != 0) { zero = false; break; }
                int type = zero ? 6 : new int[] {8, 1, 0}[k % 3]; byte[] d = type == 8 ? tool("xz", raw) : type == 1 ? tool("bzip2", raw) : raw; Buf o = new Buf(); o.num(1, type);
                if (!zero) { o.num(2, data.size()).num(3, d.length); byte[] h = sha(d); if (k == badOp) h[3] ^= 1; o.bytes(8, h); data.write(d); }
                o.bytes(6, new Buf().num(1, at / 4096).num(2, (raw.length + 4095) / 4096).toByteArray()); ops.add(o.toByteArray());
            }
            for (int i = ops.size() - 1; i >= 0; i--) p.bytes(8, ops.get(i)); man.bytes(13, p.toByteArray());
        }
        byte[] m = man.toByteArray(); ByteBuffer h = ByteBuffer.allocate(24); h.put("CrAU".getBytes()).putLong(2).putLong(m.length).putInt(7); ByteArrayOutputStream r = new ByteArrayOutputStream(); r.write(h.array()); r.write(m); r.write(new byte[7]); r.write(data.toByteArray()); r.write(new byte[33]); return r.toByteArray();
    }
    static File zip(String name, Object... e) throws IOException {
        File f = new File(root, name); ZipOutputStream z = new ZipOutputStream(new FileOutputStream(f));
        for (int i = 0; i < e.length; i += 2) { byte[] b = e[i + 1] instanceof String ? ((String) e[i + 1]).getBytes() : (byte[]) e[i + 1]; ZipEntry x = new ZipEntry((String) e[i]); if (x.getName().endsWith(".bin")) { x.setMethod(ZipEntry.STORED); x.setSize(b.length); CRC32 c = new CRC32(); c.update(b); x.setCrc(c.getValue()); } z.putNextEntry(x); z.write(b); z.closeEntry(); }
        z.close(); return f;
    }
    /** A file system: text that packs well, noise that does not, and long empty stretches. */
    static byte[] fs(int n, int seed) { byte[] b = new byte[n]; Random r = new Random(seed); for (int i = 0; i < n; i += 65536) { int kind = i == 0 ? 1 : r.nextInt(3); if (kind == 1) for (int k = i; k < Math.min(n, i + 65536); k++) b[k] = (byte) (r.nextInt(100) < 80 ? 'a' : r.nextInt(5) + 'k'); else if (kind == 2) { byte[] x = new byte[Math.min(65536, n - i)]; r.nextBytes(x); System.arraycopy(x, 0, b, i, x.length); } } Arrays.fill(b, n / 2, Math.min(n, n / 2 + 700000), (byte) 0); b[1080] = 0x53; b[1081] = (byte) 0xef; return b; }
    static byte[] vbmeta() { byte[] b = new byte[8192]; System.arraycopy("AVB0".getBytes(), 0, b, 0, 4); b[300] = 9; return b; }
    static byte[] dtbo() { byte[] b = rnd(20480, 4); b[0] = (byte) 0xd7; b[1] = (byte) 0xb7; b[2] = (byte) 0xab; b[3] = 0x1e; return b; }
    static Map<String, byte[]> content() { Map<String, byte[]> m = new LinkedHashMap<String, byte[]>(); m.put("abl", rnd(8192, 1)); m.put("boot", boot(1 << 20, 2)); m.put("dtbo", dtbo()); m.put("product", fs(1500 * 1024, 7)); m.put("system", fs(5 << 20, 8)); m.put("system_ext", fs(1 << 20, 9)); m.put("vbmeta", vbmeta()); m.put("vendor", fs((3 << 20) + 4096, 10)); return m; }
    static final String META = "ota-type=AB\npre-device=timelm\npost-build=lge/timelm/timelm:16/BP2A/1:user/release-keys\n";
    static FastRom.Want want(String... n) { FastRom.Want w = new FastRom.Want(); w.images.addAll(Arrays.asList(n)); return w; }
    static final String[] ROM = {"boot", "dtbo", "product", "system", "system_ext", "vbmeta", "vendor"};
    static boolean starts(byte[] big, byte[] small) { return Arrays.equals(Arrays.copyOf(big, small.length), small); }

    static void run() throws Exception {
        System.out.println("ROM packages: bzip2, sparse images, payload.bin");
        for (int[] c : new int[][] {{0, 1}, {1, 2}, {5, 3}, {70000, 4}, {2500000, 5}}) { byte[] d = c[0] == 5 ? "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaab".getBytes() : fsOr(c[0], c[1]); if (!Arrays.equals(Io.readAll(new Bz2(new ByteArrayInputStream(tool("bzip2", d)))), d)) throw new AssertionError("bzip2 " + c[0]); }
        byte[] runs = new byte[1000000]; for (int i = 0; i < runs.length; i++) runs[i] = (byte) (i / 7 % 3 + (i % 1000 < 300 ? 0 : i % 5)); ok(Arrays.equals(Io.readAll(new Bz2(new ByteArrayInputStream(tool("bzip2", runs)))), runs), "bzip2 unpacks what the real tool packed, runs and several blocks included");
        final byte[] broken = tool("bzip2", runs); broken[broken.length / 2] ^= 4; fails("E_ROM_DAMAGED", "a damaged one is noticed", new Run() { public void go() throws Exception { Io.readAll(new Bz2(new ByteArrayInputStream(broken))); } });

        final Map<String, byte[]> m = content(); final File rom = zip("rom.zip", "META-INF/com/android/metadata", META, "payload.bin", payload(m, 0, -1), "care_map.pb", "x");
        final Src s = Src.of(rom); final FileKind k = FileKind.of(s); ok(k.kind.equals("rom") && k.pieces && k.whole && k.devices.equals("timelm"), "a ROM with payload.bin is recognised"); final Rom r = Rom.of(s);
        ok(r.images.size() == 8 && r.json().getJSONArray("images").getJSONObject(0).getString("group").equals("own") && r.find("system").size == 5 << 20, "its partitions are listed: " + r.json().getJSONArray("images").length());
        File d = new File(root, "out"); d.mkdirs(); boolean good = true; for (Img i : r.images) { Img.Count c = new Img.Count(new J(), i.weight() + i.size); i.check(c); File f = new File(d, i.name + ".img"); i.save(f, c); good &= Arrays.equals(get(f), m.get(i.name)); } ok(good, "every image comes out byte for byte, whatever it was packed with");
        File bare = new File(root, "payload.bin"); bin(bare, payload(m, 0, -1)); ok(Rom.of(Src.of(bare)).images.size() == 8 && FileKind.of(Src.of(bare)).kind.equals("payload"), "a payload.bin on its own works too");
        final File dam = zip("dam.zip", "payload.bin", payload(m, 0, 7)); fails("E_ROM_DAMAGED", "a damaged piece is noticed", new Run() { public void go() throws Exception { for (Img i : Rom.of(Src.of(dam)).images) i.check(new Img.Count(new J(), 1)); } });
        final File delta = zip("delta.zip", "payload.bin", payload(m, 9, -1)); fails("E_ROM_DELTA", "an incremental update is refused", new Run() { public void go() throws Exception { Rom.of(Src.of(delta)); } });
        final byte[] cut = Arrays.copyOf(payload(m, 0, -1), 300); fails("E_ROM_DAMAGED", "a cut payload.bin is refused", new Run() { public void go() throws Exception { File f = new File(root, "cut.bin"); bin(f, cut); Rom.of(Src.of(f)); } });

        System.out.println("ROM packages: flashing through FastbootD");
        final FakeFastbootd f = new FakeFastbootd(); f.dump = new File(root, "pieces"); f.dump.mkdirs(); J j = new J(); byte[] old = f.parts.get("abl_a").clone(), other = f.parts.get("boot_b").clone(); String sl = FastRom.flash(new Fastboot(f, j), r, k, want(ROM), j);
        good = sl.equals("_a"); for (String n : ROM) good &= starts(f.parts.get(n + "_a"), m.get(n)); ok(good && f.wrong.isEmpty(), "all seven images arrive byte for byte on slot a, product made new " + f.wrong);
        ok(f.parts.get("system_a").length == 5 << 20 && Arrays.equals(f.parts.get("abl_a"), old) && Arrays.equals(f.parts.get("boot_b"), other) && f.wiped.isEmpty(), "firmware, the other slot and the data stay as they were");
        ok(f.log.indexOf("flash:vbmeta_a") > f.log.indexOf("flash:boot_a") && f.log.indexOf("flash:boot_a") > f.log.lastIndexOf("flash:vendor_a") && f.log.get(f.log.size() - 1).equals("set_active:a"), "system first, vbmeta last, then the slot is set");
        if (new File("/usr/bin/simg2img").exists() || new File("/bin/simg2img").exists()) { List<String> c = new ArrayList<String>(); c.add("simg2img"); File[] p = f.dump.listFiles(); Arrays.sort(p); int n = 0; for (File x : p) if (x.getName().startsWith("system_a.")) { c.add(x.getPath()); n++; } c.add(root + "/system.google"); Process x = new ProcessBuilder(c).inheritIO().start(); ok(x.waitFor() == 0 && n > 2 && Arrays.equals(get(new File(root, "system.google")), m.get("system")), "Google's simg2img puts the " + n + " pieces together to the same system"); }
        FakeFastbootd g = new FakeFastbootd(); g.group = 7 << 20; FastRom.Want w = want(ROM); w.otherSlot = true; w.wipe = true; w.noVerity = true; sl = FastRom.flash(new Fastboot(g, j), r, k, w, j); byte[] vb = m.get("vbmeta").clone(); vb[123] |= 3;
        good = sl.equals("_b") && g.active.equals("b"); for (String n : ROM) good &= starts(g.parts.get(n + "_b"), n.equals("vbmeta") ? vb : m.get(n)); ok(good && g.wrong.isEmpty() && g.wiped.toString().equals("[userdata, metadata]"), "other slot, clean start and verity off, although the old group was too small for the new ROM");

        final J none = new J(); Object[][] no = {{"E_BOOT_LOCKED", "a locked phone"}, {"E_ROM_DEVICE", "another model"}, {"E_MERGE", "an update that is not finished"}, {"E_SUPER_SPACE", "too little room"}, {"E_NEED_FASTBOOTD", "the bootloader instead of FastbootD"}, {"E_TOO_BIG", "a boot partition that is too small"}, {"E_NOT_FOUND", "a partition the phone does not have"}};
        for (int i = 0; i < no.length; i++) { final FakeFastbootd x = new FakeFastbootd(); if (i == 0) x.unlocked = "no"; if (i == 1) x.product = "judyln"; if (i == 2) x.snap = "merging"; if (i == 3) x.superSize = 17 << 20; if (i == 4) x.userspace = false; if (i == 5) x.parts.put("boot_a", new byte[65536]); if (i == 6) x.parts.remove("dtbo_a");
            fails((String) no[i][0], no[i][1] + " is refused", new Run() { public void go() throws Exception { FastRom.flash(new Fastboot(x, none), r, k, want(ROM), none); } }); for (String l : x.log) if (!l.startsWith("getvar:")) throw new AssertionError("written before the check: " + l); }
        ok(true, "and in all these cases nothing at all was sent to be written"); final FakeFastbootd y = new FakeFastbootd(); fails("E_ROM_DAMAGED", "a damaged ROM stops before the first write", new Run() { public void go() throws Exception { FastRom.flash(new Fastboot(y, none), Rom.of(Src.of(dam)), k, want(ROM), none); } }); for (String l : y.log) if (!l.startsWith("getvar:")) throw new AssertionError(l);
        final FakeFastbootd z = new FakeFastbootd(); z.dieAt = "flash:system_ext"; fails("E_USB_GONE", "cable out in the middle", new Run() { public void go() throws Exception { FastRom.flash(new Fastboot(z, none), r, k, want(ROM), none); } }); final FakeFastbootd again = new FakeFastbootd(); again.parts.putAll(z.parts); again.logical.addAll(z.logical); FastRom.flash(new Fastboot(again, none), r, k, want(ROM), none); ok(starts(again.parts.get("vendor_a"), m.get("vendor")), "and flashing again repairs it");
        final J stop = new J(); stop.cancel(); final FakeFastbootd st = new FakeFastbootd(); fails("E_CANCELLED", "stop before writing", new Run() { public void go() throws Exception { FastRom.flash(new Fastboot(st, none), r, k, want(ROM), stop); } });

        System.out.println("ROM packages: ZIP with images, single and sparse images");
        File raw = new File(root, "sys.raw"), sp = new File(root, "sys.simg"); byte[] sys = m.get("system"); bin(raw, sys); byte[] simg;
        if (new ProcessBuilder("sh", "-c", "command -v img2simg").start().waitFor() == 0) { new ProcessBuilder("img2simg", raw.getPath(), sp.getPath()).inheritIO().start().waitFor(); simg = get(sp); } else simg = sys;
        final File im = zip("images.zip", "rom/images/system.img", simg, "rom/images/boot_a.img", m.get("boot"), "rom/images/vbmeta.img", m.get("vbmeta"), "rom/images/xbl.img", "x", "flash_all.bat", "x"); final FileKind ik = FileKind.of(Src.of(im)); ok(ik.kind.equals("images") && ik.whole && Rom.of(Src.of(im)).images.size() == 3, "a ZIP with images is recognised, firmware left out");
        FakeFastbootd q = new FakeFastbootd(); FastRom.flash(new Fastboot(q, none), Rom.of(Src.of(im)), ik, want("boot", "system", "vbmeta"), none); ok(starts(q.parts.get("system_a"), sys) && starts(q.parts.get("boot_a"), m.get("boot")) && q.wrong.isEmpty(), "Google's sparse system image arrives unpacked and complete " + q.wrong);
        FileKind rec = FileKind.of(Src.of(zip("rec.zip", "META-INF/com/google/android/update-binary", "x", "boot.img", m.get("boot"), "system.new.dat.br", "x", "system.transfer.list", "x"))); ok(rec.kind.equals("rom") && rec.pieces && !rec.whole, "a ROM made for recovery: images can be taken out, but it is not flashed piece by piece");
        final FakeFastbootd one = new FakeFastbootd(); new Fastboot(one, none).flash("system_a", new Src(sp.exists() ? sp.getName() : raw.getName(), new FileInputStream(sp.exists() ? sp : raw), null)); ok(starts(one.parts.get("system_a"), sys) && one.wrong.isEmpty(), "one picked system image, resized and written in pieces"); new Fastboot(one, none).flash("boot_b", Src.of(file("b.img", m.get("boot")))); ok(starts(one.parts.get("boot_b"), m.get("boot")), "one picked boot image");
        fails("E_WRONG_IMAGE", "a wrong image is refused", new Run() { public void go() throws Exception { new Fastboot(one, none).flash("dtbo_a", Src.of(file("b.img", m.get("boot")))); } }); fails("E_NOT_ALLOWED", "firmware is never written", new Run() { public void go() throws Exception { new Fastboot(one, none).flash("abl_a", Src.of(file("b.img", m.get("boot")))); } });
        final FakeFastbootd bl = new FakeFastbootd(); bl.userspace = false; fails("E_NEED_FASTBOOTD", "system needs FastbootD", new Run() { public void go() throws Exception { new Fastboot(bl, none).flash("system_a", Src.of(new File(root, "sys.raw"))); } }); odd();
    }
    static byte[] fsOr(int n, int seed) { return n < 4096 ? rnd(n, seed) : fs(n, seed); }
    static File file(String n, byte[] b) throws IOException { File f = new File(root, n); bin(f, b); return f; }
    /** An image whose size is not a whole number of blocks, too big for one download. */
    static void odd() throws Exception { FakeFastbootd f = new FakeFastbootd(); byte[] b = boot((1 << 20) + 5001, 3); J j = new J(); new Fastboot(f, j).flash("boot_a", Src.of(file("odd.img", b))); ok(starts(f.parts.get("boot_a"), b) && f.wrong.isEmpty(), "a big image that ends in the middle of a block"); }
}
