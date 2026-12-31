package dev.lgv60.toolkit.core;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.HashMap;
import java.util.Map;
import java.util.zip.Inflater;
import java.util.zip.InflaterInputStream;

/** Reads a ZIP's file list and small entries straight from the picked file, without unpacking it. */
public final class ZipPeek {
    private final Src src;
    private final Map<String, long[]> entries = new HashMap<String, long[]>();

    private static long u16(byte[] b, int o) { return (b[o] & 255) | (b[o + 1] & 255) << 8; }
    private static long u32(byte[] b, int o) { return u16(b, o) | u16(b, o + 2) << 16; }
    private static long u64(byte[] b, int o) { return u32(b, o) | u32(b, o + 4) << 32; }

    public ZipPeek(Src src) throws IOException {
        this.src = src;
        int tail = (int) Math.min(src.size, 65557 + 20);
        byte[] t = new byte[tail];
        src.readAt(src.size - tail, t, 0, tail);
        int e = -1;
        for (int i = tail - 22; i >= 0; i--) if (u32(t, i) == 0x06054b50L) { e = i; break; }
        if (e < 0) throw new Fail("E_BAD_ZIP", src.name);
        long size = u32(t, e + 12), off = u32(t, e + 16);
        if ((off == 0xffffffffL || size == 0xffffffffL || u16(t, e + 10) == 0xffff) && e >= 20 && u32(t, e - 20) == 0x07064b50L) {
            byte[] z = new byte[56];
            src.readAt(u64(t, e - 20 + 8), z, 0, 56);
            if (u32(z, 0) != 0x06064b50L) throw new Fail("E_BAD_ZIP", src.name);
            size = u64(z, 40);
            off = u64(z, 48);
        }
        if (size < 0 || size > 64 * 1024 * 1024 || off < 0 || off + size > src.size) throw new Fail("E_BAD_ZIP", src.name);
        byte[] c = new byte[(int) size];
        src.readAt(off, c, 0, c.length);
        int p = 0;
        while (p + 46 <= c.length && u32(c, p) == 0x02014b50L) {
            int method = (int) u16(c, p + 10);
            long csize = u32(c, p + 20), usize = u32(c, p + 24), lho = u32(c, p + 42);
            int nl = (int) u16(c, p + 28), xl = (int) u16(c, p + 30), cl = (int) u16(c, p + 32);
            if (p + 46 + nl + xl > c.length) break;
            String name = new String(c, p + 46, nl, "UTF-8");
            int x = p + 46 + nl, xe = x + xl;
            while (x + 4 <= xe) {
                int id = (int) u16(c, x), sz = (int) u16(c, x + 2), q = x + 4;
                if (id == 1) {
                    if (usize == 0xffffffffL && q + 8 <= xe) { usize = u64(c, q); q += 8; }
                    if (csize == 0xffffffffL && q + 8 <= xe) { csize = u64(c, q); q += 8; }
                    if (lho == 0xffffffffL && q + 8 <= xe) lho = u64(c, q);
                }
                x += 4 + sz;
            }
            entries.put(name, new long[] {method, csize, usize, lho, u32(c, p + 16)});
            p += 46 + nl + xl + cl;
        }
        if (entries.isEmpty()) throw new Fail("E_BAD_ZIP", src.name);
    }

    public java.util.Set<String> names() { return entries.keySet(); }
    public long size(String name) { long[] e = entries.get(name); return e == null ? -1 : e[2]; }
    long crc(String name) { return entries.get(name)[4]; }

    /** Streams one entry of any size. */
    public java.io.InputStream open(String name) throws IOException {
        long[] e = entries.get(name);
        if (e == null) throw new Fail("E_BAD_ZIP", name);
        byte[] h = new byte[30];
        src.readAt(e[3], h, 0, 30);
        if (u32(h, 0) != 0x04034b50L) throw new Fail("E_BAD_ZIP", src.name);
        final long at = e[3] + 30 + u16(h, 26) + u16(h, 28), len = e[1];
        if (at + len > src.size) throw new Fail("E_BAD_ZIP", src.name);
        java.io.InputStream raw = src.open(at, len);
        return e[0] == 0 ? raw : new InflaterInputStream(raw, new Inflater(true), 65536);
    }

    /** {offset, length} of an entry that is stored as it is, or null when it is compressed. */
    long[] place(String name) throws IOException {
        long[] e = entries.get(name);
        if (e == null || e[0] != 0) return null;
        byte[] h = new byte[30];
        src.readAt(e[3], h, 0, 30);
        long at = e[3] + 30 + u16(h, 26) + u16(h, 28);
        if (u32(h, 0) != 0x04034b50L || at + e[1] > src.size) throw new Fail("E_BAD_ZIP", src.name);
        return new long[] {at, e[1]};
    }

    public boolean has(String name) { return entries.containsKey(name); }

    public byte[] entry(String name, int max) throws IOException {
        long[] e = entries.get(name);
        if (e == null || e[1] > max || e[2] > max) return null;
        byte[] h = new byte[30];
        src.readAt(e[3], h, 0, 30);
        if (u32(h, 0) != 0x04034b50L) throw new Fail("E_BAD_ZIP", src.name);
        byte[] d = new byte[(int) e[1]];
        src.readAt(e[3] + 30 + u16(h, 26) + u16(h, 28), d, 0, d.length);
        if (e[0] == 0) return d;
        return Io.readAll(new InflaterInputStream(new ByteArrayInputStream(d), new Inflater(true)));
    }
}
