package dev.lgv60.toolkit.core;

import java.io.IOException;
import org.json.JSONException;
import org.json.JSONObject;

/** Works out what a picked file is from its contents, never from its name. */
public final class FileKind {
    public static final String BOOT = "boot", VENDOR_BOOT = "vendor_boot", DTBO = "dtbo", VBMETA = "vbmeta",
        SPARSE = "sparse", KERNEL_ZIP = "kernel_zip", ROM = "rom", MODULE = "module", ZIP = "zip", UNKNOWN = "unknown",
        /** A bare payload.bin, a ZIP full of images, and one file system such as system. */
        PAYLOAD = "payload", IMAGES = "images", FS = "fs";

    public final String kind;
    /** Codenames the ROM says it is for, such as timelm. */
    public String devices = "";
    public String title = "";
    /** Holds images that this app can take out one by one. */
    public boolean pieces;
    /** Holds a whole ROM that can be flashed image by image. Others keep the system in a form only recovery can use. */
    public boolean whole;

    private FileKind(String kind) { this.kind = kind; }

    public static FileKind of(Src s) throws IOException {
        if (s.size < 8) return new FileKind(UNKNOWN);
        byte[] h = new byte[(int) Math.min(s.size, 2048)];
        s.readAt(0, h, 0, h.length);
        if (h[0] == 'P' && h[1] == 'K') return zip(s);
        FileKind k = new FileKind(magic(h));
        k.pieces = k.whole = k.kind.equals(PAYLOAD);
        return k;
    }

    /** From the first bytes of a file or an image; 2048 are enough. */
    static String magic(byte[] h) throws IOException {
        if (h.length < 8) return UNKNOWN;
        String a = new String(h, 0, 8, "ISO-8859-1");
        if (a.equals("ANDROID!")) return BOOT;
        if (a.equals("VNDRBOOT")) return VENDOR_BOOT;
        if (a.startsWith("AVB0")) return VBMETA;
        if (a.startsWith("CrAU")) return PAYLOAD;
        int be = (h[0] & 255) << 24 | (h[1] & 255) << 16 | (h[2] & 255) << 8 | h[3] & 255;
        if (be == 0xd7b7ab1e) return DTBO;
        if (be == 0x3aff26ed) return SPARSE;
        // ext4 and erofs keep their mark 1024 bytes in.
        if (h.length >= 1084 && ((h[1080] & 255) == 0x53 && (h[1081] & 255) == 0xef || (h[1024] & 255) == 0xe2 && (h[1025] & 255) == 0xe1 && (h[1026] & 255) == 0xf5 && (h[1027] & 255) == 0xe0)) return FS;
        return UNKNOWN;
    }

    /** What the first bytes look like, also for firmware that is no image Android knows: elf, fat, empty or data. */
    static String shape(byte[] h) throws IOException {
        String m = magic(h);
        if (!m.equals(UNKNOWN)) return m;
        if (h.length >= 4 && h[0] == 0x7f && h[1] == 'E' && h[2] == 'L' && h[3] == 'F') return "elf";
        if (h.length >= 512 && (h[510] & 255) == 0x55 && (h[511] & 255) == 0xaa && ((h[0] & 255) == 0xeb || (h[0] & 255) == 0xe9)) return "fat";
        for (int i = 1; i < h.length; i++) if (h[i] != h[0]) return "data";
        return h.length > 0 && (h[0] == 0 || h[0] == -1) ? "empty" : "data";
    }

    private static FileKind zip(Src s) throws IOException {
        ZipPeek z = new ZipPeek(s);
        if (z.has("anykernel.sh")) {
            FileKind k = new FileKind(KERNEL_ZIP);
            byte[] b = z.entry("anykernel.sh", 1 << 20);
            if (b != null) {
                String t = new String(b, "UTF-8");
                StringBuilder d = new StringBuilder();
                for (String l : t.split("\n")) {
                    l = l.trim();
                    if (l.startsWith("kernel.string=")) k.title = l.substring(14).trim();
                    if (l.matches("device\\.name\\d*=.+")) d.append(d.length() > 0 ? "," : "").append(l.substring(l.indexOf('=') + 1).trim());
                }
                k.devices = d.toString();
            }
            return k;
        }
        if (z.has("module.prop")) return new FileKind(MODULE);
        byte[] meta = z.entry("META-INF/com/android/metadata", 1 << 20);
        boolean rom = meta != null || z.has("payload.bin") || z.has("META-INF/com/google/android/update-binary");
        java.util.Map<String, String> found = Rom.images(z);
        boolean images = !found.isEmpty(), dat = false;
        for (String n : z.names()) if (n.contains(".new.dat")) dat = true;
        FileKind k = new FileKind(rom ? ROM : images ? IMAGES : ZIP);
        k.pieces = images || z.has("payload.bin");
        k.whole = z.has("payload.bin") || found.containsKey("system") && !dat;
        if (meta != null) {
            for (String l : new String(meta, "UTF-8").split("\n")) {
                if (l.startsWith("pre-device=")) k.devices = l.substring(11).trim().replace('|', ',');
                if (l.startsWith("post-build=")) k.title = l.substring(11).trim();
            }
        }
        return k;
    }

    /** The kind of image each partition must receive. */
    public static String wanted(Part p) {
        String b = p.base();
        if (b.equals("boot") || b.equals("recovery") || b.equals("init_boot")) return BOOT;
        if (b.equals("vendor_boot")) return VENDOR_BOOT;
        if (b.equals("dtbo")) return DTBO;
        if (b.startsWith("vbmeta")) return VBMETA;
        return UNKNOWN;
    }

    /** False only when the ROM names its devices and this one is not among them. */
    public boolean fits(String codename) {
        if (devices.isEmpty() || codename == null || codename.isEmpty()) return true;
        for (String d : devices.split(",")) if (d.trim().equalsIgnoreCase(codename)) return true;
        return false;
    }

    public JSONObject json(Src s) throws JSONException {
        return new JSONObject().put("name", s.name).put("size", s.size).put("kind", kind).put("devices", devices).put("title", title).put("pieces", pieces).put("whole", whole);
    }
}
