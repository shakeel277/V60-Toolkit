package dev.lgv60.toolkit.core;

import java.io.IOException;
import java.io.InputStream;

/** Unpacks bzip2, which ROM packages use for some of their pieces and Android has no class for. */
final class Bz2 extends InputStream {
    private final InputStream in;
    private final byte[] buf = new byte[8192];
    private int at, end, bits, count;
    private final int[] tt;
    private int left, pos, run, last = -1, repeat;
    private int crc, want, all;
    private boolean done, runEnd;
    private static final int[] CRC = new int[256];
    static { for (int i = 0; i < 256; i++) { int c = i << 24; for (int k = 0; k < 8; k++) c = c < 0 ? c << 1 ^ 0x04c11db7 : c << 1; CRC[i] = c; } }

    Bz2(InputStream in) throws IOException {
        this.in = in;
        if (get(8) != 'B' || get(8) != 'Z' || get(8) != 'h') throw bad();
        int n = get(8) - '0';
        if (n < 1 || n > 9) throw bad();
        tt = new int[n * 100000];
        block();
    }

    private static Fail bad() { return new Fail("E_ROM_DAMAGED", "bzip2"); }

    private int get(int n) throws IOException {
        while (count < n) {
            if (at == end) { end = in.read(buf); at = 0; if (end <= 0) throw bad(); }
            bits = bits << 8 | buf[at++] & 255;
            count += 8;
        }
        count -= n;
        int r = bits >>> count;
        bits &= (1 << count) - 1;
        return r;
    }

    private void block() throws IOException {
        int a = get(24), b = get(24);
        if (a == 0x177245 && b == 0x385090) {
            int sum = get(16) << 16 | get(16);
            if (sum != all) throw bad();
            done = true;
            return;
        }
        if (a != 0x314159 || b != 0x265359) throw bad();
        want = get(16) << 16 | get(16);
        if (get(1) != 0) throw bad();
        int orig = get(24), used = get(16), n = 0;
        int[] sym = new int[256];
        for (int i = 0; i < 16; i++) if ((used & 0x8000 >> i) != 0) { int m = get(16); for (int k = 0; k < 16; k++) if ((m & 0x8000 >> k) != 0) sym[n++] = i * 16 + k; }
        int groups = get(3), sel = get(15), alpha = n + 2;
        if (n == 0 || groups < 2 || groups > 6 || sel < 1) throw bad();
        int[] order = {0, 1, 2, 3, 4, 5};
        byte[] choice = new byte[sel];
        for (int i = 0; i < sel; i++) {
            int k = 0;
            while (get(1) == 1) if (++k >= groups) throw bad();
            int v = order[k];
            System.arraycopy(order, 0, order, 1, k);
            order[0] = v;
            choice[i] = (byte) v;
        }
        int[][] limit = new int[groups][], base = new int[groups][], perm = new int[groups][];
        for (int g = 0; g < groups; g++) {
            int[] len = new int[alpha];
            int l = get(5);
            for (int i = 0; i < alpha; i++) {
                while (true) { if (l < 1 || l > 20) throw bad(); if (get(1) == 0) break; l += get(1) == 0 ? 1 : -1; }
                len[i] = l;
            }
            int[] lim = new int[22], bas = new int[22], per = new int[alpha], num = new int[22];
            int p = 0, code = 0;
            for (int k = 1; k <= 20; k++) {
                for (int i = 0; i < alpha; i++) if (len[i] == k) { per[p++] = i; num[k]++; }
                bas[k] = p - num[k] - code;
                code += num[k];
                lim[k] = code - 1;
                code <<= 1;
            }
            lim[21] = Integer.MAX_VALUE;
            limit[g] = lim; base[g] = bas; perm[g] = per;
        }
        int[] freq = new int[256];
        int total = 0, s = -1, inGroup = 0, weight = 1, runs = 0;
        int[] lim = null, bas = null, per = null;
        while (true) {
            if (inGroup == 0) { if (++s >= sel) throw bad(); int g = choice[s]; lim = limit[g]; bas = base[g]; per = perm[g]; inGroup = 50; }
            inGroup--;
            int k = 1, code = get(1);
            while (code > lim[k]) { if (++k > 20) throw bad(); code = code << 1 | get(1); }
            int x = code + bas[k];
            if (x < 0 || x >= alpha) throw bad();
            x = per[x];
            if (x <= 1) { runs += weight << x; weight <<= 1; if (runs > tt.length) throw bad(); continue; }
            if (runs > 0) {
                if (total + runs > tt.length) throw bad();
                int v = sym[0];
                freq[v] += runs;
                while (runs-- > 0) tt[total++] = v;
                runs = 0;
                weight = 1;
            }
            if (x == alpha - 1) break;
            if (total >= tt.length) throw bad();
            int v = sym[x - 1];
            System.arraycopy(sym, 0, sym, 1, x - 1);
            sym[0] = v;
            freq[v]++;
            tt[total++] = v;
        }
        if (orig >= total) throw bad();
        int sum = 0;
        for (int i = 0; i < 256; i++) { int f = freq[i]; freq[i] = sum; sum += f; }
        for (int i = 0; i < total; i++) { int v = tt[i] & 255; tt[freq[v]++] |= i << 8; }
        pos = tt[orig] >>> 8;
        left = total;
        run = 0;
        last = -1;
        repeat = 0;
        runEnd = false;
        crc = -1;
    }

    @Override public int read() throws IOException { byte[] b = new byte[1]; return read(b, 0, 1) < 0 ? -1 : b[0] & 255; }

    @Override public int read(byte[] b, int off, int len) throws IOException {
        int n = 0;
        while (n < len && !done) {
            if (repeat > 0) {
                int k = Math.min(repeat, len - n);
                for (int i = 0; i < k; i++) { b[off + n++] = (byte) last; crc = crc << 8 ^ CRC[crc >>> 24 ^ last]; }
                repeat -= k;
                continue;
            }
            if (left == 0) {
                if (~crc != want) throw bad();
                all = (all << 1 | all >>> 31) ^ want;
                block();
                continue;
            }
            int e = tt[pos], v = e & 255;
            pos = e >>> 8;
            left--;
            if (run == 4) { repeat = v; run = 0; runEnd = true; continue; }
            if (v == last && !runEnd) run++; else { run = 1; last = v; }
            runEnd = false;
            b[off + n++] = (byte) v;
            crc = crc << 8 ^ CRC[crc >>> 24 ^ v];
        }
        return n == 0 && len > 0 ? -1 : n;
    }
}
