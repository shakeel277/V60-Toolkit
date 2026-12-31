package dev.lgv60.toolkit.core;

import java.io.IOException;
import java.io.InputStream;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Looks at what the phone's radio says about itself. It only reads; the IMEI number itself is never passed on. */
public final class Radio {
    private Radio() {}

    /** TRUE when a real IMEI came back, FALSE when it is empty or zeros, null when the answer could not be read. */
    public static Boolean imei(String parcel) {
        int at = parcel.indexOf("Parcel(");
        if (at < 0) return null;
        // The answer is a list of 32-bit words: an error code, the length of the text, then two letters in each word.
        Matcher m = Pattern.compile("(?<![0-9a-fx])([0-9a-f]{8})(?![0-9a-f:])").matcher(parcel.substring(at).replaceAll("'[^\n]*", ""));
        java.util.List<Long> w = new java.util.ArrayList<Long>();
        while (m.find()) w.add(Long.parseLong(m.group(1), 16));
        if (w.size() < 2 || w.get(0) != 0) return null;
        if (w.get(1) == 0xffffffffL || w.get(1) == 0) return Boolean.FALSE;
        StringBuilder s = new StringBuilder();
        for (int i = 2; i < w.size() && s.length() < w.get(1); i++) {
            s.append((char) (w.get(i) & 0xffff));
            if (s.length() < w.get(1)) s.append((char) (w.get(i) >> 16));
        }
        if (s.toString().matches("0*")) return Boolean.FALSE;
        return s.toString().matches("[0-9]{14,17}") ? Boolean.TRUE : null;
    }

    /** True when a partition holds nothing but one repeated byte. */
    public static boolean blank(Shell sh, Part p) throws IOException {
        Shell.Proc x = sh.start("dd if=" + Phone.path(p) + " bs=1048576 count=8 2>/dev/null");
        try {
            InputStream in = x.out();
            byte[] b = new byte[Io.BUF];
            int first = -1, n;
            while ((n = in.read(b)) > 0) {
                if (first < 0) first = b[0];
                for (int i = 0; i < n; i++) if (b[i] != (byte) first) return false;
            }
            return true;
        } finally { x.kill(); }
    }

    public static JSONObject look(Shell sh, Phone ph) throws IOException, JSONException {
        String[] f = sh.run("getprop gsm.version.baseband; echo @; getprop gsm.sim.state; echo @; settings get global airplane_mode_on; echo @; service call iphonesubinfo 1 s16 com.android.shell").text.split("@", -1);
        JSONObject o = new JSONObject();
        String base = f.length > 0 ? f[0].trim() : "";
        o.put("modem", !base.isEmpty() && !base.toLowerCase().contains("unknown")).put("sim", f.length > 1 ? f[1].trim() : "").put("airplane", f.length > 2 && f[2].trim().equals("1"));
        Boolean i = f.length > 3 ? imei(f[3]) : null;
        o.put("imei", i == null ? JSONObject.NULL : i);
        JSONArray blank = new JSONArray();
        for (String n : new String[] {"modemst1", "modemst2", "fsg"}) { Part p = ph.find(n, true); if (p != null && blank(sh, p)) blank.put(n); }
        Part m = ph.find("modem" + ph.slot, false);
        if (m != null && blank(sh, m)) blank.put(m.name);
        return o.put("blank", blank).put("slot", ph.slot);
    }
}
