package dev.lgv60.toolkit;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.net.Uri;
import android.os.Build;
import dev.lgv60.toolkit.core.ContentRows;
import dev.lgv60.toolkit.core.DataPack;
import dev.lgv60.toolkit.core.Fail;
import dev.lgv60.toolkit.core.Io;
import dev.lgv60.toolkit.core.Job;
import dev.lgv60.toolkit.core.Safe;
import dev.lgv60.toolkit.core.Shell;
import dev.lgv60.toolkit.core.WifiList;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Messages, the call log and the remembered Wi-Fi networks. With root they are read from a copy of Android's own files;
 * over Shizuku messages and calls come from Android's own command, and Wi-Fi passwords stay closed. They are put back
 * the way Android wants them: through its own providers and commands, only what is missing, and never over something newer.
 */
final class PhoneData {
    static final List<String> KINDS = Arrays.asList("@contacts", "@sms", "@calls", "@wifi");
    private static final String[] SMS_DB = {"/data/data/com.android.providers.telephony/databases/mmssms.db", "/data/user_de/0/com.android.providers.telephony/databases/mmssms.db"};
    private static final String[] CALLS_DB = {"/data/data/com.android.providers.contacts/databases/calllog.db", "/data/data/com.android.providers.contacts/databases/contacts2.db", "/data/user_de/0/com.android.providers.contacts/databases/calllog.db"};
    private static final String[] WIFI = {"/data/misc/apexdata/com.android.wifi/WifiConfigStore.xml", "/data/misc_ce/0/apexdata/com.android.wifi/WifiConfigStore.xml", "/data/misc/wifi/WifiConfigStore.xml", "/data/misc_ce/0/wifi/WifiConfigStore.xml"};
    private static final String[] SMS_COLS = {"address", "date", "date_sent", "type", "read", "body", "protocol", "subject", "service_center", "status", "error_code", "locked", "reply_path_present"};
    private static final String[] SMS_ASK = {"address", "date", "date_sent", "type", "read", "protocol", "subject", "service_center", "status", "error_code", "locked", "reply_path_present", "body"};
    private static final String[] CALL_COLS = {"number", "presentation", "date", "duration", "data_usage", "type", "features", "name", "numbertype", "numberlabel", "countryiso", "geocoded_location", "post_dial_digits", "via_number"};

    private PhoneData() {}

    static String label(String kind) { return kind.equals("@contacts") ? "Contacts" : kind.equals("@sms") ? "SMS" : kind.equals("@calls") ? "Call log" : "Wi-Fi"; }
    static String fileName(String kind) { return kind.equals("@contacts") ? "Contacts" : kind.equals("@sms") ? "SMS" : kind.equals("@calls") ? "Calls" : "WiFi"; }

    // ---- reading ----

    private static void pull(Shell sh, String from, File to) throws IOException {
        Shell.Proc p = sh.start("cat " + Shell.q(from));
        FileOutputStream o = new FileOutputStream(to);
        try {
            InputStream in = p.out();
            byte[] b = new byte[Io.BUF];
            int n;
            while ((n = in.read(b)) > 0) o.write(b, 0, n);
        } finally { Io.close(o); p.kill(); }
    }

    private static void clean(File f) { for (String x : new String[] {"", "-wal", "-shm", "-journal"}) new File(f.getPath() + x).delete(); }

    /** Messages or calls as the phone has them now. */
    private abstract static class Entries implements java.io.Closeable {
        long count;
        abstract DataPack.Rows rows(String[] cols);
        @Override public void close() { }
    }

    /** A table in a copy of one of Android's databases. */
    private static final class Table extends Entries {
        final SQLiteDatabase db;
        final File file;
        final String name, where;

        Table(File file, String name, String where) {
            this.file = file;
            this.name = name;
            this.where = where;
            db = SQLiteDatabase.openDatabase(file.getPath(), null, SQLiteDatabase.OPEN_READWRITE | SQLiteDatabase.NO_LOCALIZED_COLLATORS);
            boolean ok = false;
            try {
                Cursor q = db.rawQuery("SELECT count(*) FROM " + name + where, null);
                try { q.moveToFirst(); count = q.getLong(0); } finally { q.close(); }
                ok = true;
            } finally { if (!ok) db.close(); }
        }

