package dev.lgv60.toolkit.core;

import java.io.*;
import org.json.*;

/** The IMEI answer in every form Android gives it. */
public class RadioTests {
    static String parcel(String s) {
        StringBuilder b = new StringBuilder("Result: Parcel(\n  0x00000000: 00000000 ").append(String.format("%08x", s.length()));
        for (int i = 0; i <= s.length(); i += 2) { if (i % 8 == 4) b.append(" '....'\n  0x").append(String.format("%08x", 8 + i * 2)).append(':'); int lo = i < s.length() ? s.charAt(i) : 0, hi = i + 1 < s.length() ? s.charAt(i + 1) : 0; b.append(' ').append(String.format("%08x", hi << 16 | lo)); }
        return b.append(" '3.5.')\n").toString();
    }

    static void run(final LocalShell sh) throws Exception {
        StartupLookTests.run();
        System.out.println("Colours of the designs");
        String css = new String(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get("assets/ui/style.css")), "UTF-8");
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("\\[data-theme=(\\w+)\\]\\s*\\{[^}]*?--bg\\s*:\\s*([^;}]+)").matcher(css);
        java.util.Set<String> seen = new java.util.HashSet<String>();
        while (m.find()) {
            seen.add(m.group(1));
            if (Tint.parse(m.group(2).trim(), 7) == 7) throw new AssertionError("Invalid colour of " + m.group(1));
        }
        java.util.Set<String> expected = new java.util.HashSet<String>(java.util.Arrays.asList("classy", "frost", "liquid", "aurora", "ember", "rose", "circuit", "carbon", "pearl", "prism", "mint", "sky", "obsidian", "matrix", "command", "commandlight"));
        expected.removeAll(seen);
        Tests.ok(expected.isEmpty(), "all shipped designs have readable backgrounds; missing: " + expected);
        Tests.ok(Tint.parse("#000", 7) == 0xff000000 && Tint.parse("#0f1d33", 7) == 0xff0f1d33 && Tint.parse("", 7) == 7 && Tint.parse("black", 7) == 7, "short and long hex are readable, and nonsense does no harm");

        System.out.println("IMEI help");
        Tests.ok(Radio.imei(parcel("356938035643809")) == Boolean.TRUE, "a number is seen, and only that there is one");
        Tests.ok(Radio.imei("Result: Parcel(00000000 ffffffff   '........')") == Boolean.FALSE && Radio.imei("Result: Parcel(00000000 00000000 00000000   '............')") == Boolean.FALSE && Radio.imei(parcel("000000000000000")) == Boolean.FALSE && Radio.imei(parcel("0")) == Boolean.FALSE, "missing, empty and zeros all count as no IMEI");
        Tests.ok(Radio.imei("Result: Parcel(\n  0x00000000: ffffffff 0000002e 00650067 00440074 '........g.e.t.D.')") == null && Radio.imei("service: Service iphonesubinfo does not exist") == null && Radio.imei("Result: Parcel(ffffffb6    '....')") == null, "a refusal is not taken for an empty IMEI");
    }
}
