package dev.lgv60.toolkit.core;

import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.ArrayList;
import java.util.List;

/** Android's sparse image format: reading it, and the headers for sending a big image in pieces. */
final class Sparse {
    static final int MAGIC = 0xed26ff3a;
    private static final int RAW = 0xcac1, FILL = 0xcac2, SKIP = 0xcac3, CRC = 0xcac4;
    private Sparse() {}

    private static ByteBuffer take(InputStream in, int n) throws IOException { byte[] b = new byte[n]; try { Io.readFully(in, b, 0, n); } catch (EOFException e) { throw new Fail("E_ROM_DAMAGED", "sparse"); } return ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN); }
    private static void pass(InputStream in, long n) throws IOException { byte[] b = new byte[65536]; while (n > 0) { int k = in.read(b, 0, (int) Math.min(n, b.length)); if (k < 0) throw new Fail("E_ROM_DAMAGED", "sparse"); n -= k; } }

    static boolean is(byte[] h) { return h.length >= 28 && ByteBuffer.wrap(h).order(ByteOrder.LITTLE_ENDIAN).getInt(0) == MAGIC; }

    /** The unpacked size, from the first 28 bytes. */
    static long size(byte[] h) { ByteBuffer b = ByteBuffer.wrap(h).order(ByteOrder.LITTLE_ENDIAN); return (b.getInt(12) & 0xffffffffL) * (b.getInt(16) & 0xffffffffL); }

    /** Gives the bytes a sparse image holds, in order, and leaves out what it leaves out. */
    static final class Reader extends InputStream {
        private final InputStream in; private final int block, chunkHead; private int chunks; private long left; private byte[] fill; private int fillAt;
        final List<long[]> runs = new ArrayList<long[]>();
        long seen; final long total;

        Reader(InputStream in) throws IOException {
            this.in = in;
            ByteBuffer h = take(in, 28);
            block = h.getInt(12);
            chunkHead = h.getShort(10) & 0xffff;
            int head = h.getShort(8) & 0xffff;
            if (h.getInt(0) != MAGIC || h.getShort(4) != 1 || head < 28 || chunkHead < 12 || block <= 0 || block % Img.BLOCK != 0 || block > 1 << 20) throw new Fail("E_ROM_DAMAGED", "sparse");
            total = (h.getInt(16) & 0xffffffffL) * block;
            chunks = h.getInt(20);
            pass(in, head - 28);
        }

        private void run(int kind, long n) { seen += n; long[] l = runs.isEmpty() ? null : runs.get(runs.size() - 1); if (l != null && l[0] == kind) l[1] += n; else runs.add(new long[] {kind, n}); }

        private boolean next() throws IOException {
            while (chunks > 0) {
                chunks--;
                ByteBuffer c = take(in, 12);
                pass(in, chunkHead - 12);
                int type = c.getShort(0) & 0xffff;
                long out = (c.getInt(4) & 0xffffffffL) * block, body = (c.getInt(8) & 0xffffffffL) - chunkHead;
                if (type == RAW && body == out) { if (out == 0) continue; run(Img.DATA, out); left = out; fill = null; return true; }
                if (type == FILL && body == 4) {
                    byte[] f = take(in, 4).array();
                    if (out == 0) continue;
                    if ((f[0] | f[1] | f[2] | f[3]) == 0) { run(Img.ZERO, out); continue; }
                    run(Img.DATA, out); left = out; fill = f; fillAt = 0; return true;
                }
                if (type == SKIP && body == 0) { if (out > 0) run(Img.SKIP, out); continue; }
                if (type == CRC && body == 4) { take(in, 4); continue; }
                throw new Fail("E_ROM_DAMAGED", "sparse");
            }
            if (seen > total) throw new Fail("E_ROM_DAMAGED", "sparse");
            if (seen < total) run(Img.SKIP, total - seen);
            return false;
        }

        @Override public int read() throws IOException { byte[] b = new byte[1]; return read(b, 0, 1) < 0 ? -1 : b[0] & 255; }
        @Override public int read(byte[] b, int off, int len) throws IOException {
            if (len == 0) return 0;
            if (left == 0 && !next()) return -1;
            int n = (int) Math.min(len, left);
            if (fill != null) { for (int i = 0; i < n; i++) b[off + i] = fill[fillAt++ & 3]; }
            else { n = in.read(b, off, n); if (n < 0) throw new Fail("E_ROM_DAMAGED", "sparse"); }
            left -= n;
            return n;
        }
        @Override public void close() throws IOException { in.close(); }
    }

    // ---- sending ----

    /** One download: which blocks it carries, and what goes before and after them. */
    static final class Piece {
        long before, blocks, bytes = 28; final List<long[]> chunks = new ArrayList<long[]>();
        byte[] head(long total) {
            return ByteBuffer.allocate(28).order(ByteOrder.LITTLE_ENDIAN).putInt(MAGIC).putShort((short) 1).putShort((short) 0).putShort((short) 28).putShort((short) 12).putInt(Img.BLOCK).putInt((int) total).putInt(chunks.size()).putInt(0).array();
        }
        static byte[] chunk(long[] c) {
            int kind = (int) c[0]; long body = kind == Img.DATA ? c[1] * Img.BLOCK : kind == Img.ZERO ? 4 : 0;
            ByteBuffer b = ByteBuffer.allocate(kind == Img.ZERO ? 16 : 12).order(ByteOrder.LITTLE_ENDIAN).putShort((short) (kind == Img.DATA ? RAW : kind == Img.ZERO ? FILL : SKIP)).putShort((short) 0).putInt((int) c[1]).putInt((int) (12 + body));
            return b.array();
        }
    }

    /** Cuts an image into sparse downloads of at most max bytes. Each says where its blocks belong and leaves all others alone. */
    static List<Piece> cut(List<long[]> runs, long max) {
        List<Piece> l = new ArrayList<Piece>();
        long total = 0, at = 0;
        for (long[] r : runs) total += (r[1] + Img.BLOCK - 1) / Img.BLOCK;
        Piece p = null;
        for (long[] r : runs) {
            long n = (r[1] + Img.BLOCK - 1) / Img.BLOCK;
            while (n > 0) {
                if (p == null) { p = new Piece(); if (at > 0) { p.chunks.add(new long[] {Img.SKIP, at}); p.bytes += 12; } }
                // Room for this chunk's head and for the last one, which leaves out the rest.
                long room = max - p.bytes - 12 - 12, k = r[0] == Img.DATA ? Math.min(n, room / Img.BLOCK) : room >= 4 ? n : 0;
                if (k <= 0) { close(p, at, total); l.add(p); p = null; continue; }
                p.chunks.add(new long[] {r[0], k});
                p.bytes += 12 + (r[0] == Img.DATA ? k * Img.BLOCK : r[0] == Img.ZERO ? 4 : 0);
                at += k;
                n -= k;
            }
        }
        if (p != null) { close(p, at, total); l.add(p); }
        return l;
    }
    private static void close(Piece p, long at, long total) { if (at < total) { p.chunks.add(new long[] {Img.SKIP, total - at}); p.bytes += 12; } }
}
