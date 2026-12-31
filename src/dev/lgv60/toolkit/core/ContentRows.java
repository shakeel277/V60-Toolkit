package dev.lgv60.toolkit.core;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONException;
import org.json.JSONObject;

/** What Android's own "content query" command prints, taken apart again. This is how messages and calls are read without root. */
public final class ContentRows {
    private ContentRows() {}

    /** The last column may hold anything, line breaks included. Returns null when the command was not let in. */
    public static List<JSONObject> query(Shell sh, String uri, String[] cols) throws IOException, JSONException {
        StringBuilder p = new StringBuilder();
        for (String c : cols) p.append(p.length() > 0 ? ":" : "").append(c);
        Shell.Proc x = sh.start("content query --uri " + uri + " --projection " + p + " 2>/dev/null");
        try { return read(new BufferedReader(new InputStreamReader(x.out(), "UTF-8"), 65536), cols); } finally { x.kill(); }
    }

    static List<JSONObject> read(BufferedReader in, String[] cols) throws IOException, JSONException {
        List<JSONObject> l = new ArrayList<JSONObject>();
        StringBuilder row = null;
        boolean said = false;
        String s;
        while ((s = line(in)) != null) {
            // A message may contain something that looks like a row; the running number and the first column tell them apart.
            if (s.startsWith("Row: " + (row == null ? 0 : l.size() + 1) + " " + cols[0] + "=")) {
                if (row != null) l.add(one(row.toString(), cols));
                row = new StringBuilder(s);
                said = true;
            } else if (row != null) row.append('\n').append(s);
            else if (s.startsWith("No result found")) said = true;
        }
        if (row != null) l.add(one(row.toString(), cols));
        return said ? l : null;
    }

    /** Up to the next line feed and nothing else: a message can hold a carriage return, which readLine would swallow. */
    private static String line(BufferedReader in) throws IOException {
        int c = in.read();
        if (c < 0) return null;
        StringBuilder b = new StringBuilder();
        for (; c >= 0 && c != '\n'; c = in.read()) b.append((char) c);
        return b.toString();
    }

    private static JSONObject one(String s, String[] cols) throws JSONException, Fail {
        JSONObject o = new JSONObject();
        int at = s.indexOf(cols[0] + "=") + cols[0].length() + 1;
        for (int i = 0; i < cols.length; i++) {
            int end = i + 1 < cols.length ? s.indexOf(", " + cols[i + 1] + "=", at) : s.length();
            if (end < 0) throw new Fail("E_DATA_READ", cols[i]);
            String v = s.substring(at, end);
            if (!v.equals("NULL")) { if (v.matches("-?[0-9]{1,18}") && !TEXT.contains(cols[i])) o.put(cols[i], Long.parseLong(v)); else o.put(cols[i], v); }
            at = i + 1 < cols.length ? end + cols[i + 1].length() + 3 : end;
        }
        return o;
    }

    /** Digits in these are text: a number may begin with a zero, and a message may be a code. */
    private static final java.util.Set<String> TEXT = new java.util.HashSet<String>(java.util.Arrays.asList("address", "body", "subject", "service_center", "number", "name", "numberlabel", "countryiso", "geocoded_location", "post_dial_digits", "via_number"));
}
