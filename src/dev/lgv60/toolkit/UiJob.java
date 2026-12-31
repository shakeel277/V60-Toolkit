package dev.lgv60.toolkit;

import dev.lgv60.toolkit.core.Job;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** A job whose events go to the interface, the notification and the log. */
final class UiJob extends Job {
    final String kind;
    final String title;
    private final JSONArray events = new JSONArray();
    private final StringBuilder log = new StringBuilder();
    private JSONObject bytes;
    private long lastSent;
    private int lastPercent = -1;
    private JSONObject end;

    UiJob(String kind, String title) { this.kind = kind; this.title = title; }

    @Override public synchronized void emit(String code, Object... d) {
        try {
            JSONObject o = new JSONObject().put("e", code);
            for (int i = 0; i + 1 < d.length; i += 2) o.put((String) d[i], d[i + 1]);
            if (code.equals("bytes")) {
                bytes = o;
                long now = android.os.SystemClock.elapsedRealtime(), all = o.optLong("all"), total = o.optLong("total");
                if (now - lastSent < 80 && all < total) return;
                lastSent = now;
                int pc = total > 0 ? (int) (all * 100 / total) : 0;
                if (pc != lastPercent) { lastPercent = pc; WorkService.progress(title, pc); }
            } else {
                events.put(o);
                log.append(o.toString()).append('\n');
            }
            Engine.push("job", o);
        } catch (JSONException e) { throw new IllegalStateException(e); }
    }

    synchronized void finish(JSONObject result) {
        end = result;
        log.append(result.toString()).append('\n');
        Engine.push("done", result);
    }

    /** Everything so far, for an interface that was reopened while the job ran. */
    synchronized JSONObject replay() throws JSONException {
        return new JSONObject().put("kind", kind).put("title", title).put("events", events).put("bytes", bytes).put("end", end);
    }

    synchronized String text() { return log.toString(); }

    /** Everything the job said as its result, in one object. */
    synchronized JSONObject result() throws JSONException {
        JSONObject r = new JSONObject();
        for (int i = 0; i < events.length(); i++) {
            JSONObject o = events.getJSONObject(i);
            if (o.optString("e").equals("result")) for (java.util.Iterator<String> k = o.keys(); k.hasNext(); ) { String x = k.next(); if (!x.equals("e")) r.put(x, o.get(x)); }
        }
        return r;
    }
}
