package dev.lgv60.toolkit.core;

import java.io.*;
import java.util.*;
import org.json.*;

/** A picked img, bin or ROM in the place of a partition, and scripts. */
class LoadTests extends Tests {
    static byte[] elf(int n, long s) { byte[] b = rnd(n, s); b[0] = 0x7f; b[1] = 'E'; b[2] = 'L'; b[3] = 'F'; return b; }
    static byte[] fat(int n, long s) { byte[] b = rnd(n, s); b[0] = (byte) 0xeb; b[510] = 0x55; b[511] = (byte) 0xaa; return b; }
    static Src src(String n, byte[] b) throws IOException { File f = new File(root, n); bin(f, b); return Src.of(f); }

    /** One slot into the other, and partitions that Android keeps open for writing. */
    static void still(final LocalShell sh, final File work) throws Exception {
        System.out.println("One slot into the other, and partitions in use");
        part("sde", 23, "recovery_a", boot(2 << 20, 41)); part("sde", 24, "recovery_b", boot(2 << 20, 42)); part("sde", 25, "drm", rnd(262144, 43)); final Phone ph = Phone.read(sh);
        final Part ra = ph.find("recovery_a", false), rb = ph.find("recovery_b", false), ba = ph.find("boot_a", false), sid = ph.find("sid_a", false), drm = ph.find("drm", false); byte[] A = get(devf(ra.dev));
        ok(Loader.twins(ra, rb) && Loader.twins(rb, ra) && !Loader.twins(ra, ra) && !Loader.twins(ra, ba) && !Loader.twins(drm, drm) && !Loader.twins(ph.find("fsg", true), ph.find("fsc", true)), "only recovery_a and recovery_b are twins, not recovery and boot");
        final File t = new File(work, "recovery_a.img"); J j = new J(); Src f = Loader.pull(sh, ra, t, j); File d = new File(root, "sd/copy"); Loader.replace(sh, ph, Loader.one(Loader.check(sh, rb, f)), d, new File(root, "work2"), 1L, j); f.close();
        ok(Arrays.equals(get(devf(rb.dev)), A) && Arrays.equals(get(devf(ra.dev)), A) && new File(d, "recovery_b.img").isFile() && j.saw("phase=pull"), "recovery_a copied to recovery_b, the old recovery_b saved first"); t.delete();
        final J stop = new J(); stop.cancel(); fails("E_CANCELLED", "reading can be stopped", new Run() { public void go() throws Exception { Loader.pull(sh, ra, t, stop); } }); ok(!t.exists(), "and leaves no half file");

        File bin = new File(LocalShell.path.split(":")[0]), info = new File(root, "mountinfo"), log = new File(root, "mounts.log"), num = new File(Phone.sys, "class/block/" + drm.dev + "/dev"); String keep = Flash.mounts; Flash.mounts = info.getPath();
        text(num, "259:17\n"); String head = "21 1 0:20 / /proc rw,nosuid - proc proc rw\n36 25 259:170 / /other rw,noatime - ext4 /dev/block/x rw,seclabel\n40 25 259:17 / /mnt/vendor/persist-lg ", rw = head + "rw,nosuid shared:9 - ext4 /dev/block/sda9 rw,seclabel,data=ordered\n", ro = head + "ro,nosuid shared:9 - ext4 /dev/block/sda9 ro,seclabel\n";
        text(info, ro); ok(Flash.still(sh, drm).isEmpty() && Flash.still(sh, sid).isEmpty(), "read-only or not mounted: nothing to do");
        tool(bin, "mount", "echo \"mount $*\" >> " + log + "; case \"$*\" in *ro\\ *) printf '%s' '" + ro + "' > " + info + ";; *) printf '%s' '" + rw + "' > " + info + ";; esac"); tool(bin, "fsfreeze", "echo \"freeze $*\" >> " + log);
        text(info, rw); byte[] n = rnd((int) drm.size, 51), o = get(devf(drm.dev)); Loader.replace(sh, ph, Loader.one(Loader.check(sh, drm, src("DRMV2.img", n))), new File(root, "sd/drm"), work, 1L, new J());
        ok(Arrays.equals(get(devf(drm.dev)), n) && Arrays.equals(get(new File(root, "sd/drm/drm.img")), o) && str(log).equals("mount -o remount,ro /mnt/vendor/persist-lg\n"), "drm is made read-only before it is written, and stays so " + (log.isFile() ? str(log) : ""));
        log.delete(); text(info, rw); sh.corrupt = devf(drm.dev).getPath(); sh.corruptTimes = 1; final Loader.Item it = Loader.check(sh, drm, src("DRMV3.img", rnd((int) drm.size, 52))); fails("E_FLASH_UNDONE", "a bad write there is undone", new Run() { public void go() throws Exception { Loader.replace(sh, ph, Loader.one(it), new File(root, "sd/drm2"), work, 1L, new J()); } }); sh.corrupt = null; sh.corruptTimes = 0;
        ok(Arrays.equals(get(devf(drm.dev)), n) && str(log).endsWith("mount -o remount,rw /mnt/vendor/persist-lg\n"), "and Android gets it back as it was");
        log.delete(); text(info, rw); tool(bin, "mount", "echo busy >&2; exit 1"); ok(Flash.still(sh, drm).contains("fsfreeze -u /mnt/vendor/persist-lg") && str(log).equals("freeze -f /mnt/vendor/persist-lg\n"), "with a file open in it, it is frozen instead");
        tool(bin, "fsfreeze", "exit 1"); final byte[] was = get(devf(drm.dev)); fails("E_MOUNTED", "and when that is refused too, nothing is written", new Run() { public void go() throws Exception { Loader.replace(sh, ph, Loader.one(it), new File(root, "sd/drm3"), work, 1L, new J()); } }); ok(Arrays.equals(get(devf(drm.dev)), was), "drm is untouched");
        new File(bin, "mount").delete(); new File(bin, "fsfreeze").delete(); num.delete(); Flash.mounts = keep;
    }
    static void text(File f, String s) throws IOException { FileOutputStream o = new FileOutputStream(f); o.write(s.getBytes("UTF-8")); o.close(); }
    static String str(File f) throws IOException { return new String(get(f), "UTF-8"); }
    static void tool(File dir, String name, String body) throws IOException { File f = new File(dir, name); text(f, "#!/bin/sh\n" + body + "\n"); f.setExecutable(true); }

