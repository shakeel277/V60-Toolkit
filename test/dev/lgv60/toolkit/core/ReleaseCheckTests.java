package dev.lgv60.toolkit.core;

import org.json.JSONObject;

public final class ReleaseCheckTests {
    private static final String A = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    private static final String B = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    private static JSONObject apk(int code, String sha) throws Exception {
        return new JSONObject().put("code", code).put("version", "5." + code).put("size", 2000000).put("file", "v60-" + code + ".apk").put("sha256", sha);
    }
    static void run() throws Exception {
        System.out.println("Release Manager preflight and promotion");
        final JSONObject old = new JSONObject().put("update", apk(18,A)).put("betaUpdate", apk(20,B));
        Tests.ok(ReleaseCheck.policy(old, apk(19,A), "stable").getString("promotion").equals("beta-ahead"), "Stable behind Beta is explicitly identified");
        Tests.fails("E_BAD_UPDATE", "stable code cannot stay at the existing Stable version", () -> ReleaseCheck.policy(old, apk(18,B), "stable"));
        Tests.fails("E_BAD_UPDATE", "beta code must exceed both published tracks", () -> ReleaseCheck.policy(old, apk(19,A), "beta"));
        Tests.ok(ReleaseCheck.policy(old, apk(20,B), "stable").getString("promotion").equals("same-beta"), "exact same-code Beta APK can be promoted");
        Tests.fails("E_BAD_UPDATE", "different APK with same Beta code cannot be promoted", () -> ReleaseCheck.policy(old, apk(20,A), "stable"));
        Tests.fails("E_BAD_UPDATE", "size mismatch is not exact promotion", () -> ReleaseCheck.policy(old, apk(20,B).put("size",1), "stable"));
        Tests.fails("E_BAD_UPDATE", "version mismatch is not exact promotion", () -> ReleaseCheck.policy(old, apk(20,B).put("version","other"), "stable"));
        Tests.ok(ReleaseCheck.policy(old, apk(21,A), "stable").getString("promotion").equals("newer"), "higher stable version can also update Beta users");
        Tests.ok(ReleaseCheck.policy(new JSONObject(), apk(1,A), "stable").optInt("stableCode") == 0, "first release has no baseline code");
        JSONObject candidate = apk(21,A), pin = new JSONObject(candidate.toString()).put("track", "stable").put("revision", 7);
        Tests.ok(ReleaseCheck.matchesPin(pin,candidate,"stable",7), "exact candidate and saved revision accepted");
        Tests.ok(!ReleaseCheck.matchesPin(new JSONObject(),candidate,"stable",7), "missing preflight pin rejected");
        Tests.ok(!ReleaseCheck.matchesPin(pin,candidate,"beta",7), "changed release channel rejected");
        Tests.ok(!ReleaseCheck.matchesPin(pin,candidate,"stable",8), "changed repository revision rejected");
        Tests.ok(!ReleaseCheck.matchesPin(pin,new JSONObject(candidate.toString()).put("sha256",B),"stable",7), "changed APK digest rejected");
        Tests.ok(!ReleaseCheck.matchesPin(pin,new JSONObject(candidate.toString()).put("size",9),"stable",7), "changed APK size rejected");
        Tests.ok(!ReleaseCheck.matchesPin(pin,new JSONObject(candidate.toString()).put("version","different"),"stable",7), "changed APK version name rejected");
    }
    public static void main(String[] args) throws Exception { run(); }
}