        @Override DataPack.Rows rows(final String[] cols) {
            final Cursor q = db.rawQuery("SELECT * FROM " + name + where + " ORDER BY date", null);
            final int[] at = new int[cols.length];
            for (int i = 0; i < cols.length; i++) at[i] = q.getColumnIndex(cols[i]);
            return new DataPack.Rows() {
                @Override public JSONObject next() throws JSONException {
                    if (!q.moveToNext()) { q.close(); return null; }
                    JSONObject o = new JSONObject();
                    for (int i = 0; i < cols.length; i++) {
                        if (at[i] < 0 || q.isNull(at[i])) continue;
                        if (q.getType(at[i]) == Cursor.FIELD_TYPE_INTEGER) o.put(cols[i], q.getLong(at[i]));
                        else if (q.getType(at[i]) != Cursor.FIELD_TYPE_BLOB) o.put(cols[i], q.getString(at[i]));
                    }
                    return o;
                }
            };
        }

        @Override public void close() { db.close(); clean(file); }
    }

    /** Root reads the database itself. Without root, or when the database stays closed, Android's own command tells what it holds. */
    private static Entries entries(Context c, Shell sh, String kind) throws IOException, JSONException {
        if (sh.isRoot()) try { return table(c, sh, kind); } catch (Fail closed) { if (closed.code.equals("E_CANCELLED") || closed.code.equals("E_NO_ROOT")) throw closed; }
        boolean sms = kind.equals("@sms");
        String uri = sms ? "content://sms" : "content://call_log/calls";
        // The text of a message goes last: it is the only thing that can run over several lines.
        List<JSONObject> l = ContentRows.query(sh, uri, sms ? SMS_ASK : CALL_COLS);
        if (l == null) l = ContentRows.query(sh, uri, sms ? new String[] {"address", "date", "type", "read", "body"} : new String[] {"number", "date", "duration", "type"});
        if (l == null) throw new Fail("E_DATA_READ", label(kind));
        final List<JSONObject> all = new ArrayList<JSONObject>();
        // Drafts and voice mail do not belong to the backup, just as with root. The oldest comes first.
        for (JSONObject o : l) if (o.optInt("type") != (sms ? 3 : 4)) all.add(o);
        java.util.Collections.sort(all, new java.util.Comparator<JSONObject>() { @Override public int compare(JSONObject a, JSONObject b) { return Long.compare(a.optLong("date"), b.optLong("date")); } });
        Entries e = new Entries() { @Override DataPack.Rows rows(String[] cols) { return PhoneData.rows(all); } };
        e.count = all.size();
        return e;
    }

    private static final Object ONE = new Object();
    private static int number;

    /** Android keeps up to two databases with the same name, one of them nearly empty. The one with the most entries is the real one. */
    private static Table table(Context c, Shell sh, String kind) throws IOException {
        boolean sms = kind.equals("@sms");
        String tmp = sh.tmpDir() + "/v60-data";
        Table best = null;
        synchronized (ONE) {
            for (String from : sms ? SMS_DB : CALLS_DB) {
                for (int again = 0; again < 3; again++) {
                    File f = new File(c.getCacheDir(), "data" + number++ + ".sqlite");
                    try {
                        // The log is copied after the database, so everything the database does not hold yet is in it.
                        if (!sh.run("[ -f " + from + " ] && rm -rf " + tmp + " && mkdir " + tmp + " && chmod 700 " + tmp + " && cp " + from + " " + tmp + "/d && { [ ! -f " + from + "-wal ] || cp " + from + "-wal " + tmp + "/w; }").ok()) break;
                        pull(sh, tmp + "/d", f);
                        if (sh.run("[ -s " + tmp + "/w ]").ok()) pull(sh, tmp + "/w", new File(f.getPath() + "-wal"));
                        Table t = new Table(f, sms ? "sms" : "calls", sms ? " WHERE type IS NOT 3" : " WHERE type IS NOT 4");
                        if (best == null || t.count > best.count) { if (best != null) best.close(); best = t; } else t.close();
                        break;
                    } catch (RuntimeException unreadable) {
                        android.util.Log.i("V60Toolkit", from + ": " + unreadable);
                        clean(f);
                        if (String.valueOf(unreadable.getMessage()).contains("no such table")) break;
                    } finally { sh.run("rm -rf " + tmp); }
                }
            }
        }
        if (best == null) throw new Fail("E_DATA_READ", label(kind));
        return best;
    }

    private static List<JSONObject> wifi(Shell sh) throws IOException, JSONException {
        if (!sh.isRoot()) throw new Fail("E_WIFI_ROOT");
        List<JSONObject> l = new ArrayList<JSONObject>();
        Set<String> seen = new HashSet<String>();
        boolean read = false;
        Fail bad = null;
        for (String f : WIFI) {
            Shell.Proc p = sh.start("cat " + f + " 2>/dev/null");
            byte[] b;
            try { b = Io.readAll(p.out()); } finally { p.kill(); }
            if (b.length == 0) continue;
            try { for (JSONObject o : WifiList.parse(new ByteArrayInputStream(b))) if (seen.add(WifiList.same(o))) l.add(o); read = true; } catch (Fail e) { bad = e; }
        }
        if (!read) throw bad != null ? bad : new Fail("E_DATA_READ", "Wi-Fi");
        return l;
    }

