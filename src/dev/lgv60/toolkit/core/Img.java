package dev.lgv60.toolkit.core;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.security.MessageDigest;
import java.util.List;

/** The content of one partition inside a ROM, read piece by piece and never unpacked to the storage first. */
public abstract class Img {
    /** The kinds of stretch: bytes that open() gives, zeros, and blocks the image leaves as they are. */
    static final int DATA = 0, ZERO = 1, SKIP = 2;
    static final int BLOCK = 4096;

    /** The partition without its slot, such as boot. */
    public final String name;
    /** Bytes on the partition. For an Android sparse image this is the unpacked size. */
    public long size;
    /** What the ROM says the finished partition must hash to, or null. */
    byte[] sha;

    Img(String name, long size) { this.name = name; this.size = size; }

    /** How many bytes check() reads. */
    abstract long weight();
    /** Reads the image's own check values. After this runs() is known. */
    abstract void check(Count c) throws IOException;
    /** {kind, bytes} in order. All but the last are whole blocks. */
    abstract List<long[]> runs();
    abstract InputStream open() throws IOException;
    /** The first bytes, for recognising the image. */
    abstract byte[] head() throws IOException;

    /** Counts work over several images. */
    static final class Count {
        private final Job job; private final long total; private long at, told;
        String name = "", dev = ""; long done, size;
        Count(Job job, long total) { this.job = job; this.total = total; }
        void next(String name, long size) { this.name = name; this.dev = name; this.size = size; done = 0; }
        void add(long n) throws IOException {
            job.check();
            at += n;
            done += n;
            if (at - told < 1 << 20 && at < total) return;
            told = at;
            job.emit("bytes", "name", name, "dev", dev, "done", done, "size", size, "all", Math.min(at, total), "total", total);
        }
    }

    /** Writes the unpacked image to a file and checks it. */
    public void save(File out, Count c) throws IOException {
        File tmp = new File(out.getPath() + ".part");
        boolean ok = false;
        FileOutputStream o = new FileOutputStream(tmp);
        InputStream in = new Ahead(open());
        try {
            MessageDigest d = Io.sha();
            byte[] b = new byte[1 << 20], zero = new byte[1 << 20];
            for (long[] r : runs()) {
                long left = r[1];
                while (left > 0) {
                    int n = (int) Math.min(left, b.length);
                    byte[] from = zero;
                    if (r[0] == DATA) { try { Io.readFully(in, b, 0, n); } catch (java.io.EOFException e) { throw new Fail("E_ROM_DAMAGED", name); } from = b; }
                    d.update(from, 0, n);
                    try { o.write(from, 0, n); } catch (IOException e) { throw new Fail("E_WRITE", name); }
                    c.add(n);
                    left -= n;
                }
            }
            if (sha != null && !MessageDigest.isEqual(sha, d.digest())) throw new Fail("E_ROM_DAMAGED", name);
            try { o.getFD().sync(); o.close(); } catch (IOException e) { throw new Fail("E_WRITE", name); }
            out.delete();
            if (!tmp.renameTo(out)) throw new Fail("E_WRITE", name);
            ok = true;
        } finally { Io.close(in); Io.close(o); if (!ok) tmp.delete(); }
    }
}
