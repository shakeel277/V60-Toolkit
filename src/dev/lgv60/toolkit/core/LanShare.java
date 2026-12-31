package dev.lgv60.toolkit.core;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.security.SecureRandom;
import java.util.Enumeration;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Temporary PIN-protected local Wi-Fi server for transferring password-locked .v60safe backups
 * between this phone and a PC browser on the same LAN. Uses no cloud and no extra Android permissions.
 * Auto-stops after 10 minutes or when stop() is called.
 */
public final class LanShare {
    private static final long MAX_AGE_MS = 10 * 60 * 1000L;
    private final File dir;
    private volatile ServerSocket server;
    private volatile boolean running;
    private volatile String url = "";
    private volatile String pin = "";
    private volatile long startedAt;

    public LanShare(File dir) { this.dir = dir; }

    public synchronized JSONObject start() throws IOException, JSONException {
        if (running) return status();
        if (!dir.isDirectory() && !dir.mkdirs()) throw new Fail("E_FOLDER", dir.getName());
        String ip = localIp();
        if (ip.isEmpty()) throw new Fail("E_LAN_NO_IP");
        pin = String.format("%04d", new SecureRandom().nextInt(10000));
        ServerSocket ss;
        try { ss = new ServerSocket(8686); } catch (IOException busy) { ss = new ServerSocket(0); }
        server = ss;
        url = "http://" + ip + ":" + ss.getLocalPort() + "/";
        startedAt = System.currentTimeMillis();
        running = true;
        final ServerSocket active = ss;
        Thread t = new Thread("lan-share") {
            @Override public void run() {
                try {
                    active.setSoTimeout(5000);
                    while (running && System.currentTimeMillis() - startedAt < MAX_AGE_MS) {
                        try {
                            final Socket s = active.accept();
                            Thread w = new Thread("lan-req") { @Override public void run() { handle(s); } };
                            w.setDaemon(true);
                            w.start();
                        } catch (java.net.SocketTimeoutException tick) { /* check running/expiry */ }
                    }
                } catch (IOException ignored) { } finally { stop(); }
            }
        };
        t.setDaemon(true);
        t.start();
        return status();
    }

    public synchronized void stop() {
        running = false;
        ServerSocket ss = server;
        server = null;
        if (ss != null) try { ss.close(); } catch (IOException ignored) { }
    }

    public JSONObject status() throws JSONException {
        boolean on = running && System.currentTimeMillis() - startedAt < MAX_AGE_MS;
        return new JSONObject().put("on", on).put("url", on ? url : "").put("pin", on ? pin : "")
            .put("left", on ? Math.max(0L, (MAX_AGE_MS - (System.currentTimeMillis() - startedAt)) / 1000L) : 0L);
    }

    private static String localIp() {
        try {
            Enumeration<NetworkInterface> nis = NetworkInterface.getNetworkInterfaces();
            while (nis != null && nis.hasMoreElements()) {
                NetworkInterface ni = nis.nextElement();
                if (!ni.isUp() || ni.isLoopback()) continue;
                Enumeration<InetAddress> addrs = ni.getInetAddresses();
                while (addrs.hasMoreElements()) {
                    InetAddress a = addrs.nextElement();
                    if (a instanceof Inet4Address && a.isSiteLocalAddress()) return a.getHostAddress();
                }
            }
        } catch (Exception ignored) { }
        return "";
    }

