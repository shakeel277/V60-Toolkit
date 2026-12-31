package dev.lgv60.toolkit.core;

import java.io.*;
import java.util.*;

/** Leaves a fake phone and a fake partition tree running for the PC tool test. Prints the ADB port. */
public class PcTool {
    public static void main(String[] a) throws Exception {
        Tests.root = new File(a[0]).getCanonicalFile(); LocalShell.path = a[1];
        for (int i = 0; i < 6; i++) Tests.disk("sd" + (char) ('a' + i), i);
        Tests.part("sda", 1, "last_parti", Tests.rnd(4096, 1));
        for (int i = 0; i < Phone.MAIN.length; i++) Tests.part("sde", i + 1, Phone.MAIN[i], Tests.rnd(262144, 100 + i));
        Tests.part("sde", 21, "boot_b", Tests.boot(1 << 20, 41));
        for (int i = 0; i < Phone.LUN5.length; i++) Tests.part("sdf", i + 1, Phone.LUN5[i], Tests.rnd(131072, 200 + i));
        FakePhone p = new FakePhone(a[2], 0x01000001);
        System.out.println(p.port());
        while (true) { Thread.sleep(200); if (p.sideloaded != null) { p.sideloaded.renameTo(new File(Tests.root, "sideloaded.zip")); p.sideloaded = null; } if (p.rebootedTo != null) { Tests.w("rebooted", p.rebootedTo); p.rebootedTo = null; } }
    }
}
