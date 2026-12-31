package dev.lgv60.toolkit;

import android.content.ContentProviderOperation;
import android.content.ContentProviderResult;
import android.content.ContentValues;
import android.content.Context;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.provider.ContactsContract;
import dev.lgv60.toolkit.core.Base64;
import dev.lgv60.toolkit.core.DataPack;
import dev.lgv60.toolkit.core.Fail;
import dev.lgv60.toolkit.core.Job;
import dev.lgv60.toolkit.core.Shell;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** The address book: every contact with its numbers, mails, addresses, notes and picture, each saved once. */
final class Contacts {
    private static final String ITEM = "vnd.android.cursor.item/", PHOTO = ITEM + "photo", NAME = ITEM + "name";
    /** What every address book understands. Rows that WhatsApp and others add for themselves are made again by them. */
    private static final Set<String> KNOWN = new HashSet<String>(Arrays.asList(NAME, ITEM + "phone_v2", ITEM + "email_v2", ITEM + "postal-address_v2", ITEM + "organization", ITEM + "note", ITEM + "website", ITEM + "nickname", ITEM + "contact_event", ITEM + "im", ITEM + "relation", ITEM + "sip_address", PHOTO));
    private static final int COLS = 10;

    private Contacts() {}

    /** Asked for only when contacts are really saved or put back, not when they are counted. */
    static void allow(Context c, Shell sh) throws IOException {
        String me = c.getPackageName();
        for (String p : new String[] {"READ_CONTACTS", "WRITE_CONTACTS"}) if (c.checkSelfPermission("android.permission." + p) != PackageManager.PERMISSION_GRANTED) sh.run("pm grant " + me + " android.permission." + p + "; appops set " + me + " " + p + " allow; true");
        if (c.checkSelfPermission("android.permission.READ_CONTACTS") != PackageManager.PERMISSION_GRANTED || c.checkSelfPermission("android.permission.WRITE_CONTACTS") != PackageManager.PERMISSION_GRANTED) throw new Fail("E_DATA_RIGHT", PhoneData.label("@contacts"));
    }

    static List<JSONObject> read(Context c) throws IOException, JSONException {
        List<String> cols = new ArrayList<String>(Arrays.asList("contact_id", "mimetype", "display_name", "starred"));
        for (int i = 1; i <= COLS; i++) cols.add("data" + i);
        cols.add("data15");
        List<JSONObject> l = new ArrayList<JSONObject>();
        Cursor q = c.getContentResolver().query(ContactsContract.Data.CONTENT_URI, cols.toArray(new String[0]), null, null, "contact_id");
        if (q == null) throw new Fail("E_DATA_READ", PhoneData.label("@contacts"));
        try {
            long id = Long.MIN_VALUE;
            JSONObject o = null;
            Set<String> seen = new HashSet<String>();
            while (q.moveToNext()) {
                if (o == null || q.getLong(0) != id) {
                    add(l, o);
                    id = q.getLong(0);
                    o = new JSONObject().put("name", q.isNull(2) ? "" : q.getString(2)).put("star", q.getInt(3)).put("items", new JSONArray());
                    seen.clear();
                }
                String type = q.getString(1);
                if (!KNOWN.contains(type)) continue;
                JSONObject x = new JSONObject().put("m", type.substring(ITEM.length()));
                if (type.equals(PHOTO)) { byte[] b = q.getBlob(4 + COLS); if (b == null || b.length > 400000) continue; x.put("p", Base64.encode(b)); }
                else for (int i = 1; i <= COLS; i++) if (!q.isNull(3 + i) && q.getType(3 + i) != Cursor.FIELD_TYPE_BLOB) x.put(Integer.toString(i), q.getString(3 + i));
                // One person can be in several accounts, each with the same number, and needs one name and one picture.
                String same = type.equals(NAME) || type.equals(PHOTO) ? type : type + "|" + DataPack.plain(x.optString("1"));
                if (seen.add(same)) o.getJSONArray("items").put(x);
            }
            add(l, o);
        } finally { q.close(); }
        return l;
    }

    private static void add(List<JSONObject> l, JSONObject o) throws JSONException { if (o != null && o.getJSONArray("items").length() > 0 && !DataPack.same("@contacts", o).isEmpty()) l.add(o); }

    // ---- putting back ----

