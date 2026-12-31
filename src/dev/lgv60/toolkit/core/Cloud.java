package dev.lgv60.toolkit.core;

import java.io.File;
import java.io.IOException;
import org.json.JSONException;
import org.json.JSONObject;

/** What the owner has published. Every app reads it from the owner's public repository or from the website; only the owner's token can change it. */
public final class Cloud {
    /** The repository every app reads. It must be public. */
    public static final String REPO = "shakeel277/V60-Toolkit", BRANCH = "main";
    public static final String SITE = "www.lgv60.dev", DIR = "toolkit/", FILE = "app.json";
    /** Tests point these at a fake server. */
    public static String home = "https://raw.githubusercontent.com/" + REPO + "/" + BRANCH + "/", site = "https://" + SITE + "/", counter = "https://abacus.jasoncameron.dev/";
    private static final String SPACE = "v60-toolkit.lgv60.dev";
    private static final long SLOT = 600000L;

    private final File cache;

    public Cloud(File cache) { this.cache = cache; }

    /** The last published data this phone has seen, or null. */
    public JSONObject saved() {
        try { return cache.isFile() ? new JSONObject(Io.readText(cache)) : null; } catch (Exception broken) { cache.delete(); return null; }
    }

    /** Where apps read what a repository publishes. */
    public static String base(String repo) { return REPO.equalsIgnoreCase(repo) ? home : site; }

    /** Gets the newest published data. Returns null when nothing has been published yet. */
    public JSONObject fetch(long now) throws IOException {
        JSONObject best = null;
        boolean unsure = false;
        for (String from : new String[] {home, site}) {
            try {
                // The minute in the address keeps the web server's cache from handing out old data for long.
                Web w = Web.send("GET", from + DIR + FILE + "?t=" + now / 60000L, null, null, 4 << 20);
                if (w.code == 404) continue;
                JSONObject o = w.code == 200 ? new JSONObject(w.text()) : new JSONObject();
                if (o.optInt("v") < 1) unsure = true;
                else if (best == null || o.optLong("time") > best.optLong("time")) best = o.put("from", from);
            } catch (IOException e) { unsure = true; } catch (JSONException e) { unsure = true; }
        }
        if (best == null) { if (unsure) throw new Fail("E_OFFLINE"); return null; }
        try { Io.writeText(cache, best.toString()); } catch (IOException full) { /* shown now, read again next time */ }
        return best;
    }

    // ---- people online ----

    private static long hit(String key) throws IOException { return value(Web.send("GET", counter + "hit/" + SPACE + "/" + key, null, null, 4096)); }
    private static long get(String key) throws IOException { return value(Web.send("GET", counter + "get/" + SPACE + "/" + key, null, null, 4096)); }

    private static long value(Web w) throws IOException {
        if (w.code == 404) return 0;
        if (w.code != 200) throw new Fail("E_OFFLINE");
        try { return new JSONObject(w.text()).getLong("value"); } catch (JSONException e) { throw new Fail("E_OFFLINE"); }
    }

    /**
     * Adds this phone once to the current ten minutes, once to today and once ever, then reads the totals.
     * done remembers what was already counted, so nobody is counted twice. Only "+1" is sent.
     */
    public static JSONObject online(long now, boolean count, JSONObject done) throws IOException, JSONException {
        String slot = "on-" + now / SLOT, last = "on-" + (now / SLOT - 1), day = "day-" + now / 86400000L;
        long a = one(slot, "slot", count, done), today = one(day, "day", count, done), all = one("phones", "all", count, done);
        // Early in a slot few have been counted yet, so the previous one is used while it is higher.
        return new JSONObject().put("now", Math.max(a, get(last))).put("today", today).put("all", all).put("done", done);
    }

    private static long one(String key, String kind, boolean count, JSONObject done) throws IOException, JSONException {
        if (!count || key.equals(done.optString(kind))) return get(key);
        long v = hit(key);
        done.put(kind, key);
        return v;
    }
}
