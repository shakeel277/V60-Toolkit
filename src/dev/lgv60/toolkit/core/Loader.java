package dev.lgv60.toolkit.core;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.json.JSONException;
import org.json.JSONObject;

/** Puts a file the user picked, an img, a bin or the right image out of a ROM, in the place of a partition. */
public final class Loader {
    private Loader() {}

    /** These hold the IMEI, the network identity or the theft lock of one phone. They only ever come back from its own backup. */
    private static final Set<String> OWN = new HashSet<String>(Arrays.asList("modemst1", "modemst2", "fsg", "fsc", "fsg_a", "fsg_b", "mdm1m9kefs1", "mdm1m9kefs2", "mdm1m9kefs3", "mdm1m9kefsc", "frp"));
    /** Data, its keys and the container of the system partitions: a file cannot simply take their place. */
    private static final Set<String> NEVER = new HashSet<String>(Arrays.asList("userdata", "metadata", "super"));

    public static boolean ownOnly(Part p) { return OWN.contains(p.name.toLowerCase(java.util.Locale.US)); }
    public static boolean never(Part p) { return NEVER.contains(p.name); }

    /** One partition and what goes into it. */
    public static final class Item {
        public final Part part; public final Src file; final Img img; final boolean plain;
        public final String was, is;
        /** False when neither the partition nor the file has a mark to compare. */
        public final boolean sure;
        Item(Part part, Src file, Img img, boolean plain, String was, String is, boolean sure) { this.part = part; this.file = file; this.img = img; this.plain = plain; this.was = was; this.is = is; this.sure = sure; }
        public JSONObject json() throws JSONException { return new JSONObject().put("size", img.size).put("was", was).put("is", is).put("sure", sure).put("shorter", img.size < part.size).put("rom", !plain && img.weight() != file.size); }
    }

    /** Looks at the file and at the partition as it is now. Nothing is changed. */
    public static Item check(Shell sh, Part p, Src file) throws IOException {
        if (ownOnly(p)) throw new Fail("E_OWN_ONLY", p.name);
        if (never(p) || p.size <= 0) throw new Fail("E_NOT_ALLOWED", p.name);
        if (file.size <= 0) throw new Fail("E_WRONG_IMAGE", p.name);
        FileKind k = FileKind.of(file);
        Img img;
        boolean plain = false;
        if (k.pieces) {
            img = Rom.of(file).find(p.base());
            if (img == null) throw new Fail("E_NOT_IN_ROM", p.base());
        } else if (k.kind.equals(FileKind.ROM) || k.kind.equals(FileKind.KERNEL_ZIP) || k.kind.equals(FileKind.MODULE) || k.kind.equals(FileKind.ZIP)) throw new Fail("E_WRONG_IMAGE", p.name);
        else { img = Rom.file(p.base(), file); plain = !k.kind.equals(FileKind.SPARSE); }
        if (img.size > p.size) throw new Fail("E_TOO_BIG", p.name);
        String is = FileKind.shape(img.head()), was = FileKind.shape(head(sh, p)), want = FileKind.wanted(p);
        boolean marked = !was.equals("data") && !was.equals("empty");
        // A partition that starts like a boot image, a program or a file system gets only the same kind again.
        if (!want.equals(FileKind.UNKNOWN) ? !is.equals(want) : marked && !is.equals(was)) throw new Fail("E_WRONG_IMAGE", p.name);
        return new Item(p, file, img, plain, was, is, marked || !want.equals(FileKind.UNKNOWN));
    }

    /** Whether one partition is the other's twin in the second slot, such as recovery_a and recovery_b. */
    public static boolean twins(Part a, Part b) { return !a.dev.equals(b.dev) && !a.name.equals(a.base()) && !b.name.equals(b.base()) && a.base().equals(b.base()) && !a.name.equals(b.name) && a.size > 0; }

