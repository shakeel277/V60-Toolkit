package dev.lgv60.toolkit.core;

import java.io.File;
import java.io.IOException;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import javax.crypto.AEADBadTagException;
import javax.crypto.Cipher;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Keeps the GitHub token on the owner's phone, locked with the admin password. The password itself is
 * never stored: a wrong one simply fails to open the token.
 */
public final class Vault {
    private static final int ROUNDS = 210000, FREE_TRIES = 5;
    private final File file;

    public Vault(File file) { this.file = file; }

    public boolean exists() { return file.isFile(); }

    public void save(String password, JSONObject secret) throws IOException, JSONException {
        if (password.length() < 8) throw new Fail("E_PASSWORD_SHORT");
        byte[] salt = new byte[16], iv = new byte[12];
        SecureRandom r = new SecureRandom();
        r.nextBytes(salt);
        r.nextBytes(iv);
        try {
            Cipher c = cipher(Cipher.ENCRYPT_MODE, password, salt, iv, ROUNDS);
            byte[] d = c.doFinal(secret.toString().getBytes("UTF-8"));
            Io.writeText(file, new JSONObject().put("v", 1).put("rounds", ROUNDS).put("salt", Io.hex(salt)).put("iv", Io.hex(iv)).put("data", Io.hex(d)).put("misses", 0).put("until", 0L).toString());
        } catch (GeneralSecurityException e) { throw new IOException(e); }
    }

    /** After five wrong passwords each further one costs a longer wait. */
    public JSONObject open(String password, long now) throws IOException, JSONException {
        if (!exists()) throw new Fail("E_NO_ADMIN");
        JSONObject o = new JSONObject(Io.readText(file));
        long until = o.optLong("until");
        if (now < until && until - now <= 3600000L) throw new Fail("E_WAIT", Long.toString((until - now + 999) / 1000));
        try {
            Cipher c = cipher(Cipher.DECRYPT_MODE, password, unhex(o.getString("salt")), unhex(o.getString("iv")), o.getInt("rounds"));
            JSONObject s = new JSONObject(new String(c.doFinal(unhex(o.getString("data"))), "UTF-8"));
            if (o.optInt("misses") > 0) Io.writeText(file, o.put("misses", 0).put("until", 0L).toString());
            return s;
        } catch (AEADBadTagException wrong) {
            int m = o.optInt("misses") + 1;
            long wait = m < FREE_TRIES ? 0 : Math.min(3600000L, 30000L << Math.min(7, m - FREE_TRIES));
            Io.writeText(file, o.put("misses", m).put("until", wait == 0 ? 0L : now + wait).toString());
            throw new Fail("E_BAD_PASSWORD");
        } catch (GeneralSecurityException e) { throw new IOException(e); }
    }

    public void delete() { file.delete(); }

    private static Cipher cipher(int mode, String password, byte[] salt, byte[] iv, int rounds) throws GeneralSecurityException {
        PBEKeySpec spec = new PBEKeySpec(password.toCharArray(), salt, rounds, 256);
        byte[] key = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
        spec.clearPassword();
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(mode, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, iv));
        return c;
    }

    private static byte[] unhex(String s) {
        byte[] b = new byte[s.length() / 2];
        for (int i = 0; i < b.length; i++) b[i] = (byte) Integer.parseInt(s.substring(2 * i, 2 * i + 2), 16);
        return b;
    }
}
