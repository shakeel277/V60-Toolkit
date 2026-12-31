package dev.lgv60.toolkit.core;

import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Flashes a whole ROM from this phone to the one on the cable, through FastbootD. Everything that can be known beforehand is
 * checked before the first byte is written: the file, the phone, its lock, its slots and the room it has.
 */
public final class FastRom {
    /** Sent in pieces of 128 MB, small enough for every phone and big enough to be quick. */
    static final long PIECE = 128L << 20;
    private static final long MB = 1 << 20;
    private FastRom() {}

    /** What the person chose. */
    public static final class Want {
        public final List<String> images = new ArrayList<String>();
        /** Write the slot the phone starts from now, or the other one. */
        public boolean otherSlot;
        public boolean wipe;
        public boolean noVerity;
    }

    /** Refuses an image that is not what its partition needs. */
    static void fits(String base, Img i) throws IOException {
        if (Rom.group(base).equals("own")) throw new Fail("E_NOT_ALLOWED", base);
        String is = FileKind.magic(i.head()), want = FileKind.wanted(new Part(base, "", "", -1, 0));
        if (base.equals("vendor_kernel_boot")) want = FileKind.VENDOR_BOOT;
        if (Rom.SYSTEM.contains(base)) want = FileKind.FS;
        if (!is.equals(want)) throw new Fail("E_WRONG_IMAGE", base);
    }

    static long size(String v) { try { return v == null || v.isEmpty() ? -1 : Long.decode(v.trim()); } catch (NumberFormatException e) { return -1; } }

    /** Fails before anything is sent when the image is bigger than its partition. System partitions are resized instead. */
    static void room(Fastboot f, String part, long size) throws IOException {
        if (f.var("is-logical:" + part).equals("yes")) { resize(f, part, size); return; }
        long have = size(f.var("partition-size:" + part));
        if (have > 0 && size > have) throw new Fail("E_TOO_BIG", part);
    }

    private static void resize(Fastboot f, String part, long size) throws IOException {
        try { f.command("resize-logical-partition:" + part + ":" + size, 30000); } catch (Fail e) {
            if (!e.code.equals("E_FASTBOOT_REFUSED") || size == 0) throw e;
            // The old ROM's group may be smaller than the new ROM needs. Made anew, a partition belongs to no such group.
            f.command("delete-logical-partition:" + part, 30000);
            f.command("create-logical-partition:" + part + ":" + size, 30000);
        }
    }

    /** Everything the phone tells about itself, as name:partition to value. */
    static Map<String, String> vars(Fastboot f) throws IOException {
        Map<String, String> m = new HashMap<String, String>();
        for (String l : f.lines("getvar:all", 60000)) {
            int k = l.lastIndexOf(':');
            if (k > 0) m.put(l.substring(0, k).trim(), l.substring(k + 1).trim());
        }
        return m;
    }

