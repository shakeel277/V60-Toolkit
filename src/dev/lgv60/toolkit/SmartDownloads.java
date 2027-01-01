package dev.lgv60.toolkit;

import android.content.Context;
import android.net.Uri;
import android.provider.DocumentsContract;
import dev.lgv60.toolkit.core.Fail;
import android.util.AtomicFile;
import dev.lgv60.toolkit.core.DownloadRules;
import java.io.*;
import java.net.*;
import javax.net.ssl.HttpsURLConnection;
import java.security.MessageDigest;
import java.util.*;
import org.json.*;

/** Explicit HTTPS downloads into app-private storage. No external storage, publishing or flash entry point. */
final class SmartDownloads {
    private static SmartDownloads instance;
    private static synchronized SmartDownloads get(Context c) throws IOException {
        if (instance == null) instance = new SmartDownloads(c.getApplicationContext());
        return instance;
    }
    /** Narrow read-only bridge for completed ZIP files. The module installer independently rehashes. */
    static dev.lgv60.toolkit.core.Src moduleSource(Context c,String id)throws IOException {
        return get(c).finishedModule(id);
    }
    private synchronized dev.lgv60.toolkit.core.Src finishedModule(String id)throws IOException {
        Entry e=find(id);
        if(e==null||active==e||!e.name.toLowerCase(java.util.Locale.ROOT).endsWith(".zip")
                ||!("verified".equals(e.status)||"unverified".equals(e.status))
                ||!file(e).isFile()||file(e).length()!=e.bytes||!e.hash.matches("[0-9a-f]{64}"))
            throw new dev.lgv60.toolkit.core.Fail("E_NOT_FOUND","completed module ZIP");
        return dev.lgv60.toolkit.core.Src.of(file(e));
    }
    static Object call(Context c, String m, JSONObject a) {
        try { return get(c).dispatch(m, a); }
        catch (Exception ex) {
            // Never serialize remote URL/exception details into the WebView.
            return error("storage");
        }
    }
    private static JSONObject error(String key) {
        JSONObject o = new JSONObject();
        try { o.put("error", key); } catch (JSONException ignored) {}
        return o;
    }
    private static final int BUFFER = 128 * 1024;
    private final File dir;
    private final AtomicFile index;
    private final List<Entry> entries = new ArrayList<Entry>();
    private Entry active, exporting;
    private volatile String stop = "";

