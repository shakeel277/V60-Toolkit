package dev.lgv60.toolkit.core;

import java.io.IOException;
import java.io.InputStream;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.TimeUnit;

/** Unpacks in a second thread while the first one waits for the cable, so that neither slows the other down. */
final class Ahead extends InputStream {
    private static final byte[] END = new byte[0];
    private final BlockingQueue<byte[]> full = new ArrayBlockingQueue<byte[]>(6);
    private volatile IOException broken;
    private volatile boolean closed;
    private byte[] now = END;
    private int at;
    private boolean ended;

    Ahead(final InputStream in) {
        Thread t = new Thread("unpack") {
            @Override public void run() {
                try {
                    while (!closed) {
                        byte[] b = new byte[1 << 20];
                        int n = 0, k;
                        while (n < b.length && (k = in.read(b, n, b.length - n)) >= 0) n += k;
                        if (n == 0) break;
                        put(n == b.length ? b : java.util.Arrays.copyOf(b, n));
                        if (n < b.length) break;
                    }
                } catch (IOException e) { broken = e; } catch (RuntimeException e) { broken = new Fail("E_ROM_DAMAGED", String.valueOf(e)); } finally { put(END); Io.close(in); }
            }
        };
        t.setDaemon(true);
        t.start();
    }

    private void put(byte[] b) {
        try { while (!closed && !full.offer(b, 200, TimeUnit.MILLISECONDS)) { } } catch (InterruptedException ignored) { }
    }

    @Override public int read() throws IOException { byte[] b = new byte[1]; return read(b, 0, 1) < 0 ? -1 : b[0] & 255; }

    @Override public int read(byte[] b, int off, int len) throws IOException {
        if (ended) return -1;
        while (at == now.length) {
            try { now = full.take(); } catch (InterruptedException e) { throw new Fail("E_CANCELLED"); }
            at = 0;
            if (now == END) { ended = true; if (broken != null) throw broken; return -1; }
        }
        int n = Math.min(len, now.length - at);
        System.arraycopy(now, at, b, off, n);
        at += n;
        return n;
    }

    @Override public void close() { closed = true; full.clear(); }
}
