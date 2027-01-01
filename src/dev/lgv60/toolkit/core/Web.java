package dev.lgv60.toolkit.core;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** One HTTPS request and its answer. */
public final class Web {
    public final int code;
    public final byte[] body;

    private Web(int code, byte[] body) { this.code = code; this.body = body; }

    public String text() throws IOException { return new String(body, "UTF-8"); }

    public static Web send(String method, String url, String token, String json, int max) throws IOException {
        return send(method, url, token, json, max, "application/vnd.github+json");
    }

    /** Github-owned raw content reads reuse the same no-token-redirect rule. */
    public static Web send(String method, String url, String token, String json, int max, String accept) throws IOException {
        HttpURLConnection h;
        try {
            h = (HttpURLConnection) new URL(url).openConnection();
            h.setConnectTimeout(15000);
            h.setReadTimeout(60000);
            h.setUseCaches(false);
            h.setRequestMethod(method);
            h.setRequestProperty("User-Agent", "V60-Toolkit");
            if (token != null) {
                // The token goes to GitHub's API only, and never along with a redirect.
                h.setInstanceFollowRedirects(false);
                h.setRequestProperty("Authorization", "Bearer " + token);
                h.setRequestProperty("Accept", accept);
                h.setRequestProperty("X-GitHub-Api-Version", "2022-11-28");
            }
            if (json != null) {
                h.setDoOutput(true);
                h.setRequestProperty("Content-Type", "application/json");
                byte[] d = json.getBytes("UTF-8");
                h.setFixedLengthStreamingMode(d.length);
                h.getOutputStream().write(d);
            }
            int code = h.getResponseCode();
            InputStream in = code >= 400 ? h.getErrorStream() : h.getInputStream();
            return new Web(code, in == null ? new byte[0] : read(in, max));
        } catch (Fail f) { throw f; } catch (IOException e) { throw new Fail("E_OFFLINE"); }
    }

    private static byte[] read(InputStream in, int max) throws IOException {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        byte[] b = new byte[16384];
        int n;
        try {
            while ((n = in.read(b)) > 0) { o.write(b, 0, n); if (o.size() > max) throw new Fail("E_TOO_LONG"); }
        } finally { Io.close(in); }
        return o.toByteArray();
    }
}