    private static final class Entry {
        String id, url, name, expected, etag = "", identity = "", status = "paused", hash = "", error = "";
        long total = -1;
        volatile long bytes;
        Entry(String id, String url, String name, String expected) {
            this.id = id; this.url = url; this.name = name; this.expected = expected;
        }
        JSONObject json(boolean internal) throws JSONException {
            JSONObject o = new JSONObject().put("id", id).put("name", name).put("expected", expected)
                    .put("total", total).put("bytes", bytes).put("status", status).put("hash", hash)
                    .put("error", error);
            if (internal) o.put("url", url).put("etag", etag).put("identity", identity);
            return o;
        }
    }
    SmartDownloads(Context c) throws IOException {
        dir = new File(c.getFilesDir(), "smart-downloads");
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("storage");
        index = new AtomicFile(new File(dir, "index.json"));
        load();
    }
    private File part(Entry e) { return new File(dir, e.id + ".part"); }
    private File file(Entry e) { return new File(dir, e.id + ".file"); }
    private void load() throws IOException {
        try (InputStream in = index.openRead()) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] b = new byte[4096]; int n;
            while ((n = in.read(b)) >= 0) {
                if (out.size() + n > 1024 * 1024) throw new IOException("storage");
                out.write(b, 0, n);
            }
            JSONArray arr = new JSONArray(out.toString("UTF-8"));
            for (int i = 0; i < arr.length() && i < 50; i++) {
                JSONObject o = arr.getJSONObject(i);
                String id = o.getString("id"), name = o.getString("name"), url = o.getString("url"), hash = o.optString("expected");
                if (!id.matches("[a-f0-9-]{36}") || !DownloadRules.safeName(name) || !DownloadRules.safeHash(hash)) continue;
                try { DownloadRules.url(url, false); } catch (IOException invalid) { continue; }
                Entry e = new Entry(id, url, name, hash);
                e.total = o.optLong("total", -1); e.etag = DownloadRules.strongEtag(o.optString("etag"));
                e.identity = o.optString("identity"); e.hash = o.optString("hash"); e.error = o.optString("error");
                e.status = o.optString("status", "paused");
                if (file(e).isFile()) {
                    e.bytes = file(e).length();
                    if (!("verified".equals(e.status) || "unverified".equals(e.status))) {
                        // A process died around the atomic rename: rehash before claiming completion.
                        if (part(e).exists() || !file(e).renameTo(part(e))) throw new IOException("storage");
                        e.status = "paused"; e.total = -1; e.etag = ""; e.identity = ""; e.hash = "";
                    }
                } else {
                    e.bytes = part(e).length();
                    if ("cancelled".equals(e.status) || "mismatch".equals(e.status) || "error".equals(e.status)) { /* retain truthful state */ }
                    else if ("verified".equals(e.status) || "unverified".equals(e.status)) { e.status = "error"; e.error = "missing"; e.hash = ""; }
                    else { e.status = "paused"; e.error = "interrupted"; }
                }
                entries.add(e);
            }
        } catch (FileNotFoundException missing) { return; }
        catch (JSONException invalid) { throw new IOException("storage"); }
        save();
    }
    private synchronized void save() throws IOException {
        FileOutputStream out = null;
        try {
            JSONArray arr = new JSONArray();
            for (Entry e : entries) arr.put(e.json(true));
            out = index.startWrite();
            out.write(arr.toString().getBytes("UTF-8"));
            index.finishWrite(out);
        } catch (Exception ex) {
            if (out != null) index.failWrite(out);
            throw new IOException("storage");
        }
    }
    private synchronized JSONObject list() throws JSONException {
        JSONArray arr = new JSONArray();
        for (Entry e : entries) arr.put(e.json(false));
        return new JSONObject().put("items", arr).put("available", dir.getUsableSpace()).put("busy", active != null);
    }
    private Entry find(String id) {
        for (Entry e : entries) if (e.id.equals(id)) return e;
        return null;
    }
    private synchronized Object dispatch(String m, JSONObject a) throws Exception {
        if ("smartDownloadList".equals(m)) return list();
        if ("smartDownloadStart".equals(m)) {
            if (active != null) return error("busy");
            if (entries.size() >= 50) return error("limit");
            String url = a.optString("url").trim(), name = a.optString("name").trim(), hash = a.optString("sha256").trim().toLowerCase(Locale.ROOT);
            try { DownloadRules.url(url, false); } catch (IOException bad) { return error("bad-url"); }
            if (!DownloadRules.safeName(name)) return error("bad-name");
            if (!DownloadRules.safeHash(hash)) return error("bad-hash");
            if (!DownloadRules.hasSpace(dir.getUsableSpace(), -1)) return error("space");
            Entry e = new Entry(UUID.randomUUID().toString(), url, name, hash);
            entries.add(0, e); save(); begin(e); return list();
        }
        if (!"smartDownloadAction".equals(m)) return error("unknown");
        Entry e = find(a.optString("id")); if (e == null) return error("missing");
        if (exporting == e) return error("busy");
        String op = a.optString("action");
        if ("pause".equals(op) && active == e && stop.isEmpty()) {
            stop = "pause"; e.status = "pausing"; save();
        } else if ("cancel".equals(op) && active == e) {
            stop = "cancel"; e.status = "cancelling"; save();
        } else if ("resume".equals(op) && active == null && ("paused".equals(e.status) || "error".equals(e.status))) {
            if (file(e).exists()) return error("storage");
            if (!DownloadRules.hasSpace(dir.getUsableSpace(), -1)) return error("space");
            begin(e);
        } else if ("cancel".equals(op) && active != e && ("paused".equals(e.status) || "error".equals(e.status) || "mismatch".equals(e.status))) {
            if (part(e).exists() && !part(e).delete()) return error("storage");
            e.bytes = 0; e.total = -1; e.etag = ""; e.identity = ""; e.hash = ""; e.status = "cancelled"; e.error = ""; save();
        } else if ("delete".equals(op) && active != e) {
            if (part(e).exists() && !part(e).delete() || file(e).exists() && !file(e).delete()) return error("storage");
            entries.remove(e); save();
        } else return error("busy");
        return list();
    }
    private void begin(final Entry e) throws IOException {
        e.status = "running"; e.error = ""; e.hash = ""; e.bytes = part(e).length();
        save(); stop = ""; active = e;
        new Thread(new Runnable() { public void run() { runEntry(e); } }, "V60-smart-download").start();
    }
    private void interrupted() throws IOException { if (!stop.isEmpty()) throw new IOException("stopped"); }
    private void checkSpace(long remaining) throws IOException {
        if (!DownloadRules.hasSpace(dir.getUsableSpace(), remaining)) throw new IOException("space");
    }
    private static long length(HttpsURLConnection c) throws IOException {
        String s = c.getHeaderField("Content-Length");
        if (s == null || s.isEmpty()) return -1;
        try { long n = Long.parseLong(s); if (n >= 0 && n <= DownloadRules.MAX_BYTES) return n; }
        catch (NumberFormatException bad) { }
        throw new IOException("size");
    }
    private static final class Reply {
        HttpsURLConnection c; URL url; int code;
        Reply(HttpsURLConnection c, URL url, int code) { this.c = c; this.url = url; this.code = code; }
    }
    private Reply connect(Entry e, long offset) throws IOException {
        URL url = DownloadRules.url(e.url, false);
        for (int redirects = 0; redirects <= 5; redirects++) {
            interrupted();
            for (InetAddress ip : InetAddress.getAllByName(url.getHost()))
                if (!DownloadRules.publicAddress(ip)) throw new IOException("bad-url");
            HttpsURLConnection c = (HttpsURLConnection)url.openConnection(Proxy.NO_PROXY);
            c.setConnectTimeout(15000); c.setReadTimeout(15000); c.setInstanceFollowRedirects(false);
            c.setUseCaches(false); c.setRequestMethod("GET"); c.setRequestProperty("Accept-Encoding", "identity");
            if (offset > 0) {
                c.setRequestProperty("Range", "bytes=" + offset + "-");
                c.setRequestProperty("If-Range", e.etag);
            }
            try {
                int code = c.getResponseCode();
                if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                    String next = c.getHeaderField("Location"); c.disconnect();
                    if (next == null) throw new IOException("http");
                    url = DownloadRules.url(new URL(url, next).toString(), true);
                    continue;
                }
                return new Reply(c, url, code);
            } catch (IOException ex) { c.disconnect(); throw ex; }
        }
        throw new IOException("http");
    }
    /** Accept only a one-use ACTION_CREATE_DOCUMENT URI supplied by Engine, never a path or arbitrary URI.
     * Preview builds must not export. A hash mismatch cannot be exported. */
    static void export(Context c, String id, Uri destination, UiJob j) throws Exception {
        if (!"dev.lgv60.toolkit".equals(c.getPackageName()) || destination == null
                || !"content".equals(destination.getScheme())) throw new Fail("E_NO_PICKER");
        get(c).exportEntry(c, id, destination, j);
    }
    private void exportEntry(Context c, String id, Uri to, UiJob j) throws Exception {
        Entry e;
        synchronized (this) {
            e = find(id);
            if (e == null || exporting != null || active == e || !("verified".equals(e.status) || "unverified".equals(e.status))
                    || !file(e).isFile() || !DownloadRules.safeHash(e.hash) || e.hash.isEmpty()) throw new Fail("E_NO_PICKER");
            exporting = e;
        }
        File source = file(e);
        boolean copied = false;
        try {
            long size = source.length(), written = 0;
            if (size != e.bytes) throw new Fail("E_OTHER", "Download length changed");
            j.emit("phase", "phase", "sdExport", "name", e.name);
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            try (InputStream in = new FileInputStream(source);
                 OutputStream raw = c.getContentResolver().openOutputStream(to, "wt")) {
                if (raw == null) throw new Fail("E_CLOUD_WRITE");
                byte[] b = new byte[BUFFER]; int n;
                while ((n = in.read(b)) != -1) {
                    j.check(); raw.write(b, 0, n); md.update(b, 0, n); written += n;
                    j.emit("bytes", "all", written, "total", size);
                }
                raw.flush();
            }
            j.check();
            StringBuilder hex = new StringBuilder(64);
            for (byte v : md.digest()) hex.append(String.format(Locale.ROOT, "%02x", v & 255));
            if (written != size || !e.hash.equals(hex.toString())) throw new Fail("E_OTHER", "Download integrity changed");
            copied = true;
            j.emit("result", "exported", true, "verified", "verified".equals(e.status), "size", size);
        } catch (Exception ex) {
            if (ex instanceof Fail) throw ex;
            throw new Fail("E_CLOUD_WRITE");
        } finally {
            if (!copied) {
                // The token can only refer to a newly created document. Cleanup may be refused by a provider.
                try { DocumentsContract.deleteDocument(c.getContentResolver(), to); } catch (Exception ignored) {}
            }
            synchronized (this) { exporting = null; }
        }
    }

    private void runEntry(Entry e) {
        HttpsURLConnection c = null;
        String failure = null, digest = null;
        boolean finished = false;
        try {
            File temp = part(e);
            long offset = temp.length();
            if (offset > DownloadRules.MAX_BYTES) throw new IOException("size");
            // If bytes exist but validator isn't strong, restart, never append blindly.
            if (offset > 0 && (DownloadRules.strongEtag(e.etag).isEmpty() || e.identity.isEmpty())) offset = 0;
            Reply r = connect(e, offset); c = r.c;
            long total = -1, content = length(c);
            String identity = DownloadRules.identity(r.url), tag = DownloadRules.strongEtag(c.getHeaderField("ETag"));
            if (offset > 0 && r.code == 206)
                total = DownloadRules.resumeTotal(offset, e.total, e.etag, tag, e.identity, identity, c.getHeaderField("Content-Range"), content);
            if (offset > 0 && r.code != 200 && total < 0) {
                c.disconnect(); offset = 0; r = connect(e, 0); c = r.c;
                content = length(c); identity = DownloadRules.identity(r.url); tag = DownloadRules.strongEtag(c.getHeaderField("ETag"));
            }
            if (r.code == 200) { offset = 0; total = content; }
            else if (r.code != 206 || offset == 0 || total < 0) throw new IOException("http");
            String mime = c.getContentType();
            if (mime != null && mime.toLowerCase(Locale.ROOT).startsWith("text/html")) throw new IOException("not-file");
            String encoding = c.getContentEncoding();
            if (encoding != null && !"identity".equalsIgnoreCase(encoding)) throw new IOException("encoding");
            interrupted();
            checkSpace(total >= 0 ? total - offset : -1);
            // Save validator and offset atomically before receiving bytes. Truncate first if restarting.
            try (RandomAccessFile out = new RandomAccessFile(temp, "rw")) {
                if (offset == 0) { out.setLength(0); out.getFD().sync(); }
                else if (out.length() != offset) throw new IOException("storage");
                out.seek(offset);
                synchronized (this) {
                    e.bytes = offset; e.total = total; e.etag = tag; e.identity = identity; save();
                }
                long previousCheck = offset;
                byte[] b = new byte[BUFFER];
                try (InputStream in = c.getInputStream()) {
                    int n;
                    while ((n = in.read(b)) != -1) {
                        interrupted();
                        if (n == 0) continue;
                        if (e.bytes > DownloadRules.MAX_BYTES - n || total >= 0 && e.bytes > total - n)
                            throw new IOException("size");
                        if (e.bytes - previousCheck >= 4L * 1024 * 1024) {
                            checkSpace(total >= 0 ? total - e.bytes : -1); previousCheck = e.bytes;
                        }
                        out.write(b, 0, n); e.bytes += n;
                    }
                    interrupted();
                    if (total >= 0 && e.bytes != total) throw new IOException("incomplete");
                }
                out.getFD().sync();
            }
            c.disconnect(); c = null;
            synchronized (this) { if (stop.isEmpty()) e.status = "hashing"; e.total = e.bytes; save(); }
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] b = new byte[BUFFER]; int n;
            try (InputStream in = new FileInputStream(temp)) {
                while ((n = in.read(b)) != -1) { interrupted(); md.update(b, 0, n); }
            }
            StringBuilder hex = new StringBuilder(64);
            for (byte v : md.digest()) hex.append(String.format(Locale.ROOT, "%02x", v & 255));
            digest = hex.toString(); interrupted();
            finished = true;
        } catch (Exception ex) {
            String msg = ex.getMessage();
            failure = Arrays.asList("bad-url", "http", "encoding", "space", "size", "storage", "incomplete", "stopped", "not-file").contains(msg) ? msg : "network";
        } finally {
            if (c != null) c.disconnect();
            synchronized (this) {
                try {
                    e.bytes = part(e).length();
                    if ("cancel".equals(stop)) {
                        if (part(e).exists() && !part(e).delete()) throw new IOException("storage");
                        e.status = "cancelled"; e.bytes = 0; e.total = -1; e.etag = ""; e.identity = ""; e.hash = ""; e.error = "";
                    } else if ("pause".equals(stop)) {
                        e.status = "paused"; e.error = "";
                    } else if (finished) {
                        e.hash = digest;
                        String state = DownloadRules.hashState(e.expected, digest);
                        if ("mismatch".equals(state)) {
                            e.status = "mismatch"; e.error = "mismatch"; // keep partial quarantined for explicit deletion
                        } else {
                            if (file(e).exists() || !part(e).renameTo(file(e))) throw new IOException("storage");
                            e.status = state; e.error = "";
                        }
                    } else { e.status = "error"; e.error = failure == null ? "network" : failure; }
                    save();
                } catch (Exception ex) {
                    e.status = "error"; e.error = "storage";
                }
                active = null; stop = "";
            }
        }
    }
}
