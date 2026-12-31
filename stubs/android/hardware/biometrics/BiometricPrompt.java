package android.hardware.biometrics;

import android.content.Context;
import android.content.DialogInterface;
import android.os.CancellationSignal;
import java.util.concurrent.Executor;
import javax.crypto.Cipher;

/** Only the shape of Android's own class (Android 9 and newer), so the app can be compiled. It is not put into the app. */
public class BiometricPrompt {
    public static class Builder {
        public Builder(Context c) {}
        public Builder setTitle(CharSequence s) { return this; }
        public Builder setSubtitle(CharSequence s) { return this; }
        public Builder setNegativeButton(CharSequence s, Executor e, DialogInterface.OnClickListener l) { return this; }
        /** Android 11 and newer. */
        public Builder setAllowedAuthenticators(int a) { return this; }
        /** Android 10 and newer. */
        public Builder setConfirmationRequired(boolean on) { return this; }
        public BiometricPrompt build() { return null; }
    }
    public static class CryptoObject {
        public CryptoObject(Cipher c) {}
        public Cipher getCipher() { return null; }
    }
    public static class AuthenticationResult { public CryptoObject getCryptoObject() { return null; } }
    public abstract static class AuthenticationCallback {
        public void onAuthenticationError(int code, CharSequence text) {}
        public void onAuthenticationHelp(int code, CharSequence text) {}
        public void onAuthenticationSucceeded(AuthenticationResult r) {}
        public void onAuthenticationFailed() {}
    }
    public void authenticate(CryptoObject c, CancellationSignal s, Executor e, AuthenticationCallback b) {}
    public void authenticate(CancellationSignal s, Executor e, AuthenticationCallback b) {}
}
