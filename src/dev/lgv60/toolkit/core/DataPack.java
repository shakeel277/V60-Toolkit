package dev.lgv60.toolkit.core;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.security.MessageDigest;
import java.util.zip.GZIPInputStream;
import java.util.zip.GZIPOutputStream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.json.JSONException;
import org.json.JSONObject;

/** SMS, the call log or the Wi-Fi networks in one file: a ZIP with a description and one JSON line per entry, locked when there is a password. */
public final class DataPack {
    public static final String EXT = ".v60data";
    private static final String INFO = "info.json", ROWS = "entries.jsonl.gz";

    /** Entries one after another; null after the last one. */
    public interface Rows { JSONObject next() throws IOException, JSONException; }

    private DataPack() {}

    public static JSONObject save(JSONObject about, Rows rows, long expected, Safe.Key key, File out, long now, Job job) throws IOException, JSONException {
        File dir = out.getParentFile();
        if (!dir.isDirectory() && !dir.mkdirs()) throw new Fail("E_FOLDER", dir.getName());
        File tmp = new File(out.getPath() + ".part");
        boolean ok = false;
        FileOutputStream file = new FileOutputStream(tmp);
        final ZipOutputStream zip = new ZipOutputStream(new java.io.BufferedOutputStream(file, Io.BUF));
        try {
            zip.putNextEntry(new ZipEntry(ROWS));
            OutputStream keep = new java.io.FilterOutputStream(zip) {
                @Override public void write(byte[] b, int o, int n) throws IOException { try { zip.write(b, o, n); } catch (IOException e) { throw new Fail("E_WRITE"); } }
                @Override public void close() { /* the ZIP goes on after this part */ }
            };
            OutputStream o = new GZIPOutputStream(key == null ? keep : Safe.lock(keep, key), 65536);
            MessageDigest m = Io.sha();
            long count = 0;
            JSONObject r;
            while ((r = rows.next()) != null) {
                job.check();
                byte[] b = (r.toString() + "\n").getBytes("UTF-8");
                m.update(b);
                o.write(b);
                if (++count % 50 == 0) job.emit("bytes", "name", about.optString("label"), "dev", about.optString("pkg"), "done", count, "size", Math.max(count, expected), "all", about.optLong("before") + Math.min(count, about.optLong("guess")), "total", about.optLong("total", Math.max(count, expected)));
            }
            o.close();
            zip.closeEntry();
            JSONObject info = new JSONObject(about.toString()).put("v", 1).put("time", now).put("count", count).put("locked", key != null).put("sha256", Io.hex(m.digest()));
            for (String x : new String[] {"guess", "before", "total"}) info.remove(x);
            zip.putNextEntry(new ZipEntry(INFO));
            zip.write(info.toString(1).getBytes("UTF-8"));
            zip.closeEntry();
            zip.finish();
            zip.flush();
            file.getFD().sync();
            zip.close();
            check(tmp, key, null, job);
            if (!tmp.renameTo(out)) throw new Fail("E_WRITE", out.getName());
            ok = true;
            return info;
        } finally {
            Io.close(file);
            if (!ok) tmp.delete();
        }
    }

    public static JSONObject info(File f) throws IOException, JSONException {
        Src s = Src.of(f);
        try { return new JSONObject(new String(Io.readAll(new ZipPeek(s).open(INFO)), "UTF-8")); } finally { s.close(); }
    }

    /** Reads the entries. Close it afterwards. */
    public static final class Reader implements Rows, java.io.Closeable {
        private final Src src;
        private final BufferedReader in;

        public Reader(File f, Safe.Key key, String password) throws IOException, JSONException {
            boolean locked = info(f).optBoolean("locked");
            src = Src.of(f);
            boolean ok = false;
            try {
                InputStream i = new ZipPeek(src).open(ROWS);
                in = new BufferedReader(new InputStreamReader(new GZIPInputStream(locked ? Safe.open(i, key, password) : i, 65536), "UTF-8"), 65536);
                ok = true;
            } catch (Fail e) { throw hurt(e); } catch (IOException e) { throw new Fail("E_DATA_DAMAGED"); } finally { if (!ok) src.close(); }
        }

        @Override public JSONObject next() throws IOException, JSONException {
            String l = line();
            return l == null ? null : new JSONObject(l);
        }

        String line() throws IOException { try { return in.readLine(); } catch (Fail e) { throw hurt(e); } catch (IOException e) { throw new Fail("E_DATA_DAMAGED"); } }
        private static Fail hurt(Fail e) { return e.code.equals("E_SAFE_DAMAGED") || e.code.equals("E_NOT_SAFE") ? new Fail("E_DATA_DAMAGED") : e; }
        @Override public void close() { Io.close(in); src.close(); }
    }

    /** Reads the whole file and compares it with what was written. Returns the number of entries. */
    public static long check(File f, Safe.Key key, String password, Job job) throws IOException, JSONException {
        JSONObject i = info(f);
        Reader r = new Reader(f, key, password);
        try {
            MessageDigest m = Io.sha();
            long n = 0;
            String l;
            while ((l = r.line()) != null) { if (job != null) job.check(); m.update((l + "\n").getBytes("UTF-8")); n++; }
            if (n != i.optLong("count") || !Io.hex(m.digest()).equals(i.optString("sha256"))) throw new Fail("E_DATA_DAMAGED");
            return n;
        } finally { r.close(); }
    }

    // ---- telling entries apart, so that a restore never doubles them ----

    /** A short fingerprint of a message or call. Numbers match with and without the country code. */
    public static String same(String type, JSONObject o) {
        if (type.equals("@contacts")) return person(o);
        String n = number(o.optString(type.equals("@sms") ? "address" : "number"));
        String s = type.equals("@sms") ? n + "|" + o.optLong("date") + "|" + (o.optInt("type") == 1 ? 1 : 2) + "|" + o.optString("body") : n + "|" + o.optLong("date") + "|" + o.optInt("type") + "|" + o.optLong("duration");
        try { return Io.hex(java.util.Arrays.copyOf(Io.sha().digest(s.getBytes("UTF-8")), 10)); } catch (java.io.UnsupportedEncodingException e) { throw new IllegalStateException(e); }
    }

    /** A contact is known by its name and all its numbers and mails. Empty when it has none of them. */
    private static String person(JSONObject o) {
        java.util.TreeSet<String> t = new java.util.TreeSet<String>();
        org.json.JSONArray l = o.optJSONArray("items");
        for (int i = 0; l != null && i < l.length(); i++) {
            JSONObject x = l.optJSONObject(i);
            if (x != null && x.optString("m").matches("phone_v2|email_v2|sip_address") && !x.optString("1").isEmpty()) t.add(plain(x.optString("1")));
        }
        String name = o.optString("name").trim().toLowerCase(java.util.Locale.US);
        return name.isEmpty() && t.isEmpty() ? "" : name + "|" + t;
    }

    /** A number or address the way two copies of it can be compared. */
    public static String plain(String s) { return number(s); }

    private static String number(String s) {
        String d = s.replaceAll("[^0-9]", "");
        return s.matches("[0-9+() ./-]+") && d.length() >= 7 ? d.substring(Math.max(0, d.length() - 9)) : s.trim().toLowerCase(java.util.Locale.US);
    }
}
