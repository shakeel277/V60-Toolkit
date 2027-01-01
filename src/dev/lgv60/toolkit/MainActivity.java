package dev.lgv60.toolkit;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import dev.lgv60.toolkit.core.Fail;
import dev.lgv60.toolkit.core.Tint;
import dev.lgv60.toolkit.core.StartupLook;
import dev.lgv60.toolkit.core.Io;
import android.graphics.drawable.ColorDrawable;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;
import org.json.JSONObject;

/** Shows the interface, which is a page inside the app. That page is the only one that can ever load here. */
public class MainActivity extends Activity implements Engine.Ui {
    private static final String HOST = "v60.toolkit";
    private static final int PICK = 1, STORAGE = 2, NOTIFY = 3, CREATE = 4, FETCH = 5, PICK_MANY = 6;
    private final ExecutorService calls = Executors.newCachedThreadPool();
    private WebView web;
    private Engine engine;
    private StartupLook launchLook;
    private boolean barsSet, lastBarLight;
    private int lastBarColor;
    private String pickId;
    private boolean asleep;
    private boolean asked;
    private volatile boolean awake;
    private volatile boolean front;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        engine = Engine.get(this);
        android.content.SharedPreferences p = getSharedPreferences("app", 0);
        launchLook = StartupLook.prepaint(p.getString("ui_look", "{}"), "1".equals(p.getString("ui_uiDesign57", "")), (getResources().getConfiguration().uiMode & 48) == 32);
        web = new WebView(this);
        applyBars(launchLook.color, launchLook.light);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        web.setWebViewClient(new Client());
        web.addJavascriptInterface(new Bridge(), "Native");
        setContentView(web);
        Engine.attach(this);
        web.loadUrl("https://" + HOST + "/index.html");
    }

    @Override protected void onResume() { super.onResume(); front = true; engine.showUnseen(); web.onResume(); if (asleep) push("env", "null"); asleep = false; }
    /** The phone went from day to night, or back. */
    @Override public void onConfigurationChanged(android.content.res.Configuration n) { super.onConfigurationChanged(n); push("env", "null"); }
    @Override public boolean show(final Intent i) {
        if (!front) return false;
        runOnUiThread(new Runnable() { @Override public void run() { try { startActivity(i); } catch (Exception e) { push("toast", "\"E_INSTALL\""); } } });
        return true;
    }
    @Override protected void onPause() { front = false; asleep = true; super.onPause(); }

    @Override protected void onDestroy() {
        Engine.detach(this);
        web.removeJavascriptInterface("Native");
        web.destroy();
        calls.shutdown();
        super.onDestroy();
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("window.V60 ? V60.back() : false", new android.webkit.ValueCallback<String>() {
            @Override public void onReceiveValue(String v) { if (!"true".equals(v)) moveTaskToBack(true); }
        });
    }

    private void js(final String code) { runOnUiThread(new Runnable() { @Override public void run() { if (!isDestroyed()) web.evaluateJavascript(code, null); } }); }

    @Override public void push(String type, String json) {
        final boolean job = type.equals("job"), done = type.equals("done");
        if (job != awake && (job || done)) {
            awake = job;
            runOnUiThread(new Runnable() { @Override public void run() { web.setKeepScreenOn(job); } });
        }
        js("window.V60&&V60.push(" + JSONObject.quote(type) + "," + safe(json) + ")");
    }

    private void reply(String id, Object value, Fail f) {
        try {
            JSONObject o = new JSONObject();
            if (f == null) o.put("ok", value == null ? JSONObject.NULL : value); else o.put("code", f.code).put("detail", f.detail);
            js("window.V60&&V60.reply(" + JSONObject.quote(id) + "," + safe(o.toString()) + ")");
        } catch (JSONException e) { throw new IllegalStateException(e); }
    }

    /** Android stops showing the question after two refusals; from then on only its settings page helps. */
    private boolean shouldAskAgain() { return !asked || shouldShowRequestPermissionRationale("android.permission.POST_NOTIFICATIONS"); }

    private static String safe(String json) { return json.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029"); }

    private void applyBars(int color, boolean light) {
        if (barsSet && lastBarColor == color && lastBarLight == light) return;
        barsSet = true; lastBarColor = color; lastBarLight = light;
        getWindow().setBackgroundDrawable(new ColorDrawable(color));
        getWindow().setStatusBarColor(color);
        getWindow().setNavigationBarColor(color);
        web.setBackgroundColor(color);
        getWindow().getDecorView().setSystemUiVisibility(light ? 0x2000 | 0x10 : 0);
    }

    private final class Client extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (HOST.equals(u.getHost()) && u.getPath() != null && !u.getPath().contains("..")) {
                byte[] pic = u.getPath().startsWith("/icon/") ? Apps.icon(MainActivity.this, u.getLastPathSegment()) : u.getPath().startsWith("/saved/") ? engine.savedIcon(u.getLastPathSegment()) : null;
                if (pic != null) {
                    WebResourceResponse i = new WebResourceResponse("image/png", null, new ByteArrayInputStream(pic));
                    i.setResponseHeaders(java.util.Collections.singletonMap("Cache-Control", "max-age=3600"));
                    return i;
                }
                try {
                    String p = u.getPath();
                    String t = p.endsWith(".png") ? "image/png" : p.endsWith(".html") ? "text/html" : p.endsWith(".js") ? "text/javascript" : p.endsWith(".css") ? "text/css" : p.endsWith(".woff2") ? "font/woff2" : p.endsWith(".svg") ? "image/svg+xml" : "application/octet-stream";
                    java.io.InputStream asset = getAssets().open("ui" + p);
                    if ("/index.html".equals(p) && launchLook != null) {
                        // Only a fixed, allowlisted theme ID is inserted; the same local page is served.
                        String html;
                        try { html = new String(Io.readAll(asset), "UTF-8"); } finally { asset.close(); }
                        html = html.replace("data-theme=\"command\"", "data-theme=\"" + launchLook.theme + "\"");
                        asset = new ByteArrayInputStream(html.getBytes("UTF-8"));
                    }
                    WebResourceResponse a = new WebResourceResponse(t, "utf-8", asset);
                    // After an app update the new files must be used at once.
                    a.setResponseHeaders(java.util.Collections.singletonMap("Cache-Control", "no-store"));
                    return a;
                } catch (IOException missing) { /* 404 below */ }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", null, new ByteArrayInputStream(new byte[0]));
        }

        @Override public boolean shouldOverrideUrlLoading(WebView v, String url) { return true; }

        /** Android took the page's process away, mostly for want of memory. Unanswered, it would close the app and end a running backup. */
        public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail d) { recreate(); return true; }
    }

    private final class Bridge {
        /** Runs one Engine call off the main thread and answers with V60.reply. */
        @JavascriptInterface public void call(final String id, final String method, final String args) {
            calls.execute(new Runnable() {
                @Override public void run() {
                    try { reply(id, engine.call(method, new JSONObject(args)), null); }
                    catch (Fail f) { reply(id, null, f); }
                    catch (Throwable t) { android.util.Log.e("V60Toolkit", method, t); reply(id, null, new Fail("E_OTHER", String.valueOf(t.getMessage()))); }
                }
            });
        }

        @JavascriptInterface public void pick(final String id) { choose(id, PICK); }

        /** Lets the user mark several files at once. */
        @JavascriptInterface public void pickMany(final String id) { choose(id, PICK_MANY); }

        private void choose(final String id, final int code) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    if (pickId != null) reply(pickId, null, null);
                    pickId = id;
                    try { startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, code == PICK_MANY), code); }
                    catch (Exception e) { pickId = null; reply(id, null, new Fail("E_NO_PICKER")); }
                }
            });
        }

        /** Lets the user choose a place for a new file: Google Drive, another cloud, or the phone. */
        @JavascriptInterface public void create(final String id, final String name) { ask(id, new Intent(Intent.ACTION_CREATE_DOCUMENT).putExtra(Intent.EXTRA_TITLE, name), CREATE); }
        @JavascriptInterface public void createPng(final String id, final String name) { ask(id, new Intent(Intent.ACTION_CREATE_DOCUMENT).putExtra(Intent.EXTRA_TITLE, name).setType("image/png"), CREATE); }

        /** Lets the user choose a file that may still be in the cloud. */
        @JavascriptInterface public void fetch(final String id) { ask(id, new Intent(Intent.ACTION_OPEN_DOCUMENT), FETCH); }

        private void ask(final String id, final Intent i, final int code) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    if (pickId != null) reply(pickId, null, null);
                    pickId = id;
                    try { startActivityForResult(i.addCategory(Intent.CATEGORY_OPENABLE).setType(i.getType() != null ? i.getType() : (code == CREATE ? "application/octet-stream" : "*/*")), code); }
                    catch (Exception e) { pickId = null; reply(id, null, new Fail("E_NO_PICKER")); }
                }
            });
        }

        /** The website in a browser tab that opens inside this app, in the colour of the chosen design. */
        @JavascriptInterface public void site(final String url, final String color) {
            if (!url.startsWith("https://")) return;
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    Bundle b = new Bundle();
                    b.putBinder("android.support.customtabs.extra.SESSION", null);
                    b.putInt("android.support.customtabs.extra.TOOLBAR_COLOR", Tint.parse(color, 0xff0f1d33));
                    b.putInt("android.support.customtabs.extra.TITLE_VISIBILITY", 1);
                    try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)).putExtras(b)); } catch (Exception e) { push("toast", "\"E_NO_BROWSER\""); }
                }
            });
        }

        @JavascriptInterface public void settings(final String which) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try { startActivity(new Intent(which.equals("airplane") ? "android.settings.AIRPLANE_MODE_SETTINGS" : which.equals("apn") ? "android.settings.APN_SETTINGS" : "android.settings.WIRELESS_SETTINGS")); }
                    catch (Exception e) { try { startActivity(new Intent("android.settings.SETTINGS")); } catch (Exception none) { push("toast", "\"E_NO_BROWSER\""); } }
                }
            });
        }

        /** open: the fingerprint opens the admin panel. Otherwise the opened panel is put behind the fingerprint. */
        @JavascriptInterface public void finger(final String id, final boolean open, final String title, final String no) {
            calls.execute(new Runnable() {
                @Override public void run() {
                    final byte[] secret;
                    try { secret = open ? null : engine.fingerSecret(); } catch (Fail f) { reply(id, null, f); return; } catch (Exception e) { reply(id, null, new Fail("E_FINGER")); return; }
                    runOnUiThread(new Runnable() {
                        @Override public void run() {
                            Finger.Done d = new Finger.Done() {
                                @Override public void done(byte[] s, Fail f) {
                                    if (f != null) { reply(id, null, f); return; }
                                    try { reply(id, engine.fingerOpened(s), null); } catch (Exception e) { reply(id, null, new Fail("E_FINGER")); }
                                }
                            };
                            if (open) Finger.open(MainActivity.this, title, no, d); else Finger.lock(MainActivity.this, secret, title, no, d);
                        }
                    });
                }
            });
        }

        /** Asks the launcher to put the widget on the home screen. */
        @JavascriptInterface public void statusWidget() { runOnUiThread(new Runnable() { @Override public void run() { if (!StatusWidget.requestPin(MainActivity.this)) push("toast", "\"E_NO_WIDGET\""); } }); }

        @JavascriptInterface public void widget() {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        android.appwidget.AppWidgetManager m = android.appwidget.AppWidgetManager.getInstance(MainActivity.this);
                        boolean ok = (Boolean) m.getClass().getMethod("requestPinAppWidget", android.content.ComponentName.class, Bundle.class, android.app.PendingIntent.class).invoke(m, new android.content.ComponentName(MainActivity.this, Widget.class), null, null);
                        if (!ok) push("toast", "\"E_NO_WIDGET\"");
                    } catch (Exception e) { push("toast", "\"E_NO_WIDGET\""); }
                }
            });
        }

        @JavascriptInterface public void launch(final String pkg) {
            runOnUiThread(new Runnable() { @Override public void run() { Intent i = getPackageManager().getLaunchIntentForPackage(pkg); if (i != null) try { startActivity(i); } catch (Exception e) { push("toast", "\"E_NO_BROWSER\""); } } });
        }

        @JavascriptInterface public void storage() {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    if (Build.VERSION.SDK_INT < 30) { requestPermissions(new String[] {android.Manifest.permission.WRITE_EXTERNAL_STORAGE}, STORAGE); return; }
                    try { startActivity(new Intent("android.settings.MANAGE_APP_ALL_FILES_ACCESS_PERMISSION", Uri.parse("package:" + getPackageName()))); }
                    catch (Exception e) { try { startActivity(new Intent("android.settings.MANAGE_ALL_FILES_ACCESS_PERMISSION")); } catch (Exception none) { push("toast", "\"E_STORAGE\""); } }
                }
            });
        }

        /** Asked only when a long job is about to start. */
        @JavascriptInterface public void notifications() {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    if (Build.VERSION.SDK_INT >= 33 && shouldAskAgain()) { asked = true; requestPermissions(new String[] {"android.permission.POST_NOTIFICATIONS"}, NOTIFY); return; }
                    try { startActivity(new Intent("android.settings.APP_NOTIFICATION_SETTINGS").putExtra("android.provider.extra.APP_PACKAGE", getPackageName())); } catch (Exception e) { push("env", "null"); }
                }
            });
        }

        /** A short tap under the finger. */
        @JavascriptInterface public void tick() {
            runOnUiThread(new Runnable() { @Override public void run() { web.performHapticFeedback(android.view.HapticFeedbackConstants.VIRTUAL_KEY); } });
        }

        @JavascriptInterface public void open(final String url) {
            if (!url.startsWith("https://")) return;
            runOnUiThread(new Runnable() { @Override public void run() { try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception e) { push("toast", "\"E_NO_BROWSER\""); } } });
        }

        @JavascriptInterface public void shizuku() {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    Intent i = getPackageManager().getLaunchIntentForPackage("moe.shizuku.privileged.api");
                    try { startActivity(i != null ? i : new Intent(Intent.ACTION_VIEW, Uri.parse("https://shizuku.rikka.app/download/"))); } catch (Exception e) { push("toast", "\"E_NO_BROWSER\""); }
                }
            });
        }

        @JavascriptInterface public void copy(final String text) {
            runOnUiThread(new Runnable() { @Override public void run() { ((ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("V60 Toolkit", text)); } });
        }

        @JavascriptInterface public void bars(final String color, final boolean light) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    applyBars(Tint.parse(color, 0xff09131e), light);
                }
            });
        }
    }

    @Override public void onRequestPermissionsResult(int code, String[] p, int[] g) { push("env", "null"); }

    private void many(final String id, Intent data) {
        final java.util.List<Uri> l = new java.util.ArrayList<Uri>();
        android.content.ClipData c = data.getClipData();
        if (c != null) for (int i = 0; i < c.getItemCount() && i < 40; i++) l.add(c.getItemAt(i).getUri());
        else if (data.getData() != null) l.add(data.getData());
        calls.execute(new Runnable() {
            @Override public void run() {
                try {
                    org.json.JSONArray r = new org.json.JSONArray();
                    for (Uri u : l) r.put(engine.picked(u, nameOf(u)));
                    reply(id, r, null);
                } catch (Fail f) { reply(id, null, f); } catch (Exception e) { reply(id, null, new Fail("E_NOT_LOCAL")); }
            }
        });
    }

    @Override protected void onActivityResult(final int code, int result, Intent data) {
        if (code != PICK && code != PICK_MANY && code != CREATE && code != FETCH || pickId == null) return;
        final String id = pickId;
        pickId = null;
        final Uri u = result == RESULT_OK && data != null ? data.getData() : null;
        if (code == PICK_MANY && result == RESULT_OK && data != null) { many(id, data); return; }
        if (u == null) { reply(id, null, null); return; }
        calls.execute(new Runnable() {
            @Override public void run() {
                try { reply(id, code == PICK ? engine.picked(u, nameOf(u)) : engine.place(u, nameOf(u), sizeOf(u), code == CREATE), null); }
                catch (Fail f) { reply(id, null, f); }
                catch (Exception e) { reply(id, null, new Fail("E_NOT_LOCAL")); }
            }
        });
    }

    private long sizeOf(Uri u) {
        Cursor q = null;
        try { q = getContentResolver().query(u, new String[] {OpenableColumns.SIZE}, null, null, null); return q != null && q.moveToFirst() && !q.isNull(0) ? q.getLong(0) : 0; }
        catch (Exception e) { return 0; } finally { if (q != null) q.close(); }
    }

    private String nameOf(Uri u) {
        Cursor q = null;
        try {
            q = getContentResolver().query(u, new String[] {OpenableColumns.DISPLAY_NAME}, null, null, null);
            if (q != null && q.moveToFirst() && q.getString(0) != null) return q.getString(0);
        } catch (Exception ignored) { } finally { if (q != null) q.close(); }
        String l = u.getLastPathSegment();
        return l == null ? "file" : l;
    }
}
