package dev.lgv60.toolkit.core;

import java.io.IOException;
import org.json.JSONException;
import org.json.JSONObject;

/** Reads and writes files in the owner's repository: the app's own one, or the website's. */
public final class GitHub {
    /** Tests point this at a fake server. */
    public static String api = "https://api.github.com";
    private static final int MAX = 8 << 20;
    private static final String PROOF = "privacy.html";

    private final String repo;
    private final String token;

    public GitHub(String repo, String token) throws Fail {
        if (!repo.matches("[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+")) throw new Fail("E_REPO_NAME");
        if (!token.matches("[A-Za-z0-9_]{20,300}")) throw new Fail("E_TOKEN_FORM");
        this.repo = repo;
        this.token = token;
    }

    private Web call(String method, String path, JSONObject body) throws IOException, JSONException {
        Web w = Web.send(method, api + "/repos/" + repo + path, token, body == null ? null : body.toString(), MAX);
        if (w.code == 401) throw new Fail("E_TOKEN_BAD");
        if (w.code == 403 || w.code == 429) throw new Fail("E_TOKEN_RIGHTS");
        if (w.code == 409 || w.code == 422 && method.equals("PUT")) throw new Fail("E_CONFLICT");
        if (w.code >= 500 || w.code >= 300 && w.code < 400) throw new Fail("E_GITHUB", Integer.toString(w.code));
        return w;
    }

    /**
     * Checks the token and finds where the website lives in the repository: the branch and folder that hold
     * a CNAME file with the site's address. Files put next to it appear on the site.
     */
    public JSONObject find(String site) throws IOException, JSONException {
        Web w = call("GET", "", null);
        if (w.code == 404) throw new Fail("E_REPO_NOT_FOUND", repo);
        JSONObject r = new JSONObject(w.text());
        JSONObject p = r.optJSONObject("permissions");
        if (p != null && !p.optBoolean("push")) throw new Fail("E_TOKEN_RIGHTS");
        if (Cloud.REPO.equalsIgnoreCase(r.optString("full_name", repo))) {
            // Phones read this one without signing in, which works only while everyone may see it.
            if (r.optBoolean("private")) throw new Fail("E_REPO_PRIVATE", Cloud.REPO);
            return new JSONObject().put("repo", r.optString("full_name", repo)).put("branch", Cloud.BRANCH).put("dir", "");
        }
        String main = r.optString("default_branch", "main");
        // Without a CNAME file, a page that is the same in the repository and on the site shows the place.
        byte[] page = null;
        try { Web live = Web.send("GET", Cloud.site + PROOF, null, null, MAX); if (live.code == 200) page = live.body; } catch (IOException offline) { /* CNAME may still do */ }
        for (String branch : new String[] {main, "gh-pages"}) {
            for (String dir : new String[] {"", "docs/", "public/"}) {
                byte[] c = read(dir + "CNAME", branch);
                if (c != null && new String(c, "UTF-8").trim().equalsIgnoreCase(site)) {
                    return new JSONObject().put("repo", r.optString("full_name", repo)).put("branch", branch).put("dir", dir);
                }
                byte[] same = page == null ? null : read(dir + PROOF, branch);
                if (same != null && java.util.Arrays.equals(same, page)) return new JSONObject().put("repo", r.optString("full_name", repo)).put("branch", branch).put("dir", dir);
            }
        }
        throw new Fail("E_NOT_SITE_REPO", Cloud.REPO);
    }

    /** The file's contents, or null when it is not there. */
    public byte[] read(String path, String branch) throws IOException, JSONException {
        JSONObject o = meta(path, branch);
        return o == null ? null : Base64.decode(o.optString("content").replaceAll("\\s", ""));
    }

    private JSONObject meta(String path, String branch) throws IOException, JSONException {
        Web w = call("GET", "/contents/" + path + "?ref=" + branch, null);
        if (w.code == 404) return null;
        return new JSONObject(w.text());
    }

    /** Creates or replaces a file. mustBe is the text the caller last saw, so nobody else's change is lost; null skips that check. */
    public void write(String path, String branch, byte[] data, String message, byte[] mustBe) throws IOException, JSONException {
        JSONObject old = meta(path, branch);
        if (mustBe != null && old != null && !java.util.Arrays.equals(mustBe, Base64.decode(old.optString("content").replaceAll("\\s", "")))) throw new Fail("E_CONFLICT");
        JSONObject b = new JSONObject().put("message", message).put("content", Base64.encode(data)).put("branch", branch);
        if (old != null) b.put("sha", old.getString("sha"));
        Web w = call("PUT", "/contents/" + path, b);
        if (w.code == 404) throw new Fail("E_TOKEN_RIGHTS");
        if (w.code != 200 && w.code != 201) throw new Fail("E_GITHUB", Integer.toString(w.code));
    }
}
