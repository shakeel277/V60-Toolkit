package dev.lgv60.toolkit.core;

import org.json.JSONObject;

/** Resolves an initial, static theme before the WebView can paint.
 * The JS layer remains authoritative once it has restored settings. */
public final class StartupLook {
    public final String theme;
    public final int color;
    public final boolean light;
    private StartupLook(String theme, int color, boolean light) {
        this.theme = theme; this.color = color; this.light = light;
    }
    public static boolean isLight(String t) {
        return "pearl".equals(t) || "prism".equals(t) || "mint".equals(t) || "sky".equals(t) || "commandlight".equals(t);
    }
    public static String background(String t) {
        if ("classy".equals(t)) return "#0b1730";
        if ("frost".equals(t)) return "#050b18";
        if ("liquid".equals(t)) return "#110a2b";
        if ("aurora".equals(t)) return "#061c26";
        if ("ember".equals(t)) return "#1f0b10";
        if ("rose".equals(t)) return "#260c20";
        if ("circuit".equals(t)) return "#0a2219";
        if ("carbon".equals(t) || "obsidian".equals(t)) return "#000000";
        if ("pearl".equals(t)) return "#e3eaf6";
        if ("prism".equals(t)) return "#ebe8f8";
        if ("mint".equals(t)) return "#dcf1e8";
        if ("sky".equals(t)) return "#d6e9fb";
        if ("matrix".equals(t)) return "#090909";
        if ("commandlight".equals(t)) return "#edf3f8";
        if ("command".equals(t)) return "#09131e";
        return null;
    }
    public static StartupLook prepaint(String json, boolean migrated, boolean night) {
        try {
            JSONObject o = new JSONObject(json == null ? "{}" : json);
            if (o.optInt("layoutGeneration", 0) < 1) {
                String mode = o.optString("mode", isLight(o.optString("design")) ? "light" : "dark");
                String t = "light".equals(mode) || "auto".equals(mode) && !night ? "commandlight" : "command";
                return new StartupLook(t, Tint.parse(background(t), 0xff09131e), isLight(t));
            }
        } catch (Exception invalid) { return new StartupLook("command", 0xff09131e, false); }
        return resolve(json, migrated, night);
    }
    public static StartupLook resolve(String json, boolean migrated, boolean night) {
        String dark = "command", light = "commandlight", mode = "dark";
        try {
            JSONObject o = new JSONObject(json == null ? "{}" : json);
            String d = o.optString("design", dark), l = o.optString("light", light), m = o.optString("mode", mode);
            if (background(d) != null) dark = d;
            if (isLight(l)) light = l;
            if ("light".equals(m) || "auto".equals(m) || "dark".equals(m)) mode = m;
            if (isLight(dark)) { light = dark; dark = "command"; if (!o.has("mode")) mode = "light"; }
            if (!migrated && "classy".equals(dark) && "pearl".equals(light) && "duo".equals(o.optString("dash", "duo"))) { dark = "command"; light = "commandlight"; }
            else if (!migrated && "command".equals(dark) && "pearl".equals(light)) light = "commandlight";
        } catch (Exception invalid) { /* Native prepaint always has a safe default. */ }
        String t = ("light".equals(mode) || "auto".equals(mode) && !night) ? light : dark;
        return new StartupLook(t, Tint.parse(background(t), 0xff09131e), isLight(t));
    }
}