    private static DataPack.Rows rows(final List<JSONObject> l) {
        final java.util.Iterator<JSONObject> i = l.iterator();
        return new DataPack.Rows() { @Override public JSONObject next() { return i.hasNext() ? i.next() : null; } };
    }

    /** How many entries of each kind the phone has now. A kind that cannot be read is left out. */
    static JSONObject counts(Context c, Shell sh) throws JSONException {
        JSONObject o = new JSONObject();
        for (String k : KINDS) try {
            if (k.equals("@wifi")) o.put(k, wifi(sh).size());
            else if (k.equals("@contacts")) {
                // Counting goes through Android's own command, so that this app needs no permission of its own just to look.
                List<JSONObject> l = ContentRows.query(sh, "content://com.android.contacts/contacts", new String[] {"_id"});
                if (l != null) o.put(k, l.size());
            }
            else { Entries t = entries(c, sh, k); try { o.put(k, t.count); } finally { t.close(); } }
        } catch (IOException e) { android.util.Log.i("V60Toolkit", k + ": " + e); } catch (RuntimeException e) { android.util.Log.i("V60Toolkit", k + ": " + e); }
        return o;
    }

    static JSONObject save(Context c, Shell sh, String kind, JSONObject about, Safe.Key key, File out, long now, Job job) throws IOException, JSONException {
        if (kind.equals("@contacts")) { Contacts.allow(c, sh); List<JSONObject> l = Contacts.read(c); return DataPack.save(about, rows(l), l.size(), key, out, now, job); }
        if (kind.equals("@wifi")) { List<JSONObject> l = wifi(sh); return DataPack.save(about, rows(l), l.size(), key, out, now, job); }
        Entries t = entries(c, sh, kind);
        try { return DataPack.save(about, t.rows(kind.equals("@sms") ? SMS_COLS : CALL_COLS), t.count, key, out, now, job); }
        catch (RuntimeException e) { android.util.Log.w("V60Toolkit", kind, e); throw new Fail("E_DATA_READ", label(kind)); }
        finally { t.close(); }
    }

    static JSONArray show(File f, Safe.Key key, String password) throws IOException, JSONException {
        DataPack.Reader r = new DataPack.Reader(f, key, password);
        try {
            JSONArray l = new JSONArray();
            JSONObject o;
            while ((o = r.next()) != null) l.put(o);
            return l;
        } finally { r.close(); }
    }

    // ---- putting back ----

    /** Adds what the phone does not have yet. Returns how many were added, were there already, and could not be added. */
    static JSONObject restore(Context c, Shell sh, File f, Safe.Key key, String password, Job job) throws IOException, JSONException {
        JSONObject info = DataPack.info(f);
        String kind = info.getString("pkg");
        job.emit("phase", "phase", "data_check", "name", label(kind));
        long total = DataPack.check(f, key, password, job);
        job.emit("phase", "phase", "data_write", "name", label(kind));
        DataPack.Reader r = new DataPack.Reader(f, key, password);
        try { return (kind.equals("@contacts") ? Contacts.restore(c, sh, r, total, job) : kind.equals("@wifi") ? wifiBack(sh, r, total, job) : rowsBack(c, sh, kind, r, total, job)).put("type", kind); } finally { r.close(); }
    }

    private static Set<String> known(Context c, Shell sh, String kind) throws IOException, JSONException {
        Set<String> s = new HashSet<String>();
        Entries t = entries(c, sh, kind);
        try {
            DataPack.Rows r = t.rows(kind.equals("@sms") ? SMS_COLS : CALL_COLS);
            JSONObject o;
            while ((o = r.next()) != null) s.add(DataPack.same(kind, o));
        } finally { t.close(); }
        return s;
    }

    private static ContentValues values(String kind, JSONObject o) {
        boolean sms = kind.equals("@sms");
        ContentValues v = new ContentValues();
        for (String k : sms ? SMS_COLS : CALL_COLS) {
            Object x = o.opt(k);
            if (x == null || x == JSONObject.NULL) continue;
            if (x instanceof Number) v.put(k, ((Number) x).longValue()); else v.put(k, String.valueOf(x));
        }
        if (sms) {
            int t = o.optInt("type", 1);
            // A message that was still on its way counts as not sent, so the phone does not send it again now.
            v.put("type", t == 4 || t == 6 ? 5 : t);
            v.put("seen", 1);
        } else {
            v.put("new", 0);
            v.put("is_read", 1);
        }
        return v;
    }

