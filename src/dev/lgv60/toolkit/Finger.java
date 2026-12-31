package dev.lgv60.toolkit;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.DialogInterface;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.security.keystore.KeyGenParameterSpec;
import dev.lgv60.toolkit.core.Fail;
import dev.lgv60.toolkit.core.Io;
import java.io.File;
import java.security.InvalidKeyException;
import java.security.KeyStore;
import java.util.concurrent.Executor;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

/**
 * Opens the admin panel with the phone's own lock: fingerprint, or the screen lock's PIN. The key lives in the phone's
 * secure hardware, which hands it out only after the phone has recognised its owner.
 */
final class Finger {
    interface Done { void done(byte[] secret, Fail problem); }

    private static final String KEY = "v60-admin", STORE = "AndroidKeyStore";
    private static final int STRONG = 15, WEAK = 255, PIN = 32768;

    private Finger() {}

    private static File file(Context c) { return new File(c.getFilesDir(), "finger.json"); }

    static boolean on(Context c) { return file(c).isFile(); }

    private static boolean allowed(Context c, int kind) {
        try {
            Object m = c.getSystemService(Class.forName("android.hardware.biometrics.BiometricManager"));
            if (Build.VERSION.SDK_INT >= 30) return (Integer) m.getClass().getMethod("canAuthenticate", int.class).invoke(m, kind) == 0;
            return (Integer) m.getClass().getMethod("canAuthenticate").invoke(m) == 0;
        } catch (Exception e) { return false; }
    }

    static boolean can(Context c) {
        if (Build.VERSION.SDK_INT < 29) return false;
        if (Build.VERSION.SDK_INT == 29) return allowed(c, WEAK);
        return ((KeyguardManager) c.getSystemService(Context.KEYGUARD_SERVICE)).isDeviceSecure();
    }

    static void off(Context c) {
        file(c).delete();
        try { KeyStore s = KeyStore.getInstance(STORE); s.load(null); s.deleteEntry(KEY); } catch (Exception gone) { /* nothing left to remove */ }
    }

    /** strict: the hardware itself asks for the owner. Otherwise only this app does, for phones whose fingerprint reader or key store cannot do more. */
    private static SecretKey make(Context c, boolean strict) throws Exception {
        off(c);
        KeyGenParameterSpec.Builder b = new KeyGenParameterSpec.Builder(KEY, 3).setBlockModes("GCM").setEncryptionPaddings("NoPadding").setKeySize(256);
        if (strict) {
            b.setUserAuthenticationRequired(true);
            if (Build.VERSION.SDK_INT >= 30) b.getClass().getMethod("setUserAuthenticationParameters", int.class, int.class).invoke(b, 0, 3);
        }
        KeyGenerator g = KeyGenerator.getInstance("AES", STORE);
        g.init(b.build());
        return g.generateKey();
    }

    /** Locks the secret behind the fingerprint. Call on the main thread. */
    static void lock(final Activity a, final byte[] secret, final String title, final String no, final Done d) {
        boolean strict = Build.VERSION.SDK_INT == 29 || allowed(a, STRONG) || !allowed(a, WEAK);
        try {
            Cipher c;
            try { c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.ENCRYPT_MODE, make(a, strict)); }
            catch (Exception e) {
                if (!strict) throw e;
                android.util.Log.w("V60Toolkit", "strict key", e);
                strict = false;
                c = Cipher.getInstance("AES/GCM/NoPadding");
                c.init(Cipher.ENCRYPT_MODE, make(a, false));
            }
            final boolean hard = strict;
            final Cipher ready = c;
            ask(a, title, no, hard ? c : null, new Done() {
                @Override public void done(byte[] none, Fail f) {
                    if (f != null) { off(a); d.done(null, f); return; }
                    try {
                        byte[] x = ready.doFinal(secret);
                        Io.writeText(file(a), new JSONObject().put("iv", Io.hex(ready.getIV())).put("data", Io.hex(x)).put("strict", hard).toString());
                        d.done(null, null);
                    } catch (Exception e) { android.util.Log.w("V60Toolkit", "finger lock", e); off(a); d.done(null, new Fail("E_FINGER")); }
                }
            });
        } catch (Exception e) { android.util.Log.w("V60Toolkit", "finger key", e); off(a); d.done(null, new Fail("E_FINGER")); }
    }

    /** Asks for the fingerprint and gives the secret back. Call on the main thread. */
    static void open(final Activity a, String title, String no, final Done d) {
        try {
            final JSONObject o = new JSONObject(Io.readText(file(a)));
            KeyStore s = KeyStore.getInstance(STORE);
            s.load(null);
            SecretKey k = (SecretKey) s.getKey(KEY, null);
            if (k == null) throw new InvalidKeyException("gone");
            final Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, k, new GCMParameterSpec(128, bytes(o.getString("iv"))));
            ask(a, title, no, o.optBoolean("strict") ? c : null, new Done() {
                @Override public void done(byte[] none, Fail f) {
                    if (f != null) { d.done(null, f); return; }
                    try { d.done(c.doFinal(bytes(o.getString("data"))), null); }
                    catch (Exception e) { android.util.Log.w("V60Toolkit", "finger open", e); off(a); d.done(null, new Fail("E_FINGER_CHANGED")); }
                }
            });
        } catch (Exception e) {
            // The screen lock or the fingerprints were changed, and Android threw the key away. The password still works.
            android.util.Log.w("V60Toolkit", "finger", e);
            off(a);
            d.done(null, new Fail("E_FINGER_CHANGED"));
        }
    }

    private static byte[] bytes(String h) {
        byte[] b = new byte[h.length() / 2];
        for (int i = 0; i < b.length; i++) b[i] = (byte) Integer.parseInt(h.substring(2 * i, 2 * i + 2), 16);
        return b;
    }

    private static void ask(Activity a, String title, String no, Cipher c, final Done d) {
        final Handler h = new Handler(Looper.getMainLooper());
        Executor main = new Executor() { @Override public void execute(Runnable r) { h.post(r); } };
        BiometricPrompt.Builder b = new BiometricPrompt.Builder(a).setTitle(title).setConfirmationRequired(false);
        if (Build.VERSION.SDK_INT >= 30) b.setAllowedAuthenticators((c != null ? STRONG : WEAK) | PIN);
        else b.setNegativeButton(no, main, new DialogInterface.OnClickListener() { @Override public void onClick(DialogInterface x, int w) { d.done(null, new Fail("E_CANCELLED")); } });
        BiometricPrompt.AuthenticationCallback back = new BiometricPrompt.AuthenticationCallback() {
            private boolean told;
            @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) { if (told) return; told = true; d.done(null, null); }
            @Override public void onAuthenticationError(int code, CharSequence text) {
                if (told) return;
                told = true;
                d.done(null, code == 5 || code == 10 || code == 13 ? new Fail("E_CANCELLED") : new Fail("E_FINGER_SAYS", String.valueOf(text)));
            }
        };
        if (c != null) b.build().authenticate(new BiometricPrompt.CryptoObject(c), new CancellationSignal(), main, back);
        else b.build().authenticate(new CancellationSignal(), main, back);
    }
}
