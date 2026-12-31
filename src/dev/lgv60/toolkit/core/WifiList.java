package dev.lgv60.toolkit.core;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import javax.xml.parsers.DocumentBuilderFactory;
import org.json.JSONException;
import org.json.JSONObject;
import org.w3c.dom.Element;
import org.w3c.dom.Node;
import org.w3c.dom.NodeList;

/** The Wi-Fi networks a phone remembers, from Android's own WifiConfigStore.xml, and the command that adds one. */
public final class WifiList {
    private WifiList() {}

    /** Each network as {ssid, hex, sec, pass, hidden}. sec is open, owe, wpa2, wpa3, wep, or other. */
    public static List<JSONObject> parse(InputStream in) throws IOException, JSONException {
        List<JSONObject> l = new ArrayList<JSONObject>();
        NodeList nets;
        try { nets = DocumentBuilderFactory.newInstance().newDocumentBuilder().parse(in).getElementsByTagName("WifiConfiguration"); }
        catch (Exception e) { throw new Fail("E_DATA_READ", "Wi-Fi"); }
        Set<String> seen = new HashSet<String>();
        for (int i = 0; i < nets.getLength(); i++) {
            String key = "", ssid = null, pass = null;
            boolean hidden = false;
            for (Node n = nets.item(i).getFirstChild(); n != null; n = n.getNextSibling()) {
                if (!(n instanceof Element)) continue;
                Element e = (Element) n;
                String name = e.getAttribute("name");
                if (name.equals("ConfigKey")) key = e.getTextContent();
                else if (name.equals("SSID") && e.getTagName().equals("string")) ssid = e.getTextContent();
                else if (name.equals("PreSharedKey") && e.getTagName().equals("string")) pass = e.getTextContent();
                else if (name.equals("HiddenSSID")) hidden = e.getAttribute("value").equals("true");
            }
            if (ssid == null || ssid.isEmpty()) continue;
            boolean quoted = ssid.length() > 1 && ssid.startsWith("\"") && ssid.endsWith("\"");
            String kind = key.startsWith(ssid) ? key.substring(ssid.length()) : key.substring(key.lastIndexOf('"') + 1);
            String sec = kind.contains("WAPI") || kind.contains("EAP") || kind.contains("SUITE_B") || kind.contains("8021X") || kind.contains("OSEN") ? "other"
                : kind.contains("PSK") ? "wpa2" : kind.contains("SAE") ? "wpa3" : kind.contains("OWE") ? "owe" : kind.contains("WEP") ? "wep" : kind.contains("NONE") ? "open" : "other";
            boolean plain = pass != null && pass.length() > 1 && pass.startsWith("\"") && pass.endsWith("\"");
            // A key without quotes is the finished 256-bit key, which no command accepts.
            if ((sec.equals("wpa2") || sec.equals("wpa3")) && !plain) sec = "other";
            JSONObject o = new JSONObject().put("ssid", quoted ? ssid.substring(1, ssid.length() - 1) : text(ssid)).put("sec", sec).put("hidden", hidden).put("pass", plain ? pass.substring(1, pass.length() - 1) : "");
            if (!quoted) o.put("hex", ssid);
            if (seen.add(same(o))) l.add(o);
        }
        return l;
    }

    /** A name kept as hexadecimal digits, shown as far as it is text. */
    private static String text(String hex) {
        if (!hex.matches("([0-9a-fA-F]{2})+")) return hex;
        try { return new String(Safe.unhex(hex), "UTF-8"); } catch (java.io.UnsupportedEncodingException e) { return hex; }
    }

    /** Two entries are the same network when name and kind of security match. WPA2 and WPA3 with one name count as one. */
    /** Whether "cmd wifi list-networks" has this name: a number, the name filled up with blanks, the kind of lock. */
    public static boolean listed(String text, String ssid) {
        for (String l : text.split("\n")) if (!ssid.isEmpty() && l.matches("[0-9]+ +\"?" + java.util.regex.Pattern.quote(ssid) + "\"? +[^ ]+ *")) return true;
        return false;
    }

    public static String same(JSONObject o) {
        String s = o.optString("sec");
        return (o.has("hex") ? "x" + o.optString("hex").toLowerCase(java.util.Locale.US) : "t" + o.optString("ssid")) + "|" + (s.equals("wpa3") ? "wpa2" : s.equals("owe") ? "open" : s);
    }

    /** The command that makes Android remember this network, or null when Android has none for it. */
    public static String add(JSONObject o, int sdk) {
        String s = o.optString("sec"), p = o.optString("pass");
        if (!s.equals("open") && !s.equals("owe") && !s.equals("wpa2") && !s.equals("wpa3")) return null;
        if (s.startsWith("wpa") && p.isEmpty()) return null;
        if (o.has("hex") && sdk < 33) return null;
        return "cmd wifi add-network " + Shell.q(o.has("hex") ? o.optString("hex") : o.optString("ssid")) + " " + s + (s.startsWith("wpa") ? " " + Shell.q(p) : "") + (o.has("hex") ? " -x" : "") + (o.optBoolean("hidden") && sdk >= 33 ? " -h" : "") + " 2>&1";
    }
}
