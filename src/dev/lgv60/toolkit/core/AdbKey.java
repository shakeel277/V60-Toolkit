package dev.lgv60.toolkit.core;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.math.BigInteger;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPrivateCrtKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.security.spec.RSAPublicKeySpec;
import javax.crypto.Cipher;

/** This app's own ADB key, the one the other phone asks its owner to allow. */
public final class AdbKey {
    private static final byte[] SHA1_PREFIX = {0x30, 0x21, 0x30, 0x09, 0x06, 0x05, 0x2b, 0x0e, 0x03, 0x02, 0x1a, 0x05, 0x00, 0x04, 0x14};
    private final RSAPrivateCrtKey key;

    private AdbKey(RSAPrivateCrtKey key) { this.key = key; }

    public static AdbKey load(File f) throws IOException {
        try {
            if (f.isFile()) {
                FileInputStream in = new FileInputStream(f);
                try { return of(Io.readAll(in)); } catch (GeneralSecurityException broken) { f.delete(); } finally { Io.close(in); }
            }
            KeyPairGenerator g = KeyPairGenerator.getInstance("RSA");
            g.initialize(2048);
            byte[] enc = g.generateKeyPair().getPrivate().getEncoded();
            FileOutputStream o = new FileOutputStream(f);
            try { o.write(enc); } finally { Io.close(o); }
            return of(enc);
        } catch (GeneralSecurityException e) { throw new IOException(e); }
    }

    public static AdbKey of(byte[] pkcs8) throws GeneralSecurityException {
        return new AdbKey((RSAPrivateCrtKey) KeyFactory.getInstance("RSA").generatePrivate(new PKCS8EncodedKeySpec(pkcs8)));
    }

    public byte[] sign(byte[] token) throws IOException {
        try {
            Cipher c = Cipher.getInstance("RSA/ECB/PKCS1Padding");
            c.init(Cipher.ENCRYPT_MODE, key);
            c.update(SHA1_PREFIX);
            return c.doFinal(token);
        } catch (GeneralSecurityException e) { throw new IOException(e); }
    }

    /** The public key in the layout adbd stores: word count, n0inv, modulus, R squared, exponent. */
    public byte[] publicBlob() {
        BigInteger n = key.getModulus(), b32 = BigInteger.ONE.shiftLeft(32);
        ByteBuffer o = ByteBuffer.allocate(524).order(ByteOrder.LITTLE_ENDIAN);
        o.putInt(64);
        o.putInt(b32.subtract(n.mod(b32).modInverse(b32)).intValue());
        little(o, n);
        little(o, BigInteger.ONE.shiftLeft(4096).mod(n));
        o.putInt(key.getPublicExponent().intValue());
        return o.array();
    }

    private static void little(ByteBuffer o, BigInteger v) {
        byte[] be = v.toByteArray();
        for (int i = 0; i < 256; i++) { int k = be.length - 1 - i; o.put(k >= 0 ? be[k] : 0); }
    }

    public byte[] publicLine() throws IOException { return (Base64.encode(publicBlob()) + " v60toolkit@phone\0").getBytes("UTF-8"); }

    public java.security.PublicKey publicKey() throws GeneralSecurityException {
        return KeyFactory.getInstance("RSA").generatePublic(new RSAPublicKeySpec(key.getModulus(), key.getPublicExponent()));
    }
}
