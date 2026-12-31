package dev.lgv60.toolkit.core;

import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import org.tukaani.xz.XZInputStream;

/** payload.bin of a full A/B ROM: which partitions it holds and how each is put together. */
final class Payload {
    // Named apart from Img's own kinds, which hide these inside Piece.
    private static final int OP_RAW = 0, OP_BZ = 1, OP_ZERO = 6, OP_DISCARD = 7, OP_XZ = 8;

    private static final class Op { int type; long at, len, block = -1, blocks; byte[] sha; }

    /** Reads the small part of protobuf that a manifest uses. */
    private static final class Proto {
        final byte[] b; int p; final int end; int field, wire; long num; int from, to;
        Proto(byte[] b, int p, int end) { this.b = b; this.p = p; this.end = end; }
        long varint() throws Fail { long r = 0; for (int s = 0; s < 64; s += 7) { if (p >= end) throw bad(); int c = b[p++]; r |= (long) (c & 127) << s; if (c >= 0) return r; } throw bad(); }
        boolean next() throws Fail {
            if (p >= end) return false;
            long k = varint(); field = (int) (k >>> 3); wire = (int) (k & 7); num = 0;
            if (wire == 0) num = varint();
            else if (wire == 2) { long n = varint(); if (n < 0 || n > end - p) throw bad(); from = p; to = p += (int) n; }
            else if (wire == 1 || wire == 5) { p += wire == 1 ? 8 : 4; if (p > end) throw bad(); }
            else throw bad();
            return true;
        }
        Proto in() { return new Proto(b, from, to); }
        String text() throws IOException { return new String(b, from, to - from, "UTF-8"); }
        byte[] bytes() { return java.util.Arrays.copyOfRange(b, from, to); }
    }

    private static Fail bad() { return new Fail("E_ROM_DAMAGED", "payload.bin"); }

    static List<Img> images(final Src src, long base, long len) throws IOException {
        byte[] h = new byte[24];
        if (len < 24) throw bad();
        src.readAt(base, h, 0, 24);
        ByteBuffer b = ByteBuffer.wrap(h);
        if (b.getInt(0) != 0x43724155) throw bad();
        long man = b.getLong(12), sig = b.getInt(20) & 0xffffffffL, data = 24 + man + sig;
        if (b.getLong(4) != 2 || man <= 0 || man > 128 << 20 || data > len) throw bad();
        byte[] m = new byte[(int) man];
        src.readAt(base + 24, m, 0, m.length);
        int block = 4096;
        long minor = 0;
        List<Proto> parts = new ArrayList<Proto>();
        for (Proto p = new Proto(m, 0, m.length); p.next(); ) {
            if (p.field == 3) block = (int) p.num;
            else if (p.field == 12) minor = p.num;
            else if (p.field == 13) parts.add(p.in());
        }
        // An incremental update holds only the difference to one exact older ROM.
        if (minor != 0) throw new Fail("E_ROM_DELTA");
        if (block <= 0 || block % Img.BLOCK != 0 || parts.isEmpty()) throw bad();
        List<Img> l = new ArrayList<Img>();
        for (Proto p : parts) l.add(part(src, base + data, len - data, block, p));
        return l;
    }

    private static Img part(Src src, long base, long len, int block, Proto p) throws IOException {
        String name = "";
        long size = 0;
        byte[] sha = null;
        List<Op> ops = new ArrayList<Op>();
        while (p.next()) {
            if (p.field == 1) name = p.text();
            else if (p.field == 7) { for (Proto i = p.in(); i.next(); ) if (i.field == 1) size = i.num; else if (i.field == 2) sha = i.bytes(); }
            else if (p.field == 11) throw new Fail("E_ROM_DELTA");
            else if (p.field == 8) {
                Op o = new Op();
                for (Proto i = p.in(); i.next(); ) {
                    if (i.field == 1) o.type = (int) i.num;
                    else if (i.field == 2) o.at = i.num;
                    else if (i.field == 3) o.len = i.num;
                    else if (i.field == 8) o.sha = i.bytes();
                    else if (i.field == 6) {
                        long start = 0, n = 0;
                        for (Proto e = i.in(); e.next(); ) if (e.field == 1) start = e.num; else if (e.field == 2) n = e.num;
                        if (o.block < 0) o.block = start; else if (start != o.block + o.blocks) throw new Fail("E_ROM_TYPE", name);
                        o.blocks += n;
                    }
                }
                if (o.type != OP_RAW && o.type != OP_BZ && o.type != OP_XZ && o.type != OP_ZERO && o.type != OP_DISCARD) throw new Fail(o.type == 14 ? "E_ROM_TYPE" : "E_ROM_DELTA", name);
                if (o.block < 0 || o.blocks <= 0 || o.at < 0 || o.len < 0 || o.at + o.len > len) throw bad();
                ops.add(o);
            }
        }
        Collections.sort(ops, new Comparator<Op>() { @Override public int compare(Op x, Op y) { return x.block < y.block ? -1 : x.block > y.block ? 1 : 0; } });
        long at = 0;
        for (Op o : ops) { if (o.block != at) throw new Fail("E_ROM_TYPE", name); at += o.blocks; }
        if (!name.matches("[A-Za-z0-9_-]+") || ops.isEmpty() || size <= 0 || (size + block - 1) / block != at) throw bad();
        return new Piece(name, size, sha, src, base, block, ops);
    }

