package dev.lgv60.toolkit.core;

import com.sun.net.httpserver.*;
import java.io.*;
import java.net.*;
import java.util.*;
import org.json.*;

/** The vault, the GitHub client and the online count, against a small server that answers as GitHub and Abacus do. */
public class CloudTests {
    static final Map<String, byte[]> files = new HashMap<String, byte[]>();
    static final Map<String, Long> counts = new HashMap<String, Long>();
    static final String TOKEN = "github_pat_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    static boolean push = true, hidden; static String lastAuth; static int siteAuth;
    static String sha(byte[] b) throws Exception { return Io.hex(Io.sha().digest(b)).substring(0, 40); }
    static void say(HttpExchange x, int c, String s) throws IOException { byte[] b = s.getBytes("UTF-8"); x.sendResponseHeaders(c, b.length == 0 ? -1 : b.length); if (b.length > 0) x.getResponseBody().write(b); x.close(); }
    static void fails(String code, String what, Tests.Run r) throws Exception { Tests.fails(code, what, r); }

    static void run(File root) throws Exception {
        UpdateTrackTests.run();
        ReleaseCheckTests.run();
        System.out.println("Admin password and token");
        final Vault v = new Vault(new File(root, "admin.json")); final JSONObject secret = new JSONObject().put("token", TOKEN).put("repo", "dark/site");
        fails("E_PASSWORD_SHORT", "a short password is refused", new Tests.Run() { public void go() throws Exception { v.save("1234567", secret); } });
        v.save("correct horse", secret); String raw = Io.readText(new File(root, "admin.json"));
        Tests.ok(!raw.contains(TOKEN) && !raw.contains("dark/site") && !raw.contains("correct"), "token, repository and password are not readable in the file");
        Tests.ok(v.open("correct horse", 0).getString("token").equals(TOKEN), "the right password opens it");
        for (int i = 0; i < 5; i++) fails("E_BAD_PASSWORD", "wrong password " + (i + 1), new Tests.Run() { public void go() throws Exception { v.open("wrong horse", 1000); } });
        fails("E_WAIT", "after five misses even the right password must wait", new Tests.Run() { public void go() throws Exception { v.open("correct horse", 2000); } });
        Tests.ok(v.open("correct horse", 40000).getString("repo").equals("dark/site"), "and works after the wait");

        HttpServer s = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0); String base = "http://127.0.0.1:" + s.getAddress().getPort() + "/"; GitHub.api = base + "api"; Cloud.site = base + "site/"; Cloud.home = base + "home/"; Cloud.counter = base + "count/";
        s.createContext("/api/repos/", new HttpHandler() { public void handle(HttpExchange x) throws IOException { try {
            lastAuth = x.getRequestHeaders().getFirst("Authorization"); String p = x.getRequestURI().getPath().substring("/api/repos/".length()); byte[] in = Io.readAll(x.getRequestBody());
            if (!("Bearer " + TOKEN).equals(lastAuth)) { say(x, 401, "{\"message\":\"Bad credentials\"}"); return; }
            if (!p.startsWith("dark/site") && !p.startsWith("dark/other") && !p.startsWith(Cloud.REPO)) { say(x, 404, "{}"); return; }
            String repo = p.startsWith("dark/site") ? "dark/site" : p.startsWith(Cloud.REPO) ? Cloud.REPO : "dark/other"; if (p.equals(repo)) { say(x, 200, "{\"full_name\":\"" + repo + "\",\"private\":" + hidden + ",\"default_branch\":\"main\",\"permissions\":{\"push\":" + push + "}}"); return; }
            String f = p.substring(repo.length() + "/contents/".length());
            if (x.getRequestMethod().equals("GET")) {
                String k = repo + ":" + x.getRequestURI().getQuery().replace("ref=", "") + ":" + f;
                byte[] d = files.get(k);
                if (d == null) { say(x,404,"{}"); return; }
                if ("application/vnd.github.raw+json".equals(x.getRequestHeaders().getFirst("Accept"))) {
                    if (f.endsWith("/redirect.apk")) { x.getResponseHeaders().set("Location", Cloud.site + "redirect-target"); x.sendResponseHeaders(302, -1); x.close(); return; }
                    x.sendResponseHeaders(200, d.length); x.getResponseBody().write(d); x.close(); return;
                }
                if (d.length > 1048576 || f.endsWith("/redirect.apk"))
                    say(x,200,new JSONObject().put("sha",sha(d)).put("content","").put("encoding","none").put("size",d.length).toString());
                else say(x, 200, new JSONObject().put("sha", sha(d)).put("content", java.util.Base64.getMimeEncoder(60, "\n".getBytes()).encodeToString(d) + "\n").toString());
                return;
            }
            JSONObject b = new JSONObject(new String(in, "UTF-8")); String k = repo + ":" + b.getString("branch") + ":" + f; byte[] old = files.get(k);
            if (!push) { say(x, 403, "{}"); return; }
            if (f.endsWith("/race.apk") && old == null) { old = new byte[] {7}; files.put(k, old); }
            if (old != null && !b.has("sha")) { say(x, 422, "{\"message\":\"sha wasn't supplied\"}"); return; } if (old != null && !sha(old).equals(b.getString("sha"))) { say(x, 409, "{}"); return; }
            files.put(k, java.util.Base64.getDecoder().decode(b.getString("content"))); say(x, old == null ? 201 : 200, "{}");
        } catch (Exception e) { e.printStackTrace(); say(x, 500, "{}"); } } });
        s.createContext("/site/", new HttpHandler() { public void handle(HttpExchange x) throws IOException { if (x.getRequestHeaders().containsKey("Authorization")) siteAuth++; byte[] d = files.get("dark/site:main:docs/" + x.getRequestURI().getPath().substring(6)); if (d == null) say(x, 404, "no"); else say(x, 200, new String(d, "UTF-8")); } });
        s.createContext("/home/", new HttpHandler() { public void handle(HttpExchange x) throws IOException { if (x.getRequestHeaders().containsKey("Authorization")) siteAuth++; byte[] d = files.get(Cloud.REPO + ":main:" + x.getRequestURI().getPath().substring(6)); if (d == null) say(x, 404, "404: Not Found"); else say(x, 200, new String(d, "UTF-8")); } });
        s.createContext("/count/", new HttpHandler() { public void handle(HttpExchange x) throws IOException { String[] p = x.getRequestURI().getPath().split("/"); String k = p[4]; if (!k.matches("[A-Za-z0-9_.-]{3,64}") || !p[3].matches("[A-Za-z0-9_.-]{3,64}")) { say(x, 400, "{}"); return; } Long n = counts.get(k); if (p[2].equals("hit")) { n = n == null ? 1 : n + 1; counts.put(k, n); } if (n == null) say(x, 404, "{\"error\":\"Key not found\"}"); else say(x, 200, "{\"value\":" + n + "}"); } });
        s.start();