    private void handle(Socket s) {
        try {
            s.setSoTimeout(30000);
            InputStream in = new BufferedInputStream(s.getInputStream());
            OutputStream out = new BufferedOutputStream(s.getOutputStream());
            String req = readLine(in);
            if (req == null || req.isEmpty()) return;
            String[] parts = req.split(" ");
            if (parts.length < 2) return;
            String method = parts[0], rawPath = parts[1];
            long contentLen = 0;
            String line;
            while ((line = readLine(in)) != null && !line.isEmpty()) {
                int c = line.indexOf(':');
                if (c > 0 && line.substring(0, c).trim().equalsIgnoreCase("content-length")) {
                    try { contentLen = Long.parseLong(line.substring(c + 1).trim()); } catch (NumberFormatException ignored) { }
                }
            }
            String path = rawPath, query = "";
            int q = rawPath.indexOf('?');
            if (q >= 0) { path = rawPath.substring(0, q); query = rawPath.substring(q + 1); }
            String gotPin = param(query, "pin");
            if (!pin.equals(gotPin)) {
                sendHtml(out, 200, "<!doctype html><html><head><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>V60 Toolkit LAN</title></head>"
                    + "<body style='font-family:sans-serif;max-width:460px;margin:40px auto;padding:16px'><h2>V60 Toolkit LAN Transfer</h2>"
                    + "<p>Enter the 4-digit PIN shown on your phone:</p>"
                    + "<form method=get action='/'><input name=pin maxlength=4 pattern='[0-9]{4}' required style='font-size:20px;padding:8px;width:120px'> "
                    + "<button style='font-size:18px;padding:8px 16px'>Open</button></form></body></html>");
                return;
            }
            if ("GET".equals(method) && path.startsWith("/dl/")) {
                String name = path.substring(4);
                if (!safeName(name)) { sendText(out, 400, "Invalid file name"); return; }
                File f = new File(dir, name);
                if (!f.isFile()) { sendText(out, 404, "Not found"); return; }
                out.write(("HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nContent-Disposition: attachment; filename=\"" + name + "\"\r\nContent-Length: " + f.length() + "\r\nConnection: close\r\n\r\n").getBytes("UTF-8"));
                FileInputStream fi = new FileInputStream(f);
                try {
                    byte[] b = new byte[Io.BUF];
                    int n;
                    while ((n = fi.read(b)) > 0) out.write(b, 0, n);
                } finally { Io.close(fi); }
                out.flush();
                return;
            }
            if ("PUT".equals(method) && path.startsWith("/ul/")) {
                String name = path.substring(4);
                if (!safeName(name) || contentLen <= 0 || contentLen > 2L * 1024L * 1024L * 1024L) { sendText(out, 400, "Invalid upload"); return; }
                File tmp = new File(dir, name + ".part");
                File dst = new File(dir, name);
                FileOutputStream fo = new FileOutputStream(tmp);
                long left = contentLen;
                try {
                    byte[] b = new byte[Io.BUF];
                    while (left > 0) {
                        int n = in.read(b, 0, (int) Math.min(b.length, left));
                        if (n <= 0) throw new IOException("short");
                        fo.write(b, 0, n);
                        left -= n;
                    }
                    fo.getFD().sync();
                } finally { Io.close(fo); }
                if (!tmp.renameTo(dst)) { tmp.delete(); sendText(out, 500, "Write failed"); return; }
                sendText(out, 200, "OK");
                return;
            }
            StringBuilder rows = new StringBuilder();
            File[] files = dir.listFiles();
            if (files != null) for (File f : files) {
                if (!f.isFile() || !f.getName().endsWith(".v60safe")) continue;
                rows.append("<li><a href='/dl/").append(f.getName()).append("?pin=").append(pin).append("'>")
                    .append(f.getName()).append("</a> (").append(f.length() / 1024).append(" KB)</li>");
            }
            String html = "<!doctype html><html><head><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>V60 Toolkit LAN</title></head>"
                + "<body style='font-family:sans-serif;max-width:560px;margin:30px auto;padding:16px'>"
                + "<h2>V60 Toolkit — Locked Backups (.v60safe)</h2>"
                + "<ul>" + (rows.length() > 0 ? rows.toString() : "<li>No .v60safe files yet. Export one from Backup on the phone.</li>") + "</ul>"
                + "<h3>Upload .v60safe to phone</h3>"
                + "<input type=file id=f accept='.v60safe'> <button onclick='go()'>Upload</button> <span id=st></span>"
                + "<script>async function go(){const x=f.files[0];if(!x)return;if(!x.name.endsWith('.v60safe')){st.textContent='Only .v60safe';return;}st.textContent='Uploading...';"
                + "const r=await fetch('/ul/'+encodeURIComponent(x.name)+'?pin=" + pin + "',{method:'PUT',body:x});st.textContent=r.ok?'Done':'Failed';if(r.ok)location.reload();}</script>"
                + "</body></html>";
            sendHtml(out, 200, html);
        } catch (IOException ignored) { } finally { try { s.close(); } catch (IOException ignored) { } }
    }

    private static boolean safeName(String n) {
        return n != null && n.matches("[A-Za-z0-9._-]+") && !n.startsWith(".") && !n.contains("..") && n.endsWith(".v60safe");
    }

    private static String param(String q, String key) {
        for (String p : q.split("&")) {
            int eq = p.indexOf('=');
            if (eq > 0 && p.substring(0, eq).equals(key)) return p.substring(eq + 1);
        }
        return "";
    }

    private static String readLine(InputStream in) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        int ch;
        while ((ch = in.read()) >= 0) {
            if (ch == '\n') break;
            if (ch != '\r') b.write(ch);
            if (b.size() > 8192) throw new IOException("line too long");
        }
        return ch < 0 && b.size() == 0 ? null : new String(b.toByteArray(), "UTF-8");
    }

    private static void sendHtml(OutputStream out, int code, String html) throws IOException {
        byte[] b = html.getBytes("UTF-8");
        out.write(("HTTP/1.1 " + code + " OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: " + b.length + "\r\nConnection: close\r\n\r\n").getBytes("UTF-8"));
        out.write(b);
        out.flush();
    }

    private static void sendText(OutputStream out, int code, String text) throws IOException {
        byte[] b = text.getBytes("UTF-8");
        out.write(("HTTP/1.1 " + code + (code == 200 ? " OK" : " Error") + "\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: " + b.length + "\r\nConnection: close\r\n\r\n").getBytes("UTF-8"));
        out.write(b);
        out.flush();
    }
}