    private static final class Piece extends Img {
        private final Src src; private final long base; private final int block; private final List<Op> ops;
        Piece(String name, long size, byte[] sha, Src src, long base, int block, List<Op> ops) { super(name, size); this.sha = sha; this.src = src; this.base = base; this.block = block; this.ops = ops; }

        private static boolean data(Op o) { return o.type != OP_ZERO && o.type != OP_DISCARD; }
        /** The last piece may reach past the end of the partition when that is not a whole block. */
        private long bytes(Op o) { return Math.min(o.blocks * block, size - o.block * block); }

        @Override long weight() { long n = 0; for (Op o : ops) n += o.len; return n; }

        @Override void check(Count c) throws IOException {
            byte[] b = new byte[1 << 18];
            for (Op o : ops) {
                if (!data(o)) continue;
                MessageDigest d = Io.sha();
                for (long k = 0; k < o.len; ) {
                    int n = (int) Math.min(b.length, o.len - k);
                    try { src.readAt(base + o.at + k, b, 0, n); } catch (java.io.EOFException e) { throw new Fail("E_ROM_DAMAGED", name); }
                    d.update(b, 0, n);
                    c.add(n);
                    k += n;
                }
                if (o.sha != null && !MessageDigest.isEqual(o.sha, d.digest())) throw new Fail("E_ROM_DAMAGED", name);
            }
        }

        @Override List<long[]> runs() {
            List<long[]> l = new ArrayList<long[]>();
            for (Op o : ops) {
                int kind = data(o) ? DATA : ZERO;
                long[] last = l.isEmpty() ? null : l.get(l.size() - 1);
                if (last != null && last[0] == kind) last[1] += bytes(o); else l.add(new long[] {kind, bytes(o)});
            }
            return l;
        }

        private InputStream one(Op o) throws IOException {
            InputStream raw = src.open(base + o.at, o.len);
            return o.type == OP_RAW ? raw : o.type == OP_BZ ? new Bz2(raw) : new XZInputStream(raw, 1 << 17);
        }

        @Override InputStream open() {
            return new InputStream() {
                private int next; private InputStream now; private long left;
                @Override public int read() throws IOException { byte[] b = new byte[1]; return read(b, 0, 1) < 0 ? -1 : b[0] & 255; }
                @Override public int read(byte[] b, int off, int len) throws IOException {
                    if (len == 0) return 0;
                    while (left == 0) {
                        if (next == ops.size()) return -1;
                        Op o = ops.get(next++);
                        if (!data(o)) continue;
                        try { now = one(o); } catch (Fail f) { throw f; } catch (IOException e) { throw new Fail("E_ROM_DAMAGED", name); }
                        left = bytes(o);
                    }
                    int n;
                    try { n = now.read(b, off, (int) Math.min(len, left)); } catch (Fail f) { throw f; } catch (IOException e) { throw new Fail("E_ROM_DAMAGED", name); }
                    if (n < 0) throw new Fail("E_ROM_DAMAGED", name);
                    left -= n;
                    return n;
                }
            };
        }

        @Override byte[] head() throws IOException {
            byte[] b = new byte[(int) Math.min(2048, size)];
            if (!data(ops.get(0))) return b;
            InputStream in = open();
            Io.readFully(in, b, 0, b.length);
            return b;
        }
    }
}
