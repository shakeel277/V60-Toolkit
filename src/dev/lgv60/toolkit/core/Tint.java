package dev.lgv60.toolkit.core;

/** Colours from the interface. Android's own reader throws on the short form #000, and a colour must never close the app. */
public final class Tint {
    private Tint() {}

    public static int parse(String s, int other) {
        String c = s == null ? "" : s.trim().toLowerCase(java.util.Locale.US);
        if (c.matches("#[0-9a-f]{3}")) c = "#" + c.charAt(1) + c.charAt(1) + c.charAt(2) + c.charAt(2) + c.charAt(3) + c.charAt(3);
        return c.matches("#[0-9a-f]{6}") ? (int) (0xff000000L | Long.parseLong(c.substring(1), 16)) : other;
    }
}
