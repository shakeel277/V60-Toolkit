package dev.lgv60.toolkit.core;

import java.io.IOException;
import java.util.HashSet;
import java.util.Set;

/**
 * Follows a tar stream as it passes by. It counts the files, makes sure the archive is whole, and refuses entries
 * that would be written outside the app's own folder, because the archive is later unpacked as root.
 */
final class Tar {
    int files;
    private final byte[] head = new byte[512];
    private int have;
    private long skip;
    private byte[] meta;
    private int metaAt;
    private char metaType;
    private String longName, longLink;
    private int zeros;
    private final Set<String> links = new HashSet<String>();

    void feed(byte[] b, int off, int len) throws IOException {
        while (len > 0) {
            if (skip > 0) {
                int n = (int) Math.min(skip, len);
                if (meta != null) for (int i = 0; i < n && metaAt < meta.length; i++) meta[metaAt++] = b[off + i];
                skip -= n; off += n; len -= n;
                if (skip == 0 && meta != null) endMeta();
                continue;
            }
            int n = Math.min(512 - have, len);
            System.arraycopy(b, off, head, have, n);
            have += n; off += n; len -= n;
            if (have == 512) { have = 0; header(); }
        }
    }

    /** True once the two empty blocks that end every tar have come by. */
    boolean whole() { return zeros >= 2 && have == 0 && skip == 0; }

    private void header() throws IOException {
        boolean empty = true;
        for (int i = 0; i < 512; i++) if (head[i] != 0) { empty = false; break; }
        if (empty) { zeros++; return; }
        if (zeros > 0) throw new Fail("E_APP_DAMAGED");
        int sum = 0;
        for (int i = 0; i < 512; i++) sum += i >= 148 && i < 156 ? 32 : head[i] & 255;
        if (number(148, 8) != sum) throw new Fail("E_APP_DAMAGED");
        long size = number(124, 12);
        if (size < 0) throw new Fail("E_APP_DAMAGED");
        char type = (char) (head[156] == 0 ? '0' : head[156]);
        if (type == 'L' || type == 'K' || type == 'x' || type == 'g') {
            if (size > 1 << 20) throw new Fail("E_APP_DAMAGED");
            meta = new byte[(int) size];
            metaAt = 0;
            metaType = type;
            skip = pad(size);
            if (skip == 0) endMeta();
            return;
        }
        String name = longName, link = longLink;
        longName = longLink = null;
        if (name == null) {
            String prefix = text(257, 5).equals("ustar") && head[262] == 0 ? text(345, 155) : "";
            name = (prefix.isEmpty() ? "" : prefix + "/") + text(0, 100);
        }
        if (link == null) link = text(157, 100);
        String clean = inside(name);
        for (int i = clean.indexOf('/'); i > 0; i = clean.indexOf('/', i + 1)) if (links.contains(clean.substring(0, i))) throw new Fail("E_APP_UNSAFE");
        if (type == '2') links.add(clean);
        else if (links.contains(clean)) throw new Fail("E_APP_UNSAFE");
        if (type == '1') inside(link);
        if (type == '0' || type == '1' || type == '7' || type == 'S') files++;
        else if (type != '2' && type != '5' && type != '6') throw new Fail("E_APP_UNSAFE");
        skip = type == '1' || type == '2' || type == '5' || type == '6' ? 0 : pad(size);
    }

    private static String inside(String n) throws Fail {
        StringBuilder s = new StringBuilder();
        if (n.startsWith("/")) throw new Fail("E_APP_UNSAFE");
        for (String p : n.split("/")) {
            if (p.isEmpty() || p.equals(".")) continue;
            if (p.equals("..")) throw new Fail("E_APP_UNSAFE");
            s.append(s.length() > 0 ? "/" : "").append(p);
        }
        return s.toString();
    }

    private void endMeta() throws IOException {
        byte[] m = meta;
        meta = null;
        String s = new String(m, "UTF-8");
        if (metaType == 'L') longName = s.replace("\0", "");
        else if (metaType == 'K') longLink = s.replace("\0", "");
        else if (metaType == 'x') {
            int i = 0;
            while (i < m.length) {
                int sp = i;
                while (sp < m.length && m[sp] != ' ') sp++;
                int n;
                try { n = Integer.parseInt(new String(m, i, sp - i, "UTF-8")); } catch (NumberFormatException e) { break; }
                if (n <= 0 || i + n > m.length) break;
                String r = new String(m, sp + 1, i + n - sp - 2, "UTF-8");
                if (r.startsWith("path=")) longName = r.substring(5);
                if (r.startsWith("linkpath=")) longLink = r.substring(9);
                if (r.startsWith("size=")) throw new Fail("E_APP_UNSAFE");
                i += n;
            }
        }
    }

    private static long pad(long n) { return (n + 511) / 512 * 512; }

    private String text(int off, int len) throws IOException {
        int n = 0;
        while (n < len && head[off + n] != 0) n++;
        return new String(head, off, n, "UTF-8");
    }

    private long number(int off, int len) {
        if ((head[off] & 0x80) != 0) {
            long v = head[off] & 0x7f;
            for (int i = 1; i < len; i++) v = v << 8 | head[off + i] & 255;
            return v;
        }
        long v = 0;
        for (int i = 0; i < len; i++) { int c = head[off + i]; if (c >= '0' && c <= '7') v = v * 8 + c - '0'; else if (v > 0 || c != ' ' && c != 0) break; }
        return v;
    }
}
