package dev.lgv60.toolkit.core;

import org.json.JSONObject;

/** Stable is the default. Beta is optional, local, and never used to downgrade. */
public final class UpdateTrack {
    private UpdateTrack() { }

    public static final int MAX_APK = 64 << 20;
    public static final String STABLE = "update", BETA = "betaUpdate";

    public static boolean valid(JSONObject u) {
        if (u == null) return false;
        Object code = u.opt("code"), size = u.opt("size"), version = u.opt("version"), file = u.opt("file"), sha = u.opt("sha256");
        return code instanceof Number && ((Number) code).doubleValue() == ((Number) code).intValue()
                && ((Number) code).intValue() > 0
                && size instanceof Number && ((Number) size).doubleValue() == ((Number) size).longValue()
                && ((Number) size).longValue() > 0 && ((Number) size).longValue() <= MAX_APK
                && version instanceof String && !((String) version).trim().isEmpty() && ((String) version).length() <= 100
                && file instanceof String && ((String) file).matches("[A-Za-z0-9._-]+\\.apk") && ((String) file).length() <= 200
                && sha instanceof String && ((String) sha).matches("[0-9A-Fa-f]{64}");
    }

    /** A download always corresponds to the exact candidate the UI showed. */
    public static boolean matchesOffer(JSONObject offer, JSONObject u, String track) {
        if (offer == null || !valid(u)) return false;
        Object code = offer.opt("code");
        return code instanceof Number && ((Number) code).doubleValue() == u.optInt("code")
                && u.optString("file").equals(offer.opt("file"))
                && offer.opt("sha256") instanceof String && u.optString("sha256").equalsIgnoreCase((String) offer.opt("sha256"))
                && track.equals(offer.opt("channel"));
    }

    public static JSONObject choose(JSONObject d, String preference) {
        if (d == null) return null;
        JSONObject stable = d.optJSONObject(STABLE), beta = d.optJSONObject(BETA);
        if (!valid(stable)) stable = null;
        if ((d.optJSONObject("switches") == null || d.optJSONObject("switches").optBoolean("betaChannel", true)) && "beta".equals(preference) && valid(beta) && (stable == null || beta.optInt("code") > stable.optInt("code"))) return beta;
        return stable;
    }
}
