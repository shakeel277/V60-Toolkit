package dev.lgv60.toolkit.core;

import java.io.*;
import java.util.*;

/** What the terminal sends: typed partition names, any image, a boot without writing, erase, and adb install. */
class TermTests extends Tests {
    static void run(final AdbKey key) throws Exception {
        System.out.println("Typed fastboot and adb commands");
        final FakeBootloader fb = new FakeBootloader(false); final J j = new J(); final Fastboot f = new Fastboot(FakePhone.pipe(fb.ss.getLocalPort(), false), j);
        ok(f.place("boot", "").toString().equals("[boot_b]") && f.place("boot", "other").toString().equals("[boot_a]") && f.place("recovery", "all").toString().equals("[recovery_a, recovery_b]") && f.place("dtbo_a", "").toString().equals("[dtbo_a]") && f.place("boot", "a").toString().equals("[boot_a]"), "boot means the slot in use, --slot is understood");
        for (final String n : new String[] {"modemst1", "fsg", "fsc", "mdm1m9kefs2", "frp"}) try { f.place(n, ""); throw new AssertionError(n); } catch (Fail e) { if (!e.code.equals("E_OWN_ONLY")) throw e; } ok(true, "IMEI and account partitions take no typed command");
        fails("E_NOT_ALLOWED", "userdata neither", new Run() { public void go() throws Exception { f.place("userdata", ""); } }); fails("E_NOT_FOUND", "nor what is no name at all", new Run() { public void go() throws Exception { f.place("boot;reboot", ""); } });
        final byte[] m = LoadTests.fat(3 << 20, 5), b = boot(3 << 20, 6), v = new byte[4096]; System.arraycopy("AVB0".getBytes(), 0, v, 0, 4); final Src ms = LoadTests.src("NON-HLOS.bin", m), bs = LoadTests.src("twrp.img", b), vs = LoadTests.src("vbmeta.img", v), zs = Src.of(RomTests.zip("k.zip", "anykernel.sh", "x", "META-INF/com/google/android/update-binary", "x"));
        ok(!Fastboot.sure("modem_b", ms) && Fastboot.sure("recovery_b", bs), "firmware is taken, but said to be unknown"); fails("E_WRONG_IMAGE", "a recovery is not a modem", new Run() { public void go() throws Exception { Fastboot.sure("modem_b", bs); } }); fails("E_WRONG_IMAGE", "a modem is not a boot image", new Run() { public void go() throws Exception { Fastboot.sure("boot_b", ms); } }); fails("E_WRONG_IMAGE", "a ZIP is no image", new Run() { public void go() throws Exception { Fastboot.sure("modem_b", zs); } });
        f.flash("modem_b", ms, true, false); f.flash("recovery_b", bs, true, false); ok(Arrays.equals(fb.flashed.get("modem_b"), m) && Arrays.equals(fb.flashed.get("recovery_b"), b), "both flashed byte for byte"); fails("E_NOT_ALLOWED", "outside the terminal firmware stays closed", new Run() { public void go() throws Exception { f.flash("modem_b", ms); } });
        f.flash("vbmeta_b", vs, true, true); byte[] w = fb.flashed.get("vbmeta_b"); ok(w[123] == 3 && w.length == v.length && w[122] == 0, "--disable-verity --disable-verification set the two marks");
        int before = fb.flashed.size(); fb.data = null; f.boot(bs); ok(Arrays.equals(fb.data, b) && fb.log.get(fb.log.size() - 1).equals("boot") && fb.flashed.size() == before, "fastboot boot sends the image and writes nothing"); fails("E_WRONG_IMAGE", "only a boot image can be started", new Run() { public void go() throws Exception { f.boot(ms); } });
        f.erase("cache"); ok(fb.log.get(fb.log.size() - 1).equals("erase:cache"), "erase cache"); for (final String n : new String[] {"abl_a", "modem_b", "persist", "drm", "xbl_a"}) fails("E_ERASE", n + " is not erased", new Run() { public void go() throws Exception { f.erase(n); } }); f.close();

        File bin = new File(LocalShell.path.split(":")[0]), log = new File(root, "pm.log"), pm = new File(bin, "pm"); boolean had = pm.exists(); File keep = new File(bin, "pm.keep"); if (had) pm.renameTo(keep); new File("/data/local/tmp").mkdirs();
        LoadTests.tool(bin, "pm", "echo \"$*\" >> " + log + "; sha256sum < \"$3\" >> " + log + "; [ -f " + root + "/pm.bad ] && echo 'Failure [INSTALL_FAILED_UPDATE_INCOMPATIBLE]' || echo Success");
        FakePhone ph = new FakePhone("device", 0x01000001); ph.trusted = key.publicKey(); Adb d = new Adb(FakePhone.pipe(ph.port()), key, null); d.connect(5000); final AdbShell s = new AdbShell(d); final Src apk = LoadTests.src("app.apk", rnd(300000, 9)); final J ij = new J(); s.install(apk, ij);
        String said = LoadTests.str(log); ok(said.startsWith("install -r /data/local/tmp/v60-install.apk") && said.contains(Io.hex(Io.sha().digest(rnd(300000, 9)))) && ij.saw("bytes") && !new File("/data/local/tmp/v60-install.apk").exists(), "adb install: sent whole, installed, tidied up"); LoadTests.text(new File(root, "pm.bad"), "x");
        try { s.install(apk, new J()); throw new AssertionError(); } catch (Fail e) { ok(e.code.equals("E_ADB_INSTALL") && e.getMessage().contains("UPDATE_INCOMPATIBLE"), "a refusal is passed on in the phone's own words"); } d.close(); pm.delete(); if (had) keep.renameTo(pm);
    }
}
