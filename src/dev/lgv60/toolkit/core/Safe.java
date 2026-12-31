package dev.lgv60.toolkit.core;

import java.io.DataInputStream;
import java.io.EOFException;
import java.io.FilterOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;
import javax.crypto.AEADBadTagException;
import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Locks a stream of any length with a password. The data is cut into 1 MB pieces, each sealed with AES-256-GCM.
 * The piece number and a "last piece" mark are part of every seal, so pieces cannot be changed, swapped, repeated
 * or cut off without the reader noticing. Every stream gets its own key, derived from the password's key.
 */
public final class Safe {
    private static final byte[] MAGIC = {'V', '6', '0', 'S', 'A', 'F', 'E', '1'};
    private static final int PIECE = 1 << 20, ROUNDS = 210000, HEAD = 8 + 4 + 16 + 8 + 16;

    private Safe() {}

    /** The key made from a password. It can be kept on the phone, so the password itself never is. */
    public static final class Key {
        public final byte[] salt;
        public final int rounds;
        final byte[] key;

        private Key(byte[] salt, int rounds, byte[] key) { this.salt = salt; this.rounds = rounds; this.key = key; }

        public static Key create(String password) throws IOException {
            if (password.length() < 8) throw new Fail("E_PASSWORD_SHORT");
            byte[] s = new byte[16];
            new SecureRandom().nextBytes(s);
            return derive(password, s, ROUNDS);
        }

        static Key derive(String password, byte[] salt, int rounds) throws IOException {
            if (rounds < 10000 || rounds > 5000000) throw new Fail("E_NOT_SAFE");
            try {
                PBEKeySpec p = new PBEKeySpec(password.toCharArray(), salt, rounds, 256);
                byte[] k = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(p).getEncoded();
                p.clearPassword();
                return new Key(salt, rounds, k);
            } catch (GeneralSecurityException e) { throw new IOException(e); }
        }

        public String store() { return Io.hex(salt) + ":" + rounds + ":" + Io.hex(key); }

        public static Key load(String s) {
            String[] f = s.split(":");
            return new Key(unhex(f[0]), Integer.parseInt(f[1]), unhex(f[2]));
        }

        private byte[] mark() throws IOException { return Arrays.copyOf(mac(key, "check".getBytes("UTF-8")), 8); }
    }

    static byte[] unhex(String s) {
        byte[] b = new byte[s.length() / 2];
        for (int i = 0; i < b.length; i++) b[i] = (byte) Integer.parseInt(s.substring(2 * i, 2 * i + 2), 16);
        return b;
    }

    private static byte[] mac(byte[] key, byte[] data) throws IOException {
        try {
            Mac m = Mac.getInstance("HmacSHA256");
            m.init(new SecretKeySpec(key, "HmacSHA256"));
            return m.doFinal(data);
        } catch (GeneralSecurityException e) { throw new IOException(e); }
    }

    private static Cipher cipher(int mode, byte[] key, int piece, boolean last) throws GeneralSecurityException {
        byte[] iv = ByteBuffer.allocate(12).putInt(0).putInt(piece).putInt(last ? 1 : 0).array();
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(mode, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, iv));
        return c;
    }

    /** Everything written comes out locked. close() writes the last piece; without it the file counts as cut off. */
    public static OutputStream lock(final OutputStream out, Key k) throws IOException {
        byte[] id = new byte[16];
        new SecureRandom().nextBytes(id);
        out.write(ByteBuffer.allocate(HEAD).put(MAGIC).putInt(k.rounds).put(k.salt).put(k.mark()).put(id).array());
        final byte[] key = mac(k.key, id);
        return new FilterOutputStream(out) {
            private final byte[] buf = new byte[PIECE];
            private int n, piece;
            private boolean closed;

            @Override public void write(int b) throws IOException { write(new byte[] {(byte) b}, 0, 1); }
            @Override public void write(byte[] b, int off, int len) throws IOException {
                while (len > 0) {
                    if (n == PIECE) seal(false);
                    int k = Math.min(len, PIECE - n);
                    System.arraycopy(b, off, buf, n, k);
                    n += k; off += k; len -= k;
                }
            }
            private void seal(boolean last) throws IOException {
                try { out.write(cipher(Cipher.ENCRYPT_MODE, key, piece++, last).doFinal(buf, 0, n)); } catch (GeneralSecurityException e) { throw new IOException(e); }
                n = 0;
            }
            @Override public void flush() throws IOException { out.flush(); }
            @Override public void close() throws IOException { if (closed) return; closed = true; seal(true); out.close(); }
        };
    }

    /** Opens a locked stream. known is this phone's own key; password is asked for only when that key does not fit. */
    public static InputStream open(InputStream in, Key known, String password) throws IOException {
        DataInputStream d = new DataInputStream(in);
        byte[] h = new byte[HEAD];
        try { d.readFully(h); } catch (EOFException e) { throw new Fail("E_NOT_SAFE"); }
        ByteBuffer b = ByteBuffer.wrap(h);
        byte[] magic = new byte[8], salt = new byte[16], mark = new byte[8], id = new byte[16];
        b.get(magic);
        int rounds = b.getInt();
        b.get(salt).get(mark).get(id);
        if (!Arrays.equals(magic, MAGIC)) throw new Fail("E_NOT_SAFE");
        Key k = known != null && Arrays.equals(known.salt, salt) && known.rounds == rounds ? known : null;
        if (k == null) {
            if (password == null || password.isEmpty()) throw new Fail("E_NEED_PASSWORD");
            k = Key.derive(password, salt, rounds);
        }
        if (!MessageDigest.isEqual(k.mark(), mark)) throw new Fail("E_BAD_PASSWORD");
        return new Reader(d, mac(k.key, id));
    }

    private static final class Reader extends InputStream {
        private final DataInputStream in;
        private final byte[] key;
        private byte[] now = new byte[PIECE + 16], next = new byte[PIECE + 16], plain = new byte[0];
        private int nextLen, pos, piece;
        private boolean ended;

        Reader(DataInputStream in, byte[] key) throws IOException { this.in = in; this.key = key; nextLen = fill(next); }

        private int fill(byte[] b) throws IOException {
            int n = 0, r;
            while (n < b.length && (r = in.read(b, n, b.length - n)) > 0) n += r;
            return n;
        }

        private boolean more() throws IOException {
            if (ended) return false;
            byte[] t = now; now = next; next = t;
            int len = nextLen;
            nextLen = len == now.length ? fill(next) : 0;
            boolean last = nextLen == 0;
            try { plain = cipher(Cipher.DECRYPT_MODE, key, piece++, last).doFinal(now, 0, len); }
            catch (AEADBadTagException e) { throw new Fail("E_SAFE_DAMAGED"); }
            catch (GeneralSecurityException e) { throw new Fail("E_SAFE_DAMAGED"); }
            pos = 0;
            ended = last;
            return true;
        }

        @Override public int read() throws IOException { byte[] b = new byte[1]; return read(b, 0, 1) < 0 ? -1 : b[0] & 255; }
        @Override public int read(byte[] b, int off, int len) throws IOException {
            if (len == 0) return 0;
            while (pos == plain.length) if (!more()) return -1;
            int n = Math.min(len, plain.length - pos);
            System.arraycopy(plain, pos, b, off, n);
            pos += n;
            return n;
        }
        @Override public void close() throws IOException { in.close(); }
    }
}
