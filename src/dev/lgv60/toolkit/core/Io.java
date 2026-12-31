package dev.lgv60.toolkit.core;

import java.io.ByteArrayOutputStream;
import java.io.Closeable;
import java.io.EOFException;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

public final class Io {
    public static final int BUF = 256 * 1024;

    private Io() {}

    public static byte[] readAll(InputStream in) throws IOException {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        byte[] b = new byte[16384];
        int n;
        while ((n = in.read(b)) > 0) o.write(b, 0, n);
        return o.toByteArray();
    }

    public static void readFully(InputStream in, byte[] b, int off, int len) throws IOException {
        while (len > 0) {
            int n = in.read(b, off, len);
            if (n < 0) throw new EOFException();
            off += n;
            len -= n;
        }
    }

    public static MessageDigest sha() {
        try { return MessageDigest.getInstance("SHA-256"); } catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }

    public static String hex(byte[] d) {
        StringBuilder s = new StringBuilder(d.length * 2);
        for (int i = 0; i < d.length; i++) {
            s.append(Character.forDigit((d[i] >> 4) & 15, 16)).append(Character.forDigit(d[i] & 15, 16));
        }
        return s.toString();
    }

    public static String shaOf(InputStream in, Job job) throws IOException {
        MessageDigest m = sha();
        byte[] b = new byte[BUF];
        int n;
        while ((n = in.read(b)) > 0) {
            if (job != null) job.check();
            m.update(b, 0, n);
        }
        return hex(m.digest());
    }

    public static String shaOf(File f, Job job) throws IOException {
        FileInputStream in = new FileInputStream(f);
        try { return shaOf(in, job); } finally { close(in); }
    }

    public static String shaOf(String text) {
        try { return hex(sha().digest(text.getBytes("UTF-8"))); } catch (java.io.UnsupportedEncodingException e) { throw new IllegalStateException(e); }
    }

    public static void writeText(File f, String s) throws IOException {
        File tmp = new File(f.getPath() + ".tmp");
        FileOutputStream o = new FileOutputStream(tmp);
        try { o.write(s.getBytes("UTF-8")); o.getFD().sync(); } finally { close(o); }
        if (!tmp.renameTo(f)) { f.delete(); if (!tmp.renameTo(f)) throw new Fail("E_WRITE", f.getName()); }
    }

    public static String readText(File f) throws IOException {
        FileInputStream in = new FileInputStream(f);
        try { return new String(readAll(in), "UTF-8"); } finally { close(in); }
    }

    public static void close(Closeable c) { if (c != null) try { c.close(); } catch (IOException ignored) { } }
}
