package dev.lgv60.toolkit;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.util.Base64;
import java.io.IOException;
import java.io.OutputStream;
import org.json.JSONObject;
import dev.lgv60.toolkit.core.Fail;

/**
 * Screenshot Studio exports a bounded PNG into an explicitly selected new SAF
 * document. The Engine owns that single-use document token. No network, shared
 * directory, clipboard, raw screenshot, or persistent permission is involved.
 */
final class PremiumGuides {
    private static final String PREFIX = "data:image/png;base64,";
    private static final int MAX_ENCODED = 2800000;
    private static final byte[] PNG = {(byte)137,80,78,71,13,10,26,10};
    private static final int WIDTH = 1080, HEIGHT = 1350;

    private PremiumGuides() {}

    static JSONObject export(Context context, Uri to, JSONObject args) throws Exception {
        if (to == null || !"content".equals(to.getScheme())) throw new Fail("E_PICK_AGAIN");
        String s = args.optString("png", "");
        if (!s.startsWith(PREFIX) || s.length() > MAX_ENCODED) throw new Fail("E_WRITE", "PNG format");
        String encoded = s.substring(PREFIX.length());
        // A WebView-generated data URL is a single standard Base64 string.
        if (encoded.isEmpty() || encoded.length() % 4 != 0) throw new Fail("E_WRITE", "PNG encoding");
        for (int i = 0; i < encoded.length(); i++) {
            char ch = encoded.charAt(i);
            if ((ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z') ||
                (ch >= '0' && ch <= '9') || ch == '+' || ch == '/' ||
                ch == '=' && i >= encoded.length()-2) continue;
            throw new Fail("E_WRITE", "PNG encoding");
        }
        byte[] bytes;
        try { bytes = Base64.decode(encoded, Base64.NO_WRAP); }
        catch (IllegalArgumentException bad) { throw new Fail("E_WRITE", "PNG encoding"); }
        if (bytes.length < 33) throw new Fail("E_WRITE", "PNG signature");
        for (int i = 0; i < PNG.length; i++) if (bytes[i] != PNG[i]) throw new Fail("E_WRITE", "PNG signature");
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(bytes, 0, bytes.length, bounds);
        if (bounds.outWidth != WIDTH || bounds.outHeight != HEIGHT || !"image/png".equals(bounds.outMimeType)) {
            throw new Fail("E_WRITE", "Unexpected image size or type");
        }
        Bitmap bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
        if (bitmap == null) throw new Fail("E_WRITE", "PNG decode");
        try {
            if (bitmap.getWidth() != WIDTH || bitmap.getHeight() != HEIGHT) throw new Fail("E_WRITE", "Unexpected image size");
            OutputStream dest = context.getContentResolver().openOutputStream(to, "w");
            if (dest == null) throw new IOException("Cannot open destination");
            try {
                // Re-encode the display pixels only: no ancillary source metadata or embedded payload.
                if (!bitmap.compress(Bitmap.CompressFormat.PNG, 100, dest)) throw new IOException("PNG encode failed");
                dest.flush();
            } finally { dest.close(); }
            return new JSONObject().put("saved", true);
        } finally { bitmap.recycle(); }
    }
}