    /** f is FastbootD. Returns the slot that was written, such as _a. */
    public static String flash(Fastboot f, Rom rom, FileKind kind, Want w, Job job) throws IOException {
        if (!f.userspace()) throw new Fail("E_NEED_FASTBOOTD");
        if (w.images.isEmpty()) throw new Fail("E_NOTHING_CHOSEN");
        if (f.var("unlocked").equals("no")) throw new Fail("E_BOOT_LOCKED");
        String product = f.var("product");
        if (!kind.fits(product)) throw new Fail("E_ROM_DEVICE", kind.devices);
        String snap = f.var("snapshot-update-status");
        if (snap.equals("snapshotted") || snap.equals("merging")) throw new Fail("E_MERGE");
        String slot = f.var("current-slot").replace("_", "");
        if (!slot.isEmpty()) slot = "_" + (w.otherSlot ? slot.equals("a") ? "b" : "a" : slot);

        // The images, in the order they are written. vbmeta comes last: with it, the phone accepts the rest.
        List<Img> l = new ArrayList<Img>();
        for (int pass = 0; pass < 3; pass++) for (Img i : rom.images) if (w.images.contains(i.name) && (Rom.SYSTEM.contains(i.name) ? 0 : i.name.startsWith("vbmeta") ? 2 : 1) == pass) l.add(i);
        if (l.size() != w.images.size()) throw new Fail("E_NOTHING_CHOSEN");
        long read = 0, out = 0;
        for (Img i : l) { fits(i.name, i); read += i.weight(); }
        job.emit("phase", "phase", "look", "name", "");
        Img.Count c = new Img.Count(job, read);
        for (Img i : l) { c.next("", i.weight()); i.check(c); }

        Map<String, String> v = vars(f);
        // The list shows the running slot's table. Each slot has a table of its own, so the targets are asked for one by one.
        for (Img i : l) for (String n : slot.isEmpty() ? new String[] {i.name} : new String[] {i.name + slot, i.name}) for (String k : new String[] {"is-logical:" + n, "partition-size:" + n}) {
            String x = f.var(k);
            if (x.isEmpty()) v.remove(k); else v.put(k, x);
        }
        Map<String, String> target = new HashMap<String, String>();
        List<String> make = new ArrayList<String>(), drop = new ArrayList<String>();
        long need = 0, others = 0;
        for (Img i : l) {
            String full = i.name + slot, name = v.containsKey("partition-size:" + full) || v.containsKey("is-logical:" + full) ? full : v.containsKey("partition-size:" + i.name) ? i.name : null;
            if (Rom.SYSTEM.contains(i.name)) { if (name == null) { name = full; make.add(name); } else if (!"yes".equals(v.get("is-logical:" + name))) throw new Fail("E_ROM_TYPE", name); need += (i.size + MB - 1) / MB * MB; }
            else if (name == null) throw new Fail("E_NOT_FOUND", full);
            else if (size(v.get("partition-size:" + name)) > 0 && i.size > size(v.get("partition-size:" + name))) throw new Fail("E_TOO_BIG", name);
            target.put(i.name, name);
        }
        for (Map.Entry<String, String> e : v.entrySet()) {
            if (!e.getKey().startsWith("is-logical:") || !e.getValue().equals("yes")) continue;
            String n = e.getKey().substring(11);
            if (target.containsValue(n)) continue;
            // Leftovers of an over-the-air update that was already finished.
            if (n.endsWith("-cow")) drop.add(n); else others += Math.max(0, size(v.get("partition-size:" + n)));
        }
        String superName = f.var("super-partition-name");
        long have = size(f.var("partition-size:" + (superName.isEmpty() ? "super" : superName)));
        if (need > 0 && have > 0 && need + others + 8 * MB > have) throw new Fail("E_SUPER_SPACE", Long.toString(need + others + 8 * MB - have));
        long max = f.max(PIECE);

        job.check();
        job.lock(true);
        try {
            if (need > 0) {
                job.emit("phase", "phase", "room", "name", "");
                for (String n : drop) f.command("delete-logical-partition:" + n, 30000);
                for (Img i : l) if (Rom.SYSTEM.contains(i.name) && !make.contains(target.get(i.name))) resize(f, target.get(i.name), 0);
                for (Img i : l) if (Rom.SYSTEM.contains(i.name)) {
                    if (make.contains(target.get(i.name))) f.command("create-logical-partition:" + target.get(i.name) + ":" + i.size, 30000); else resize(f, target.get(i.name), i.size);
                }
            }
            for (Img i : l) out += solid(i);
            c = new Img.Count(job, out);
            for (int k = 0; k < l.size(); k++) {
                Img i = l.get(k);
                c.next(i.name, solid(i));
                job.emit("part_start", "name", target.get(i.name), "dev", i.name, "index", k, "count", l.size());
                write(f, target.get(i.name), i, w.noVerity, max, c, job);
                job.emit("part_ok", "name", target.get(i.name), "dev", i.name, "blank", false);
            }
            if (w.wipe) wipe(f, job);
            if (!slot.isEmpty()) f.command("set_active:" + slot.substring(1), 30000);
        } finally { job.lock(false); }
        return slot;
    }