    static JSONObject restore(Context c, Shell sh, DataPack.Reader r, long total, Job job) throws IOException, JSONException {
        allow(c, sh);
        Set<String> have = new HashSet<String>();
        for (JSONObject o : read(c)) have.add(DataPack.same("@contacts", o));
        long[] n = {0, 0, 0};
        String[] account = {null, null};
        List<JSONObject> batch = new ArrayList<JSONObject>();
        long seen = 0;
        while (true) {
            JSONObject o = r.next();
            if (o != null) { seen++; if (!have.add(DataPack.same("@contacts", o))) n[1]++; else batch.add(o); }
            if (!batch.isEmpty() && (o == null || batch.size() >= 25)) {
                job.check();
                if (!put(c, batch, account)) for (JSONObject x : batch) if (put(c, java.util.Collections.singletonList(x), account)) n[0]++; else n[2]++;
                else n[0] += batch.size();
                batch.clear();
            }
            if (seen % 25 == 0 || o == null) job.emit("bytes", "name", PhoneData.label("@contacts"), "dev", "", "done", seen, "size", total, "all", seen, "total", Math.max(1, total));
            if (o == null) break;
        }
        if (n[0] == 0 && n[2] > 0) throw new Fail("E_DATA_RIGHT", PhoneData.label("@contacts"));
        return new JSONObject().put("added", n[0]).put("had", n[1]).put("failed", n[2]);
    }

    /** Puts a group in as one step: all of it or nothing. account changes when the phone keeps no contacts of its own. */
    private static boolean put(Context c, List<JSONObject> l, String[] account) throws JSONException {
        if (write(c, l, account)) return true;
        if (account[0] != null) return false;
        String[] other = busiest(c);
        if (other == null || !write(c, l, other)) return false;
        account[0] = other[0];
        account[1] = other[1];
        return true;
    }

    private static boolean write(Context c, List<JSONObject> l, String[] account) throws JSONException {
        ArrayList<ContentProviderOperation> ops = new ArrayList<ContentProviderOperation>();
        for (JSONObject o : l) {
            int at = ops.size();
            ops.add(ContentProviderOperation.newInsert(ContactsContract.RawContacts.CONTENT_URI).withValue("account_type", account[0]).withValue("account_name", account[1]).withValue("starred", o.optInt("star")).withYieldAllowed(true).build());
            JSONArray items = o.getJSONArray("items");
            for (int i = 0; i < items.length(); i++) {
                JSONObject x = items.getJSONObject(i);
                String type = ITEM + x.getString("m");
                if (!KNOWN.contains(type)) continue;
                ContentValues v = new ContentValues();
                v.put("mimetype", type);
                if (x.has("p")) v.put("data15", Base64.decode(x.getString("p")));
                for (int k = 1; k <= COLS; k++) if (x.has(Integer.toString(k))) v.put("data" + k, x.getString(Integer.toString(k)));
                ops.add(ContentProviderOperation.newInsert(ContactsContract.Data.CONTENT_URI).withValueBackReference("raw_contact_id", at).withValues(v).build());
            }
        }
        try {
            ContentProviderResult[] r = c.getContentResolver().applyBatch(ContactsContract.AUTHORITY, ops);
            return r.length == ops.size() && r.length > 0 && r[0].uri != null;
        } catch (Exception e) { android.util.Log.w("V60Toolkit", "contacts", e); return false; }
    }

    /** The account that holds most contacts, for phones that refuse contacts without one. */
    private static String[] busiest(Context c) {
        Map<String, Integer> n = new HashMap<String, Integer>();
        Cursor q = null;
        try {
            q = c.getContentResolver().query(ContactsContract.RawContacts.CONTENT_URI, new String[] {"account_type", "account_name"}, "deleted=0", null, null);
            while (q != null && q.moveToNext()) {
                if (q.isNull(0) || q.isNull(1) || q.getString(0).matches(".*(whatsapp|telegram|viber|signal).*")) continue;
                String k = q.getString(0) + "\n" + q.getString(1);
                n.put(k, n.containsKey(k) ? n.get(k) + 1 : 1);
            }
        } catch (RuntimeException e) { return null; } finally { if (q != null) q.close(); }
        String best = null;
        for (Map.Entry<String, Integer> e : n.entrySet()) if (best == null || e.getValue() > n.get(best)) best = e.getKey();
        return best == null ? null : best.split("\n", 2);
    }
}