        System.out.println("Publishing to GitHub");
        files.put("dark/site:main:docs/CNAME", "www.lgv60.dev\n".getBytes()); files.put("dark/other:main:CNAME", "example.com".getBytes());
        fails("E_REPO_NAME", "a repository without an owner", new Tests.Run() { public void go() throws Exception { new GitHub("site", TOKEN); } });
        fails("E_TOKEN_FORM", "text that is not a token", new Tests.Run() { public void go() throws Exception { new GitHub("dark/site", "my token"); } });
        fails("E_TOKEN_BAD", "a token GitHub does not know", new Tests.Run() { public void go() throws Exception { new GitHub("dark/site", TOKEN + "x").find(Cloud.SITE); } });
        fails("E_REPO_NOT_FOUND", "a repository the token cannot see", new Tests.Run() { public void go() throws Exception { new GitHub("dark/none", TOKEN).find(Cloud.SITE); } });
        fails("E_NOT_SITE_REPO", "a repository that is not the website's", new Tests.Run() { public void go() throws Exception { new GitHub("dark/other", TOKEN).find(Cloud.SITE); } });
        push = false; fails("E_TOKEN_RIGHTS", "a token that may only read", new Tests.Run() { public void go() throws Exception { new GitHub("dark/site", TOKEN).find(Cloud.SITE); } }); push = true;
        final GitHub g = new GitHub("dark/site", TOKEN); JSONObject at = g.find(Cloud.SITE); Tests.ok(at.getString("dir").equals("docs/") && at.getString("branch").equals("main"), "finds the folder the website is served from");
        byte[] cn = files.remove("dark/site:main:docs/CNAME"); files.put("dark/site:main:docs/privacy.html", "<h1>Privacy</h1>".getBytes()); Tests.ok(g.find(Cloud.SITE).getString("dir").equals("docs/"), "also when there is no CNAME file"); files.put("dark/site:main:docs/CNAME", cn);
        final String immutable = "docs/toolkit/V60-Toolkit-17.apk", immutableKey = "dark/site:main:" + immutable;
        final byte[] apkBytes = new byte[] {1, 2, 3, 4}, otherApk = new byte[] {4, 3, 2, 1};
        g.create(immutable, "main", apkBytes, "release");
        final byte[] uploaded = files.get(immutableKey);
        Tests.ok(Arrays.equals(uploaded, apkBytes), "versioned APK is created");
        g.create(immutable, "main", apkBytes, "identical retry");
        Tests.ok(files.get(immutableKey) == uploaded, "exact retry does not overwrite the existing blob");
        fails("E_CONFLICT", "different APK cannot overwrite the same code", new Tests.Run() { public void go() throws Exception { g.create(immutable, "main", otherApk, "late editor"); } });
        Tests.ok(files.get(immutableKey) == uploaded, "live APK bytes untouched by stale publication");
        final byte[] large = new byte[1100000]; large[0] = 11; large[large.length-1]=22;
        final String largeFile = "docs/toolkit/large.apk", largeKey = "dark/site:main:" + largeFile;
        files.put(largeKey, large);
        g.create(largeFile,"main",large,"retry larger APK");
        Tests.ok(files.get(largeKey) == large, "exact raw retry succeeds when Contents metadata omits large file bytes");
        final byte[] altered = large.clone(); altered[500]=1;
        fails("E_CONFLICT", "large APK same-size mismatch cannot overwrite the release", () -> g.create(largeFile,"main",altered,"bad large retry"));
        Tests.ok(files.get(largeKey) == large, "larger APK still untouched");
        final String redirected = "docs/toolkit/redirect.apk"; files.put("dark/site:main:" + redirected, apkBytes);
        fails("E_GITHUB", "raw API redirect is rejected rather than following with token", () -> g.create(redirected,"main",apkBytes,"redirect"));
        Tests.ok(siteAuth == 0, "raw fallback never passes the token to redirect destination");
        fails("E_CONFLICT", "a file concurrently created between read and upload is not overwritten", new Tests.Run() { public void go() throws Exception { g.create("docs/toolkit/race.apk", "main", apkBytes, "race"); } });
        Tests.ok(Arrays.equals(files.get("dark/site:main:docs/toolkit/race.apk"), new byte[] {7}), "the racing upload remains untouched");
        final String absent = "docs/toolkit/new.json";
        g.write(absent, "main", otherApk, "first edit", new byte[0]);
        fails("E_CONFLICT", "a concurrent first publication is not overwritten", new Tests.Run() { public void go() throws Exception { g.write(absent, "main", apkBytes, "stale first edit", new byte[0]); } });
        files.remove("dark/site:main:" + absent);
        fails("E_CONFLICT", "a concurrently deleted file is not silently recreated", new Tests.Run() { public void go() throws Exception { g.write(absent, "main", apkBytes, "stale edit", otherApk); } });
        final String path = at.getString("dir") + Cloud.DIR + Cloud.FILE; final Cloud user = new Cloud(new File(root, "published.json"));
        Tests.ok(user.fetch(0) == null && user.saved() == null, "nothing published yet"); final byte[] one = "{\"v\":1,\"rev\":1,\"owner\":{\"name\":\"Dark \u062f\"}}".getBytes("UTF-8");
        g.write(path, "main", one, "first", null); Tests.ok(user.fetch(0).getJSONObject("owner").getString("name").equals("Dark \u062f"), "every app reads what was published"); Tests.ok(user.saved().getInt("rev") == 1, "and keeps it for when there is no internet");
        final byte[] two = "{\"v\":1,\"rev\":2}".getBytes(); g.write(path, "main", two, "second", one); Tests.ok(user.fetch(60000).getInt("rev") == 2, "an edit replaces it");
        fails("E_CONFLICT", "a change made elsewhere in the meantime is not overwritten", new Tests.Run() { public void go() throws Exception { g.write(path, "main", one, "late", one); } }); Tests.ok(siteAuth == 0, "the token is never sent to the website");