    /** Clears the phone's data. Android makes a fresh, empty one at its next start. */
    public static void wipe(Fastboot f, Job job) throws IOException {
        job.emit("phase", "phase", "wipe", "name", "");
        f.command("erase:userdata", 300000);
        // Holds the keys of the old data. Not every phone has it.
        try { f.command("erase:metadata", 60000); } catch (Fail e) { if (!e.code.equals("E_FASTBOOT_REFUSED")) throw e; }
    }

    /** Sends one image, whole if it fits, else in sparse pieces, and has the phone write each. */
    static void write(Fastboot f, String part, Img i, boolean noVerity, long max, Img.Count c, Job job) throws IOException {
        List<long[]> runs = i.runs();
        boolean plain = runs.size() == 1 && runs.get(0)[0] == Img.DATA && i.size <= max, skips = false;
        for (long[] r : runs) skips |= r[0] == Img.SKIP;
        MessageDigest d = i.sha == null || skips ? null : Io.sha();
        InputStream in = new Ahead(i.open());
        byte[] b = new byte[1 << 18];
        try {
            if (plain) {
                f.begin(i.size);
                boolean first = true;
                for (long left = i.size; left > 0; ) {
                    int n = data(in, b, left, i, d);
                    // The two marks fastboot --disable-verity --disable-verification sets.
                    if (first && noVerity && i.name.startsWith("vbmeta") && n > 123) b[123] |= 3;
                    first = false;
                    f.put(b, 0, n);
                    c.add(n);
                    left -= n;
                }
                f.end();
                done(i, d);
                f.command("flash:" + part, 180000);
                return;
            }
            long total = 0, have = 0;
            for (long[] r : runs) { total += (r[1] + Img.BLOCK - 1) / Img.BLOCK; if (r[0] == Img.DATA) have += r[1]; }
            for (Sparse.Piece p : Sparse.cut(runs, max)) {
                byte[] h = p.head(total);
                f.begin(p.bytes);
                f.put(h, 0, h.length);
                for (long[] x : p.chunks) {
                    h = Sparse.Piece.chunk(x);
                    f.put(h, 0, h.length);
                    if (x[0] == Img.DATA) {
                        for (long left = x[1] * Img.BLOCK; left > 0; ) {
                            // The very last block of an image may be a short one. It is filled up with zeros.
                            int n = have > 0 ? data(in, b, Math.min(left, have), i, d) : (int) Math.min(left, Img.BLOCK);
                            if (have == 0) java.util.Arrays.fill(b, 0, n, (byte) 0);
                            f.put(b, 0, n);
                            have = Math.max(0, have - n);
                            c.add(n);
                            left -= n;
                        }
                    } else if (x[0] == Img.ZERO) {
                        long n = x[1] * Img.BLOCK;
                        if (d != null) { byte[] z = new byte[1 << 16]; for (long left = n; left > 0; left -= Math.min(left, z.length)) d.update(z, 0, (int) Math.min(left, z.length)); }
                        c.add(n);
                    }
                }
                f.end();
                f.command("flash:" + part, 180000);
            }
            done(i, d);
        } finally { Io.close(in); }
    }

    /** What really goes over: an image may leave blocks out. */
    private static long solid(Img i) { long n = 0; for (long[] r : i.runs()) if (r[0] != Img.SKIP) n += r[1]; return n; }
    private static int data(InputStream in, byte[] b, long left, Img i, MessageDigest d) throws IOException {
        int n = (int) Math.min(left, b.length);
        try { Io.readFully(in, b, 0, n); } catch (EOFException e) { throw new Fail("E_ROM_DAMAGED", i.name); }
        if (d != null) d.update(b, 0, n);
        return n;
    }
    private static void done(Img i, MessageDigest d) throws Fail { if (d != null && !MessageDigest.isEqual(i.sha, d.digest())) throw new Fail("E_ROM_DAMAGED", i.name); }
}
