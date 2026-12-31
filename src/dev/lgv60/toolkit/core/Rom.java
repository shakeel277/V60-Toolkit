package dev.lgv60.toolkit.core;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.zip.CRC32;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** A ROM file whose partitions can be read one by one: payload.bin, a ZIP with one inside, or a ZIP full of images. */
public final class Rom {
    /** What makes a ROM. Everything else in a package is the phone's own firmware, and flashing leaves it alone. */
    static final Set<String> START = new HashSet<String>(Arrays.asList("boot", "init_boot", "vendor_boot", "vendor_kernel_boot", "recovery", "dtbo", "vbmeta", "vbmeta_system", "vbmeta_vendor"));
    static final Set<String> SYSTEM = new HashSet<String>(Arrays.asList("system", "system_ext", "product", "vendor", "odm", "system_dlkm", "vendor_dlkm", "odm_dlkm"));

    public final List<Img> images;
    public final String type;

    private Rom(String type, List<Img> images) { this.type = type; this.images = images; }

    static String group(String name) { return SYSTEM.contains(name) ? "system" : START.contains(name) ? "start" : "own"; }

    /** Partition name to entry name, for the images a flashable ZIP holds at any depth. */
    static Map<String, String> images(ZipPeek z) {
        Map<String, String> m = new LinkedHashMap<String, String>();
        List<String> names = new ArrayList<String>(z.names());
        java.util.Collections.sort(names);
        for (String e : names) {
            if (!e.toLowerCase().endsWith(".img")) continue;
            String n = e.substring(e.lastIndexOf('/') + 1, e.length() - 4).toLowerCase();
            if (n.endsWith("_a") || n.endsWith("_b")) n = n.substring(0, n.length() - 2);
            if (!group(n).equals("own") && !m.containsKey(n)) m.put(n, e);
        }
        return m;
    }

    public static Rom of(Src s) throws IOException {
        byte[] h = new byte[4];
        if (s.size >= 4) s.readAt(0, h, 0, 4);
        if (h[0] == 'C' && h[1] == 'r' && h[2] == 'A' && h[3] == 'U') return new Rom("payload", Payload.images(s, 0, s.size));
        ZipPeek z = new ZipPeek(s);
        if (z.has("payload.bin")) {
            long[] p = z.place("payload.bin");
            if (p == null) throw new Fail("E_ROM_TYPE", "payload.bin");
            return new Rom("payload", Payload.images(s, p[0], p[1]));
        }
        List<Img> l = new ArrayList<Img>();
        for (Map.Entry<String, String> e : images(z).entrySet()) l.add(new Entry(e.getKey(), z, e.getValue()));
        if (l.isEmpty()) throw new Fail("E_ROM_TYPE", s.name);
        return new Rom("images", l);
    }

    /** One picked image as if it were a ROM with a single partition. */
    public static Img file(String part, Src s) throws IOException { return new Entry(part, s); }

    /** Checks the chosen images, then unpacks each into the folder. */
    public static void save(List<Img> l, java.io.File dir, Job job) throws IOException {
        long read = 0, out = 0;
        for (Img i : l) { read += i.weight(); out += i.size; }
        if (dir.getUsableSpace() < out + (64 << 20)) throw new Fail("E_SPACE", Long.toString(out + (64 << 20)));
        job.emit("phase", "phase", "look", "name", "");
        Img.Count c = new Img.Count(job, read);
        for (Img i : l) { c.next("", i.weight()); i.check(c); }
        c = new Img.Count(job, out);
        for (int k = 0; k < l.size(); k++) {
            Img i = l.get(k);
            job.emit("part_start", "name", i.name, "dev", i.name, "index", k, "count", l.size());
            c.next(i.name, i.size);
            i.save(new java.io.File(dir, i.name + ".img"), c);
            job.emit("part_ok", "name", i.name, "dev", i.name, "blank", false);
        }
    }

    public Img find(String name) { for (Img i : images) if (i.name.equals(name)) return i; return null; }

    public JSONObject json() throws JSONException {
        JSONArray a = new JSONArray();
        for (Img i : images) a.put(new JSONObject().put("name", i.name).put("size", i.size).put("group", group(i.name)));
        return new JSONObject().put("type", type).put("images", a);
    }

    /** An image that is a file of its own, picked alone or inside a ZIP. May be sparse. */
    private static final class Entry extends Img {
        private final ZipPeek zip; private final String entry; private final Src src;
        private final long packed; private byte[] head; private boolean sparse; private List<long[]> runs;

        Entry(String name, ZipPeek zip, String entry) throws IOException { super(name, zip.size(entry)); this.zip = zip; this.entry = entry; this.src = null; packed = size; look(); }
        Entry(String name, Src src) throws IOException { super(name, src.size); this.src = src; this.zip = null; this.entry = null; packed = size; look(); }

        private InputStream raw() throws IOException { return src != null ? src.open() : zip.open(entry); }

        private void look() throws IOException {
            head = new byte[(int) Math.min(2048, packed)];
            InputStream in = raw();
            try { Io.readFully(in, head, 0, head.length); } catch (IOException e) { throw new Fail("E_ROM_DAMAGED", name); } finally { Io.close(in); }
            sparse = Sparse.is(head);
            if (sparse) { size = Sparse.size(head); if (packed > 0 && size <= 0) throw new Fail("E_ROM_DAMAGED", name); }
            else { runs = new ArrayList<long[]>(); runs.add(new long[] {DATA, size}); }
        }

        @Override long weight() { return packed; }

        @Override void check(final Count c) throws IOException {
            final CRC32 crc = new CRC32();
            final long[] n = {0};
            final InputStream in = raw();
            InputStream counted = new InputStream() {
                @Override public int read() throws IOException { byte[] b = new byte[1]; return read(b, 0, 1) < 0 ? -1 : b[0] & 255; }
                @Override public int read(byte[] b, int off, int len) throws IOException { int k = in.read(b, off, len); if (k > 0) { crc.update(b, off, k); n[0] += k; c.add(k); } return k; }
            };
            byte[] b = new byte[1 << 18];
            try {
                if (sparse) { Sparse.Reader r = new Sparse.Reader(counted); while (r.read(b, 0, b.length) >= 0) { } runs = r.runs; }
                while (counted.read(b, 0, b.length) >= 0) { }
            } catch (Fail f) { throw f; } catch (IOException e) { throw new Fail("E_ROM_DAMAGED", name); } finally { Io.close(in); }
            if (n[0] != packed || zip != null && crc.getValue() != zip.crc(entry)) throw new Fail("E_ROM_DAMAGED", name);
        }

        @Override List<long[]> runs() { return runs; }
        @Override InputStream open() throws IOException { return sparse ? new Sparse.Reader(raw()) : raw(); }
        @Override byte[] head() throws IOException {
            if (!sparse) return head;
            byte[] b = new byte[2048];
            InputStream in = open();
            // A file system starts with data. Anything else is left unrecognised, and then refused.
            try { Io.readFully(in, b, 0, b.length); } catch (java.io.EOFException e) { return new byte[0]; } finally { Io.close(in); }
            return b;
        }
    }
}