    /** Reads a partition into a file, so that it can go into its twin. Read twice: what was read must be what is there. */
    public static Src pull(Shell sh, Part p, File to, Job job) throws IOException {
        File dir = to.getParentFile();
        if (!dir.isDirectory() && !dir.mkdirs()) throw new Fail("E_FOLDER", dir.getName());
        if (dir.getUsableSpace() < p.size + (32 << 20)) throw new Fail("E_SPACE", Long.toString(p.size));
        job.emit("phase", "phase", "pull", "name", p.name);
        java.security.MessageDigest m = Io.sha();
        java.io.FileOutputStream o = new java.io.FileOutputStream(to);
        Shell.Proc x = sh.start("dd if=" + Phone.path(p) + " bs=1048576 2>/dev/null");
        boolean ok = false;
        try {
            java.io.InputStream in = x.out();
            byte[] b = new byte[Io.BUF];
            long n = 0;
            int k;
            while (n < p.size && (k = in.read(b, 0, (int) Math.min(b.length, p.size - n))) > 0) {
                job.check();
                o.write(b, 0, k);
                m.update(b, 0, k);
                n += k;
                job.emit("bytes", "name", p.name, "dev", "", "done", n, "size", p.size, "all", n, "total", p.size);
            }
            o.close();
            if (n != p.size || !Io.hex(m.digest()).equals(Flash.sumOf(sh, Phone.path(p), p.size))) throw new Fail("E_READ", p.name);
            ok = true;
            return Src.of(to);
        } finally { x.kill(); Io.close(o); if (!ok) to.delete(); }
    }

    private static byte[] head(Shell sh, Part p) throws IOException {
        int n = (int) Math.min(2048, p.size);
        byte[] b = new byte[n];
        Shell.Proc x = sh.start("dd if=" + Phone.path(p) + " bs=4096 count=1 2>/dev/null");
        try { Io.readFully(x.out(), b, 0, n); } catch (java.io.EOFException e) { throw new Fail("E_READ", p.name); } finally { x.kill(); }
        return b;
    }

    /** Saves the old contents of all partitions, then writes them one after another. Each is read back, and undone if it is not right. */
    public static void replace(Shell sh, Phone ph, List<Item> items, File backup, File work, long now, Job job) throws IOException, JSONException {
        if (items.isEmpty()) throw new Fail("E_NOTHING_CHOSEN");
        Set<String> seen = new HashSet<String>();
        List<Part> parts = new ArrayList<Part>();
        for (Item i : items) { if (!seen.add(i.part.dev)) throw new Fail("E_NOT_ALLOWED", i.part.name); parts.add(i.part); }
        job.emit("phase", "phase", "look", "name", "");
        long read = 0;
        for (Item i : items) read += i.img.weight();
        Img.Count c = new Img.Count(job, read);
        for (Item i : items) { c.next("", i.img.weight()); i.img.check(c); }
        JSONObject saved = Flash.backupFirst(sh, ph, parts, backup, now, job);
        for (int k = 0; k < items.size(); k++) {
            Item i = items.get(k);
            Src src = i.file;
            File raw = null;
            try {
                if (!i.plain) {
                    if (!work.isDirectory() && !work.mkdirs()) throw new Fail("E_FOLDER", work.getName());
                    if (work.getUsableSpace() < 2 * i.img.size + (32 << 20)) throw new Fail("E_SPACE", Long.toString(2 * i.img.size + (32 << 20)));
                    raw = new File(work, "load.img");
                    job.emit("phase", "phase", "take", "name", i.part.base());
                    Img.Count u = new Img.Count(job, i.img.size);
                    u.next("", i.img.size);
                    i.img.save(raw, u);
                    src = Src.of(raw);
                }
                Flash.put(sh, src, i.part, backup, saved, job);
            } finally { if (raw != null) { if (src != i.file) src.close(); raw.delete(); } }
        }
    }

    public static List<Item> one(Item i) { return Collections.singletonList(i); }
}