    private static JSONObject rowsBack(Context c, Shell sh, String kind, DataPack.Reader r, long total, Job job) throws IOException, JSONException {
        boolean sms = kind.equals("@sms");
        String me = c.getPackageName();
        Uri to = Uri.parse(sms ? "content://sms" : "content://call_log/calls");
        Set<String> have = known(c, sh, kind);
        if (sms) sh.run("appops set " + me + " WRITE_SMS allow");
        else {
            sh.run("pm grant " + me + " android.permission.WRITE_CALL_LOG; appops set " + me + " WRITE_CALL_LOG allow");
            if (c.checkSelfPermission("android.permission.WRITE_CALL_LOG") != PackageManager.PERMISSION_GRANTED) throw new Fail("E_DATA_RIGHT", label(kind));
        }
        long[] n = {0, 0, 0};
        try {
            List<JSONObject> batch = new ArrayList<JSONObject>();
            long seen = 0, size = 0;
            while (true) {
                JSONObject o = r.next();
                if (o != null) {
                    seen++;
                    // Without root the phone tells only of messages that came in or went out, so nobody could say whether this one is there already.
                    if (sms && !sh.isRoot() && o.optInt("type", 1) > 2) n[2]++;
                    else if (!have.add(DataPack.same(kind, o))) n[1]++;
                    else { batch.add(o); size += o.optString("body").length() + 200; }
                }
                if (!batch.isEmpty() && (o == null || batch.size() >= 50 || size > 120000)) {
                    job.check();
                    insert(c.getContentResolver(), c, sh, to, kind, batch, n);
                    if (n[0] == 0) throw new Fail("E_DATA_RIGHT", label(kind));
                    batch.clear();
                    size = 0;
                }
                if (seen % 50 == 0 || o == null) job.emit("bytes", "name", label(kind), "dev", "", "done", seen, "size", total, "all", seen, "total", Math.max(1, total));
                if (o == null) break;
            }
        } finally { if (sms) sh.run("appops set " + me + " WRITE_SMS default"); }
        return new JSONObject().put("added", n[0]).put("had", n[1]).put("failed", n[2]);
    }

    private static void insert(ContentResolver to, Context c, Shell sh, Uri u, String kind, List<JSONObject> l, long[] n) throws IOException, JSONException {
        ContentValues[] v = new ContentValues[l.size()];
        for (int i = 0; i < v.length; i++) v[i] = values(kind, l.get(i));
        try {
            int in = to.bulkInsert(u, v);
            n[0] += in;
            n[2] += v.length - in;
        } catch (RuntimeException one) {
            // One entry was refused and the rest of the group with it. See what got in, then go on one by one.
            android.util.Log.w("V60Toolkit", kind, one);
            Set<String> have = known(c, sh, kind);
            for (int i = 0; i < v.length; i++) {
                if (have.contains(DataPack.same(kind, l.get(i)))) { n[0]++; continue; }
                try { if (to.insert(u, v[i]) != null) n[0]++; else n[2]++; } catch (RuntimeException e) { n[2]++; }
            }
        }
    }

    private static JSONObject wifiBack(Shell sh, DataPack.Reader r, long total, Job job) throws IOException, JSONException {
        if (Build.VERSION.SDK_INT < 30 || !sh.run("cmd wifi help 2>&1 | grep -q add-network").ok()) throw new Fail("E_WIFI_OLD");
        Set<String> have = new HashSet<String>();
        String names = "";
        try { for (JSONObject o : wifi(sh)) have.add(WifiList.same(o)); } catch (Fail none) {
            // A new phone may not have the list yet. Without root only the names can be asked for.
            if (!sh.isRoot()) names = sh.run("cmd wifi list-networks").text;
        }
        int added = 0, had = 0, at = 0;
        JSONArray left = new JSONArray();
        JSONObject o;
        while ((o = r.next()) != null) {
            job.check();
            job.emit("bytes", "name", o.optString("ssid"), "dev", "", "done", ++at, "size", total, "all", at, "total", Math.max(1, total));
            if (!have.add(WifiList.same(o)) || WifiList.listed(names, o.optString("ssid"))) { had++; continue; }
            String cmd = WifiList.add(o, Build.VERSION.SDK_INT);
            if (cmd == null) { left.put(o.optString("ssid")); continue; }
            String said = sh.run(cmd).text;
            // A busy phone answers late; then its list shows whether the network is in.
            if (said.contains("Save successful") || !said.contains("Save failed") && sh.run("cmd wifi list-networks").text.contains(o.optString("ssid"))) added++; else left.put(o.optString("ssid"));
        }
        return new JSONObject().put("added", added).put("had", had).put("failed", left.length()).put("left", left);
    }
}
