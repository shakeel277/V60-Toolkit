package dev.lgv60.toolkit.core;

import org.json.JSONException;
import org.json.JSONObject;

/** Independent release checks shared between owner preflight and the actual publication gate. */
public final class ReleaseCheck {
    private ReleaseCheck() { }

    public static JSONObject policy(JSONObject old, JSONObject candidate, String track) throws Exception {
        if (!"stable".equals(track) && !"beta".equals(track)) throw new Fail("E_BAD_UPDATE", "Unknown release channel");
        JSONObject stable = old.optJSONObject(UpdateTrack.STABLE), beta = old.optJSONObject(UpdateTrack.BETA);
        int stableCode = stable == null ? 0 : stable.optInt("code"), betaCode = beta == null ? 0 : beta.optInt("code");
        boolean toBeta = "beta".equals(track);
        int code = candidate.optInt("code");
        String sha = candidate.optString("sha256");
        if (code <= 0 || !sha.matches("[0-9a-fA-F]{64}") || candidate.optString("version").trim().isEmpty()) throw new Fail("E_BAD_UPDATE", "Candidate version or digest is missing");
        if (stable != null && stableCode < 1 || beta != null && betaCode < 1) throw new Fail("E_BAD_UPDATE", "Published version metadata is invalid");
        if (code <= (toBeta ? Math.max(stableCode, betaCode) : stableCode))
            throw new Fail("E_BAD_UPDATE", "Version code must be higher than the existing channel");
        String promotion = "none";
        if (!toBeta && beta != null) {
            if (code == betaCode) {
                // Two different APKs at one Android versionCode strand Beta users on the wrong build.
                if (!UpdateTrack.valid(beta) || !sha.equalsIgnoreCase(beta.optString("sha256"))
                        || candidate.optLong("size") != beta.optLong("size") || !candidate.optString("version").equals(beta.optString("version")))
                    throw new Fail("E_BAD_UPDATE", "This version code already belongs to a different Beta APK. Increase the version code.");
                promotion = "same-beta";
            } else if (code < betaCode) promotion = "beta-ahead";
            else promotion = "newer";
        }
        return new JSONObject().put("stableCode", stableCode).put("stableVersion", stable == null ? "" : stable.optString("version"))
                .put("betaCode", betaCode).put("betaVersion", beta == null ? "" : beta.optString("version")).put("promotion", promotion);
    }

    /** A file picked earlier can be changed outside the app. Never publish an unreviewed digest or channel. */
    public static boolean matchesPin(JSONObject pin, JSONObject actual, String track, int revision) {
        if (pin == null || actual == null) return false;
        Object code = pin.opt("code"), rev = pin.opt("revision"), size = pin.opt("size");
        return code instanceof Number && ((Number) code).doubleValue() == actual.optInt("code")
                && rev instanceof Number && ((Number) rev).doubleValue() == revision
                && size instanceof Number && ((Number) size).doubleValue() == actual.optLong("size")
                && actual.optString("version").equals(pin.opt("version"))
                && track.equals(pin.opt("track"))
                && pin.opt("sha256") instanceof String && actual.optString("sha256").equalsIgnoreCase((String) pin.opt("sha256"));
    }
}
