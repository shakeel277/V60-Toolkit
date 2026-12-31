package dev.lgv60.toolkit.core;

import java.io.ByteArrayOutputStream;

/** Plain Base64, the same on Android and in the tests. */
public final class Base64 {
    private static final String A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

    private Base64() {}

    public static String encode(byte[] d) {
        StringBuilder s = new StringBuilder(d.length * 4 / 3 + 4);
        for (int i = 0; i < d.length; i += 3) {
            int v = (d[i] & 255) << 16 | (i + 1 < d.length ? (d[i + 1] & 255) << 8 : 0) | (i + 2 < d.length ? d[i + 2] & 255 : 0);
            s.append(A.charAt(v >> 18)).append(A.charAt(v >> 12 & 63));
            s.append(i + 1 < d.length ? A.charAt(v >> 6 & 63) : '=').append(i + 2 < d.length ? A.charAt(v & 63) : '=');
        }
        return s.toString();
    }

    public static byte[] decode(String s) {
        int[] map = new int[128];
        for (int i = 0; i < 128; i++) map[i] = -1;
        for (int i = 0; i < 64; i++) map[A.charAt(i)] = i;
        ByteArrayOutputStream o = new ByteArrayOutputStream(s.length() * 3 / 4);
        int v = 0, bits = 0;
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c >= 128 || map[c] < 0) continue;
            v = v << 6 | map[c];
            bits += 6;
            if (bits >= 8) { bits -= 8; o.write(v >> bits & 255); }
        }
        return o.toByteArray();
    }
}
