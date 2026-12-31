package dev.lgv60.toolkit.core;

import java.io.Closeable;
import java.io.EOFException;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;

/** A file the user picked. Reads at any position, which sideload needs. */
public final class Src implements Closeable {
    public final String name;
    public final long size;
    private final FileChannel ch;
    private final Closeable owner;

    public Src(String name, FileInputStream in, Closeable owner) throws IOException {
        this.name = name;
        this.ch = in.getChannel();
        this.size = ch.size();
        this.owner = owner;
    }

    public static Src of(File f) throws IOException { return new Src(f.getName(), new FileInputStream(f), null); }

    public void readAt(long pos, byte[] b, int off, int len) throws IOException {
        ByteBuffer bb = ByteBuffer.wrap(b, off, len);
        while (bb.hasRemaining()) {
            int n = ch.read(bb, pos);
            if (n < 0) throw new EOFException();
            pos += n;
        }
    }

    public InputStream open() { return open(0, size); }

    public InputStream open(final long from, final long len) {
        final long end = from + len;
        return new InputStream() {
            private long pos = from;
            @Override public int read() throws IOException {
                byte[] one = new byte[1];
                return read(one, 0, 1) < 0 ? -1 : one[0] & 255;
            }
            @Override public int read(byte[] b, int off, int len) throws IOException {
                if (len == 0) return 0;
                if (pos >= end) return -1;
                int n = (int) Math.min(len, end - pos);
                readAt(pos, b, off, n);
                pos += n;
                return n;
            }
        };
    }

    @Override public void close() { Io.close(ch); Io.close(owner); }
}