        System.out.println("The app's own repository");
        files.put(Cloud.REPO + ":main:README.md", "# V60-Toolkit".getBytes()); hidden = true; fails("E_REPO_PRIVATE", "a private one is explained: phones could not read it", new Tests.Run() { public void go() throws Exception { new GitHub(Cloud.REPO, TOKEN).find(Cloud.SITE); } }); hidden = false;
        final GitHub own = new GitHub(Cloud.REPO, TOKEN); JSONObject h = own.find(Cloud.SITE); Tests.ok(h.getString("dir").equals("") && h.getString("branch").equals("main") && Cloud.base(h.getString("repo")).equals(Cloud.home) && Cloud.base("dark/site").equals(Cloud.site), "a repository with only a README is enough");
        own.write("toolkit/app.json", "main", "{\"v\":1,\"rev\":1,\"time\":500}".getBytes(), "first", null); JSONObject got = user.fetch(0); Tests.ok(got.getLong("time") == 500 && got.getString("from").equals(Cloud.home), "every app reads what is published there");
        g.write(path, "main", "{\"v\":1,\"rev\":9,\"time\":400}".getBytes(), "old", null); Tests.ok(user.fetch(0).getLong("time") == 500, "the newer of the two places counts"); files.put(Cloud.REPO + ":main:toolkit/app.json", "<html>".getBytes()); Tests.ok(user.fetch(0).getLong("time") == 400, "one broken place does not take the other down"); Tests.ok(siteAuth == 0, "the token goes to GitHub's programming address only");

        System.out.println("People online");
        JSONObject a = new JSONObject(), b = new JSONObject(); long t = 1000L * 600000L; Cloud.online(t, true, a); JSONObject r = Cloud.online(t + 1000, true, b); Tests.ok(r.getLong("now") == 2 && r.getLong("today") == 2 && r.getLong("all") == 2, "two phones count as two");
        r = Cloud.online(t + 2000, true, a); Tests.ok(r.getLong("now") == 2 && r.getLong("today") == 2, "asking again does not count twice"); r = Cloud.online(t + 600000, true, a); Tests.ok(r.getLong("now") == 2 && r.getLong("all") == 2, "the next ten minutes do not start at one");
        r = Cloud.online(t + 1000, false, new JSONObject()); Tests.ok(r.getLong("today") == 2, "a phone that does not want to be counted only looks"); s.stop(0);
    }
}