    static void run(final LocalShell sh) throws Exception {
        System.out.println("Loading an img or bin into a partition");
        final Phone ph = Phone.read(sh); final Part abl = ph.find("abl_a", false), modem = ph.find("modem_a", false), sid = ph.find("sid_a", false), boot = ph.find("boot_b", false), ftm = ph.find("ftm", false); final File work = new File(root, "work");
        final Map<Part, byte[]> old = new HashMap<Part, byte[]>(); for (Part p : ph.parts) if (devf(p.dev).isFile()) old.put(p, get(devf(p.dev)));
        byte[] a0 = elf((int) abl.size, 1), m0 = fat((int) modem.size, 2); bin(devf(abl.dev), a0); bin(devf(modem.dev), m0); bin(devf(boot.dev), boot((int) boot.size, 4));
        byte[] a1 = elf((int) abl.size, 11), m1 = fat((int) modem.size - 4096, 12), s1 = rnd((int) sid.size, 13);
        Loader.Item i1 = Loader.check(sh, abl, src("abl.img", a1)), i2 = Loader.check(sh, modem, src("NON-HLOS.bin", m1)), i3 = Loader.check(sh, sid, src("sid.bin", s1));
        ok(i1.sure && i1.is.equals("elf") && i2.is.equals("fat") && i2.json().getBoolean("shorter") && !i3.sure && !i1.json().getBoolean("rom"), "img and bin files are recognised by what is in them");
        File d = new File(root, "sd/load"); J j = new J(); Loader.replace(sh, ph, Arrays.asList(i1, i2, i3), d, work, 1L, j); byte[] mn = get(devf(modem.dev));
        ok(Arrays.equals(get(devf(abl.dev)), a1) && Arrays.equals(Arrays.copyOf(mn, m1.length), m1) && Arrays.equals(Arrays.copyOfRange(mn, m1.length, mn.length), Arrays.copyOfRange(m0, m1.length, m0.length)) && Arrays.equals(get(devf(sid.dev)), s1), "three partitions replaced, a shorter file leaves the rest as it was");
        ok(Arrays.equals(get(new File(d, "abl_a.img")), a0) && Arrays.equals(get(new File(d, "modem_a.img")), m0) && Backup.info(d).getString("kind").equals("before_flash") && Backup.verify(d, new J()).length() == 0, "the old contents were saved first");
        final Src wrong = src("wrong.img", rnd((int) abl.size, 5)), big = src("big.bin", elf((int) abl.size + 4096, 6)), bt = src("b.img", boot(1 << 20, 7)); String[][] no = {{"E_WRONG_IMAGE", "noise for the bootloader"}, {"E_TOO_BIG", "a file bigger than the partition"}, {"E_WRONG_IMAGE", "a boot image for the modem"}, {"E_WRONG_IMAGE", "the modem for boot"}}; final Part[] pp = {abl, abl, modem, boot}; final Src[] ss = {wrong, big, bt, src("m.bin", fat(1 << 20, 8))};
        for (int i = 0; i < no.length; i++) { final int k = i; fails(no[i][0], no[i][1] + " is refused", new Run() { public void go() throws Exception { Loader.check(sh, pp[k], ss[k]); } }); }
        for (String n : new String[] {"modemst1", "modemst2", "fsg", "fsc", "mdm1m9kefs1", "mdm1m9kefs2", "mdm1m9kefs3"}) { final Part p = ph.find(n, true); try { Loader.check(sh, p, src("x.img", get(devf(p.dev)))); throw new AssertionError(n); } catch (Fail f) { if (!f.code.equals("E_OWN_ONLY")) throw f; } } ok(true, "IMEI and network partitions take no file at all, only this phone's own backup");
        fails("E_NOT_ALLOWED", "userdata is never replaced", new Run() { public void go() throws Exception { Loader.check(sh, new Part("userdata", "sda9", "sda", 0, 4096), wrong); } });

        Map<String, byte[]> m = new LinkedHashMap<String, byte[]>(); byte[] a2 = elf((int) abl.size, 21), b2 = boot(1 << 20, 22); m.put("abl", a2); m.put("boot", b2); final Src rom = Src.of(RomTests.zip("fw.zip", "META-INF/com/android/metadata", RomTests.META, "payload.bin", RomTests.payload(m, 0, -1)));
        Loader.Item r1 = Loader.check(sh, abl, rom), r2 = Loader.check(sh, boot, rom); ok(r1.json().getBoolean("rom") && r1.json().getLong("size") == a2.length, "a whole ROM may be picked: the right image is taken out of it"); Loader.replace(sh, ph, Arrays.asList(r1, r2), new File(root, "sd/load2"), work, 1L, new J());
        ok(Arrays.equals(get(devf(abl.dev)), a2) && Arrays.equals(Arrays.copyOf(get(devf(boot.dev)), b2.length), b2) && work.list().length == 0, "and written, with nothing left behind"); fails("E_NOT_IN_ROM", "a ROM without that image", new Run() { public void go() throws Exception { Loader.check(sh, modem, rom); } });

        sh.corrupt = devf(abl.dev).getPath(); sh.corruptTimes = 1; final Loader.Item bad = Loader.check(sh, abl, src("abl3.img", elf((int) abl.size, 31))), after = Loader.check(sh, sid, src("sid3.bin", rnd((int) sid.size, 32)));
        fails("E_FLASH_UNDONE", "a bad write is undone and the rest is not started", new Run() { public void go() throws Exception { Loader.replace(sh, ph, Arrays.asList(bad, after), new File(root, "sd/load3"), work, 1L, new J()); } }); ok(Arrays.equals(get(devf(abl.dev)), a2) && Arrays.equals(get(devf(sid.dev)), s1), "the phone is as it was"); sh.corrupt = null; sh.corruptTimes = 0;
        final J stop = new J(); stop.cancel(); fails("E_CANCELLED", "stop before writing", new Run() { public void go() throws Exception { Loader.replace(sh, ph, Loader.one(after), new File(root, "sd/load4"), work, 1L, stop); } });
        still(sh, work);
        for (Map.Entry<Part, byte[]> e : old.entrySet()) bin(devf(e.getKey().dev), e.getValue());

        System.out.println("Scripts");
        J s = new J(); int code = sh.script("#!/system/bin/sh\r\nX='two words'\nfor i in 1 2 3; do echo \"$i $X\"; sleep 0.3; done\nexit 4\n", s); ok(code == 4 && s.saw("text=1 two words") && s.saw("3 two words") && !s.saw("@@RC") && s.ev.size() >= 2, "a script talks while it runs, and its exit code arrives " + s.ev.size());
        s = new J(); ok(sh.script("true", s) == 0 && s.ev.isEmpty() && sh.script("i=0; while [ $i -lt 20000 ]; do echo line $i; i=$((i+1)); done", s = new J()) == 0 && s.saw("line 19999"), "silent and very long ones");
        final J c = new J(); new Thread() { public void run() { try { Thread.sleep(500); } catch (InterruptedException e) { } c.cancel(); } }.start(); long t = System.currentTimeMillis(); fails("E_CANCELLED", "a running script can be stopped", new Run() { public void go() throws Exception { sh.script("sleep 71 & sleep 72; echo never", c); } }); String ps = Tests.sh("sh", "-c", "sleep 0.5; ps ax -o pid,args | grep '[s]leep 7[12]'"); long took = System.currentTimeMillis() - t; ok(took < 5000 && ps.trim().isEmpty(), "at once, with everything it had started " + took + ps);
    }
}
