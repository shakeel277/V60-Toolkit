package dev.lgv60.toolkit.core;

import org.json.JSONObject;

public final class UpdateTrackTests {
    private static JSONObject update(int code, String file) throws Exception {
        return new JSONObject().put("version", "5.7").put("code", code).put("size", 884000)
                .put("file", file).put("sha256", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
    }

    static void run() throws Exception {
        System.out.println("Stable and Beta update selection");
        JSONObject stable = update(15, "stable.apk"), beta = update(16, "beta.apk"), d = new JSONObject().put("update", stable).put("betaUpdate", beta);
        Tests.ok(UpdateTrack.choose(d, "") == stable && UpdateTrack.choose(d, "stable") == stable && UpdateTrack.choose(d, "unknown") == stable, "Stable is the safe default");
        Tests.ok(UpdateTrack.choose(d, "beta") == beta, "Beta opt-in picks a higher valid code");
        Tests.ok(UpdateTrack.choose(new JSONObject().put("update", stable), "beta") == stable, "missing beta falls back to Stable");
        beta.put("code", 15);
        Tests.ok(UpdateTrack.choose(d, "beta") == stable, "same-version beta does not supersede Stable");
        beta.put("code", 14);
        Tests.ok(UpdateTrack.choose(d, "beta") == stable, "older beta does not supersede Stable");
        beta.put("code", 16).put("file", "../beta.apk");
        Tests.ok(UpdateTrack.choose(d, "beta") == stable, "path traversal rejected");
        beta.put("file", "beta.apk").put("sha256", "bad");
        Tests.ok(UpdateTrack.choose(d, "beta") == stable, "invalid SHA-256 rejected");
        beta.put("sha256", stable.getString("sha256")).put("size", ((long) UpdateTrack.MAX_APK) + 1);
        Tests.ok(UpdateTrack.choose(d, "beta") == stable, "oversized update rejected");
        beta.put("size", 1.25);
        Tests.ok(UpdateTrack.choose(d, "beta") == stable, "fractional sizes rejected");
        beta.put("size", 884000).put("code", "16");
        Tests.ok(UpdateTrack.choose(d, "beta") == stable, "string version codes rejected");
        beta.put("code", 16);
        Tests.ok(UpdateTrack.choose(new JSONObject().put("betaUpdate", beta), "stable") == null, "Stable users never receive a beta-only feed");
        Tests.ok(UpdateTrack.choose(new JSONObject().put("betaUpdate", beta), "beta") == beta, "only opt-in users receive a beta-only feed");
        Tests.ok(UpdateTrack.choose(new JSONObject().put("update", stable).put("betaUpdate", beta).put("switches", new JSONObject().put("betaChannel", false)), "beta") == stable, "owner disabled beta; opted-in user falls back to stable");
        Tests.ok(UpdateTrack.choose(new JSONObject().put("betaUpdate", beta).put("switches", new JSONObject().put("betaChannel", false)), "beta") == null, "disabled beta-only feed supplies no candidate");
        JSONObject pin = new JSONObject().put("code", 16).put("file", beta.getString("file")).put("sha256", beta.getString("sha256")).put("channel", "beta");
        Tests.ok(UpdateTrack.matchesOffer(pin, beta, "beta"), "exact shown candidate accepted");
        Tests.ok(!UpdateTrack.matchesOffer(new JSONObject(), beta, "beta"), "missing confirmation pin rejected");
        Tests.ok(!UpdateTrack.matchesOffer(new JSONObject(pin.toString()).put("code", "16"), beta, "beta"), "incorrect code type rejected");
        Tests.ok(!UpdateTrack.matchesOffer(new JSONObject(pin.toString()).put("sha256", "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"), beta, "beta"), "changed digest rejected");
        Tests.ok(!UpdateTrack.matchesOffer(new JSONObject(pin.toString()).put("file", "other.apk"), beta, "beta"), "changed file rejected");
        Tests.ok(!UpdateTrack.matchesOffer(pin, beta, "stable"), "changed channel rejected");
    }

    public static void main(String[] args) throws Exception { run(); }
}
