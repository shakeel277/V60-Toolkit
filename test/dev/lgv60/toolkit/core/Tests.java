package dev.lgv60.toolkit.core;

import java.io.*;
import java.util.*;
import java.util.zip.*;
import org.json.*;

public class Tests {
    static int passed;
    static void ok(boolean c, String what) { if (!c) throw new AssertionError("FAILED: " + what); passed++; System.out.println("  ok  " + what); }
    static class J extends Job { final List<String> ev = new ArrayList<String>(); boolean cancelAt; public void emit(String c, Object... d) { StringBuilder s = new StringBuilder(c); for (int i = 0; i + 1 < d.length; i += 2) s.append(' ').append(d[i]).append('=').append(d[i + 1]); ev.add(s.toString()); if (cancelAt && c.equals("bytes")) cancel(); } boolean saw(String s) { for (String e : ev) if (e.contains(s)) return true; return false; } }
    static File root;
    static void w(String p, String t) throws IOException { File f = new File(root, p); f.getParentFile().mkdirs(); FileOutputStream o = new FileOutputStream(f); o.write(t.getBytes()); o.close(); }
    static byte[] rnd(int n, long seed) { byte[] b = new byte[n]; new Random(seed).nextBytes(b); return b; }
    static void bin(File f, byte[] b) throws IOException { f.getParentFile().mkdirs(); FileOutputStream o = new FileOutputStream(f); o.write(b); o.close(); }
    static byte[] get(File f) throws IOException { return Io.readAll(new FileInputStream(f)); }
    static File devf(String d) { return new File(root, "dev/" + d); }
    static void part(String disk, int n, String name, byte[] data) throws IOException {
        String d = disk + n, base = "sys/devices/ufs/" + disk + "/" + d;
        w(base + "/uevent", "MAJOR=8\nMINOR=" + n + "\nDEVNAME=" + d + "\nDEVTYPE=partition\nPARTN=" + n + "\nPARTNAME=" + name + "\n"); w(base + "/partition", n + "\n"); w(base + "/size", data.length / 512 + "\n"); bin(devf(d), data);
        java.nio.file.Path l = new File(root, "sys/class/block/" + d).toPath(); l.toFile().getParentFile().mkdirs(); java.nio.file.Files.createSymbolicLink(l, new File(root, base).toPath());
    }
    static void disk(String disk, int lun) throws IOException {
        w("sys/devices/ufs/" + disk + "/size", "9999\n"); w("sys/devices/ufs/" + disk + "/uevent", "DEVTYPE=disk\n"); File dev = new File(root, "sys/devices/scsi/0:0:0:" + lun); dev.mkdirs();
        java.nio.file.Files.createSymbolicLink(new File(root, "sys/devices/ufs/" + disk + "/device").toPath(), dev.toPath());
        for (String c : new String[] {"sys/block/", "sys/class/block/"}) { File l = new File(root, c + disk); l.getParentFile().mkdirs(); java.nio.file.Files.createSymbolicLink(l.toPath(), new File(root, "sys/devices/ufs/" + disk).toPath()); }
    }
    static byte[] boot(int n, long seed) { byte[] b = rnd(n, seed); System.arraycopy("ANDROID!".getBytes(), 0, b, 0, 8); return b; }
    interface Run { void go() throws Exception; }
    static void fails(String code, String what, Run r) throws Exception { try { r.go(); } catch (Fail f) { ok(f.code.equals(code), what + " (" + f.code + ")"); return; } throw new AssertionError("FAILED: no error, " + what); }
    static String sh(String... c) throws Exception { Process p = new ProcessBuilder(c).redirectErrorStream(true).start(); String s = new String(Io.readAll(p.getInputStream())); p.waitFor(); return s; }

    public static void main(String[] a) throws Exception {
        root = new File(a[0]).getCanonicalFile(); LocalShell.path = a[1];
        for (int i = 0; i < 6; i++) disk("sd" + (char) ('a' + i), i);
        part("sda", 1, "last_parti", rnd(4096, 1)); part("sda", 2, "ALIGN_TO_128K_2", rnd(4096, 2)); part("sda", 3, "userdata", rnd(8192, 3));
        String[] m = Phone.MAIN; for (int i = 0; i < m.length; i++) part("sde", i + 1, m[i], rnd(m[i].startsWith("modem") ? 5 << 20 : 262144, 100 + i));
        part("sde", 20, "boot_a", boot(3 << 20, 40)); part("sde", 21, "boot_b", boot(3 << 20, 41)); part("sde", 22, "dtbo_b", rnd(65536, 42));
        String[] l = Phone.LUN5; for (int i = 0; i < l.length; i++) part("sdf", i + 1, l[i], l[i].equals("fsc") ? new byte[131072] : rnd(131072, 200 + i));
        w("sys/devices/soc0/serial_number", "1234567890\n");
        Phone.sys = root + "/sys"; Phone.dev = root + "/dev"; final File tmp = new File(root, "tmp"); tmp.mkdirs();
        final LocalShell sh = new LocalShell(tmp);

        System.out.println("Reading the partition table");
        final Phone ph = Phone.read(sh);
        ok(ph.parts.size() == 24, "24 partitions found, whole disks left out: " + ph.parts.size());
        ok(ph.slot.equals("_b") && ph.device.equals("timelm") && ph.lun5 == 5, "slot, codename and LUN 5");
        final List<Part> want = new ArrayList<Part>(); for (String n : m) want.add(ph.find(n, false)); for (String n : l) want.add(ph.find(n, true));
        ok(!want.contains(null), "all 18 partitions of the list found");
        ok(ph.find("last_parti", true).dev.equals("sdf9") && ph.find("ALIGN_TO_128K_2", true).dev.equals("sdf1"), "duplicate names resolved to LUN 5, not LUN 0");
        ok(ph.chipId.length() == 32 && !ph.chipId.contains("1234567890"), "chip id is a hash");

        System.out.println("Backup");
        final File b1 = new File(root, "sd/one"); J j = new J(); JSONObject info = Backup.save(sh, ph, want, b1, 1L, "backup", j);
        ok(info.getJSONArray("parts").length() == 18 && info.getJSONArray("failed").length() == 0, "18 saved, none failed");
        boolean same = true; for (Part p : want) same &= Arrays.equals(get(devf(p.dev)), get(new File(b1, p.name + ".img"))); ok(same, "every file is byte for byte the partition");
        ok(j.saw("part_ok name=fsc dev=sdf5 blank=true") && j.saw("part_ok name=fsg dev=sdf4 blank=false"), "an empty partition is reported as empty");
        ok(sh("sh", "-c", "cd " + b1 + " && sha256sum -c SHA256SUMS.txt | grep -c OK").trim().equals("18"), "SHA256SUMS.txt works with the ordinary sha256sum tool");
        ok(Backup.verify(b1, new J()).length() == 0, "verify passes"); byte[] keep = get(new File(b1, "ftm.img")); byte[] hurt = keep.clone(); hurt[9] ^= 1; bin(new File(b1, "ftm.img"), hurt);
        ok(Backup.verify(b1, new J()).toString().equals("[\"ftm\"]"), "verify names the damaged file"); bin(new File(b1, "ftm.img"), keep);
        File z = Backup.zip(b1, new J()); ok(sh("unzip", "-tq", z.getPath()).contains("No errors"), "ZIP is good");
        fails("E_CANCELLED", "cancel stops a backup", new Run() { public void go() throws Exception { J c = new J(); c.cancelAt = true; Backup.save(sh, ph, want, new File(root, "sd/x"), 1L, "backup", c); } });
        final Part gone = new Part("ghost", "sdz9", "sdz", 1, 4096); JSONObject part = Backup.save(sh, ph, Arrays.asList(gone, want.get(0)), new File(root, "sd/part"), 1L, "backup", new J());
        ok(part.getJSONArray("failed").toString().equals("[\"ghost\"]") && part.getJSONArray("parts").length() == 1, "one unreadable partition does not lose the others");

        System.out.println("Boot image");
        final Part bb = ph.find("boot_b", false); final byte[] old = get(devf(bb.dev)), neu = boot(2 << 20, 77); final File img = new File(root, "new.img"); bin(img, neu); final Src src = Src.of(img);
        Flash.image(sh, ph, src, Flash.one(bb), new File(root, "sd/bf1"), 1L, new J()); byte[] now = get(devf(bb.dev));
        ok(Arrays.equals(Arrays.copyOf(now, neu.length), neu) && now.length == old.length && Arrays.equals(Arrays.copyOfRange(now, neu.length, now.length), Arrays.copyOfRange(old, neu.length, old.length)), "image written, partition size and tail untouched");
        ok(Arrays.equals(get(new File(root, "sd/bf1/boot_b.img")), old), "old boot saved first");
        bin(devf(bb.dev), old); sh.corrupt = devf(bb.dev).getPath(); sh.corruptTimes = 1;
        fails("E_FLASH_UNDONE", "a bad write is noticed and undone", new Run() { public void go() throws Exception { Flash.image(sh, ph, src, Flash.one(bb), new File(root, "sd/bf2"), 1L, new J()); } });
        ok(Arrays.equals(get(devf(bb.dev)), old), "boot is back to the old contents"); sh.corruptTimes = 9;
        fails("E_FLASH_STUCK", "says so when even the undo fails", new Run() { public void go() throws Exception { Flash.image(sh, ph, src, Flash.one(bb), new File(root, "sd/bf3"), 1L, new J()); } });
        sh.corruptTimes = 1; fails("E_FLASH_NO_BACKUP", "flash only: bad write reported", new Run() { public void go() throws Exception { Flash.image(sh, ph, src, Flash.one(bb), null, 1L, new J()); } });
        sh.corrupt = null; bin(devf(bb.dev), old);
        fails("E_WRONG_IMAGE", "boot image refused on dtbo", new Run() { public void go() throws Exception { Flash.image(sh, ph, src, Flash.one(ph.find("dtbo_b", false)), null, 1L, new J()); } });
        fails("E_NOT_ALLOWED", "abl cannot be flashed from a picked file", new Run() { public void go() throws Exception { Flash.image(sh, ph, src, Flash.one(ph.find("abl_a", false)), null, 1L, new J()); } });
        File big = new File(root, "big.img"); bin(big, boot(4 << 20, 5)); final Src bs = Src.of(big); fails("E_TOO_BIG", "too big an image refused", new Run() { public void go() throws Exception { Flash.image(sh, ph, bs, Flash.one(bb), null, 1L, new J()); } });
        File junk = new File(root, "junk.img"); bin(junk, rnd(9000, 3)); final Src js = Src.of(junk); fails("E_WRONG_IMAGE", "a random file refused", new Run() { public void go() throws Exception { Flash.image(sh, ph, js, Flash.one(bb), null, 1L, new J()); } });
        ok(Arrays.equals(get(devf(bb.dev)), old) && tmp.list().length == 0, "nothing changed and no temporary files left");

        System.out.println("Restore");
        final File ftm = devf(ph.find("ftm", false).dev), ms = devf(ph.find("modemst1", true).dev); byte[] fo = get(ftm), mo = get(ms); bin(ftm, new byte[fo.length]); bin(ms, new byte[mo.length]);
        Flash.restore(sh, ph, b1, Arrays.asList("ftm", "modemst1"), new File(root, "sd/safe"), 1L, new J()); ok(Arrays.equals(get(ftm), fo) && Arrays.equals(get(ms), mo), "ftm and modemst1 restored");
        w("sys/devices/soc0/serial_number", "999999\n"); final Phone other = Phone.read(sh);
        fails("E_OTHER_PHONE", "backup of one phone refused on another", new Run() { public void go() throws Exception { Flash.restore(sh, other, b1, Arrays.asList("modemst1"), new File(root, "sd/safe2"), 1L, new J()); } }); w("sys/devices/soc0/serial_number", "1234567890\n");
        bin(new File(b1, "ftm.img"), hurt); fails("E_VERIFY", "damaged backup refused", new Run() { public void go() throws Exception { Flash.restore(sh, ph, b1, Arrays.asList("ftm"), new File(root, "sd/safe3"), 1L, new J()); } }); bin(new File(b1, "ftm.img"), keep);

        System.out.println("Kernel ZIP and ROM ZIP");
        String ub = "#!/sbin/sh\nOUTFD=$2\nui_print() { echo \"ui_print $1\n  ui_print\" >> /proc/self/fd/$OUTFD; }\ncd $AKHOME && unzip -oq \"$3\" && ui_print \"Test kernel\" && dd if=Image of=" + devf(bb.dev) + " conv=notrunc 2>/dev/null && ui_print Done\n[ -f good ]\n";
        for (int k = 0; k < 2; k++) {
            final File kz = new File(root, "k" + k + ".zip"); ZipOutputStream zo = new ZipOutputStream(new FileOutputStream(kz)); String[][] es = {{"anykernel.sh", "kernel.string=Dark kernel\ndevice.name1=timelm\ndevice.name2=\n"}, {"META-INF/com/google/android/update-binary", ub}, {"Image", "ANDROID!kernel"}, {k == 0 ? "good" : "bad", "x"}};
            for (String[] e : es) { zo.putNextEntry(new ZipEntry(e[0])); zo.write(e[1].getBytes()); zo.closeEntry(); } zo.close(); final Src ks = Src.of(kz); FileKind fk = FileKind.of(ks); final J kj = new J();
            if (k == 0) { ok(fk.kind.equals("kernel_zip") && fk.title.equals("Dark kernel") && fk.fits("timelm") && !fk.fits("beryllium"), "AnyKernel ZIP recognised"); Flash.kernelZip(sh, ph, ks, new File(root, "sd/k0"), 1L, kj); ok(kj.saw("text=Test kernel") && kj.saw("text=Done") && new String(get(devf(bb.dev)), 0, 14).equals("ANDROID!kernel"), "kernel ZIP ran and its messages came through"); ok(new File(root, "sd/k0/boot_b.img").exists() && new File(root, "sd/k0/dtbo_b.img").exists() && tmp.list().length == 0, "boot and dtbo saved first, temporary files gone"); }
            else fails("E_KERNEL_FAILED_BACKUP", "a kernel ZIP that fails is reported", new Run() { public void go() throws Exception { Flash.kernelZip(sh, ph, ks, new File(root, "sd/k1"), 1L, kj); } });
        }
        fails("E_NOT_KERNEL", "boot image refused as a kernel ZIP", new Run() { public void go() throws Exception { Flash.kernelZip(sh, ph, src, null, 1L, new J()); } });
        sh("sh", "-c", "cd " + root + " && mkdir -p r/META-INF/com/android && printf 'pre-device=timelm\\npost-build=lge/timelm/timelm:16\\n' > r/META-INF/com/android/metadata && head -c 30000000 /dev/urandom > r/payload.bin && cd r && python3 -c \"import zipfile;z=zipfile.ZipFile('../rom.zip','w',allowZip64=True);i=zipfile.ZipInfo('payload.bin');f=z.open(i,'w',force_zip64=True);f.write(open('payload.bin','rb').read());f.close();z.write('META-INF/com/android/metadata')\"");
        final Src rom = Src.of(new File(root, "rom.zip")); FileKind rk = FileKind.of(rom); ok(rk.kind.equals("rom") && rk.fits("timelm") && !rk.fits("raven") && rk.title.startsWith("lge/"), "ROM ZIP and its device recognised");

        System.out.println("ADB: Google's client against the test phone, then this app against it");
        final String adb = "adb"; FakePhone real = new FakePhone("device", 0x01000001); String sn = "127.0.0.1:" + real.port(); sh(adb, "connect", sn); File back = new File(root, "adb.bin");
        sh("sh", "-c", "adb -s " + sn + " exec-out cat " + rom2(root) + " > " + back); ok(Arrays.equals(get(back), get(new File(root, "rom.zip"))), "real adb exec-out works with the test phone");
        final File shelf = new File(root, "shelf"); new File(shelf, "Zz folder").mkdirs(); bin(new File(shelf, "aaa ü.txt"), rnd(200000, 3)); bin(new File(shelf, "empty"), new byte[0]); String ls = sh(adb, "-s", sn, "ls", shelf.getPath()); sh(adb, "-s", sn, "pull", shelf + "/aaa ü.txt", root + "/pulled.google"); ok(ls.contains("Zz folder") && Arrays.equals(get(new File(root, "pulled.google")), rnd(200000, 3)), "real adb ls and pull work with the test phone");
        FakePhone side = new FakePhone("sideload", 0x01000001); sn = "127.0.0.1:" + side.port(); sh(adb, "connect", sn); String so = sh(adb, "-s", sn, "sideload", root + "/rom.zip"); ok(side.sideloaded != null && Arrays.equals(get(side.sideloaded), get(new File(root, "rom.zip"))), "real adb sideload works with the test phone"); sh(adb, "kill-server");

        final File kf = new File(root, "key"); final AdbKey key = AdbKey.load(kf); ok(Arrays.equals(AdbKey.load(kf).publicBlob(), key.publicBlob()), "ADB key is kept");
        // adb itself derives the public key from our private key: both must give the same line.
        String pem = "-----BEGIN PRIVATE KEY-----\n" + java.util.Base64.getMimeEncoder().encodeToString(get(kf)) + "\n-----END PRIVATE KEY-----\n"; File pf = new File(root, "adbkey"); bin(pf, pem.getBytes()); String pub = sh(adb, "pubkey", pf.getPath()).trim();
        ok(pub.split(" ")[0].equals(new String(key.publicLine()).split(" ")[0]), "public key matches the one Google's adb makes from the same key");
        for (int ver : new int[] {0x01000001, 0x01000000}) {
            FakePhone p = new FakePhone("device", ver); p.trusted = key.publicKey(); Adb d = new Adb(FakePhone.pipe(p.port()), key, null); d.connect(5000); ok(d.state().equals("device") && d.prop("ro.product.device").equals("timelm") && !p.sawPublicKey, "connects with a trusted key, ADB version " + Integer.toHexString(ver));
            AdbShell as = new AdbShell(d) { @Override public String tmpDir() { return tmp.getPath(); } }; as.probe(true); ok(as.isRoot() && as.run("echo hi; false").code == 1 && as.run("echo hi").text.equals("hi"), "commands and exit codes");
            Phone rp = Phone.read(as); File rb = new File(root, "sd/remote" + ver); List<Part> rw = new ArrayList<Part>(); for (Part x : want) rw.add(rp.find(x.name, x.lun == 5)); JSONObject ri = Backup.save(as, rp, rw, rb, 1L, "backup", new J()); same = true; for (Part x : rw) same &= Arrays.equals(get(devf(x.dev)), get(new File(rb, x.name + ".img"))); ok(same && ri.getJSONArray("parts").length() == 18, "all 18 partitions of the other phone saved over ADB");
            bin(devf(bb.dev), old); Flash.image(as, rp, src, Flash.one(rp.find("boot_b", false)), new File(root, "sd/rboot" + ver), 1L, new J()); ok(Arrays.equals(Arrays.copyOf(get(devf(bb.dev)), neu.length), neu), "boot of the other phone flashed over ADB"); bin(devf(bb.dev), old);
            final Adb df = d; List<Adb.Item> it = d.list(shelf.getPath()); File pd = new File(root, "pulled" + ver); d.pull(shelf + "/aaa ü.txt", 200000, pd, new J()); ok(it.size() == 3 && it.get(0).folder && it.get(0).name.equals("Zz folder") && it.get(1).name.equals("aaa ü.txt") && it.get(1).size == 200000 && Arrays.equals(get(pd), rnd(200000, 3)) && d.list("/no/such").isEmpty(), "folders of the other phone are listed and a file is copied over"); d.push(new ByteArrayInputStream(rnd(150000, 6)), 150000, shelf + "/sent.bin", null); ok(Arrays.equals(get(new File(shelf, "sent.bin")), rnd(150000, 6)), "and one sent back"); new File(shelf, "sent.bin").delete(); fails("E_COPY", "a file that is not there", new Run() { public void go() throws Exception { df.pull("/no/such", 1, new File(root, "x"), new J()); } });
            File lz = new File(root, "logs" + ver + ".zip"); List<String> lg = Logs.save(as, lz, new J()); String pt = new String(new ZipPeek(Src.of(lz)).entry("properties.txt", 1 << 20), "UTF-8"); ok(lg.contains("properties.txt") && !pt.contains("LMV600TEST") && !pt.contains("356789012345678") && pt.contains("timelm"), "logs collected, serial number and IMEI taken out " + lg);
            ok(as.typed("echo 'a b'; exit 3").code == 3 && as.typed("echo 'a b'; exit 3").text.equals("a b") && as.typed("cat").text.isEmpty() && as.typed("no-such-command").code == 127, "a typed command, its exit code, and one that would wait for input"); long t9 = System.currentTimeMillis(); Shell.Result r9 = as.typed("echo begun; sleep 20", 700); ok(r9.code == 124 && r9.text.equals("begun") && System.currentTimeMillis() - t9 < 4000 && as.typed("yes").text.length() < 220000 && as.run("echo still").text.equals("still"), "one that never ends is stopped, and one that never stops talking");
            d.reboot("sideload"); Thread.sleep(100); ok("sideload".equals(p.rebootedTo), "restart to sideload"); d.close();
        }
        File ok2 = new File(root, "key2"); FakePhone np = new FakePhone("device", 0x01000001); np.trusted = AdbKey.load(ok2).publicKey(); final boolean[] asked = {false}; Adb nd = new Adb(FakePhone.pipe(np.port()), key, new Adb.Watcher() { public void waitingForAllow() { asked[0] = true; } public void closed() { } }); nd.connect(5000); ok(asked[0] && np.sawPublicKey, "a new phone asks its owner to allow"); nd.close();
        final FakePhone no = new FakePhone("device", 0x01000001); no.trusted = np.trusted; no.allowNew = false; fails("E_ADB_NOT_ALLOWED", "owner does not allow", new Run() { public void go() throws Exception { new Adb(FakePhone.pipe(no.port()), key, null).connect(1200); } });
        FakePhone s2 = new FakePhone("sideload", 0x01000001); Adb sd = new Adb(FakePhone.pipe(s2.port()), key, null); sd.connect(5000); J sj = new J(); sd.sideload(rom, sj); ok(sd.state().equals("sideload") && Arrays.equals(get(s2.sideloaded), get(new File(root, "rom.zip"))), "ROM sideloaded byte for byte"); sd.close();
        final FakePhone s3 = new FakePhone("sideload", 0x01000001); s3.failSideload = true; fails("E_SIDELOAD_FAILED", "a ROM the recovery rejects is reported", new Run() { public void go() throws Exception { Adb d = new Adb(FakePhone.pipe(s3.port()), key, null); d.connect(5000); d.sideload(rom, new J()); } });
        fails("E_ADB_REFUSED", "sideload refused when the phone is not in sideload", new Run() { public void go() throws Exception { FakePhone p = new FakePhone("recovery", 0x01000001); Adb d = new Adb(FakePhone.pipe(p.port()), key, null); d.connect(5000); d.sideload(rom, new J()); } });

        System.out.println("Fastboot: Google's client against the test bootloader, then this app against it");
        FakeBootloader fr = new FakeBootloader(true); String fo2 = sh("fastboot", "-s", "tcp:127.0.0.1:" + fr.ss.getLocalPort(), "flash", "boot_b", img.getPath()); if (fr.flashed.get("boot_b") == null) System.out.println(fo2 + fr.log); ok(Arrays.equals(fr.flashed.get("boot_b"), neu), "real fastboot works with the test bootloader");
        FakeBootloader fb = new FakeBootloader(false); J fj = new J(); final Fastboot f = new Fastboot(FakePhone.pipe(fb.ss.getLocalPort(), false), fj); ok(f.var("product").equals("kona") && f.var("nothing").isEmpty() && f.var("current-slot").equals("b"), "bootloader variables"); f.flash("boot_b", src); ok(Arrays.equals(fb.flashed.get("boot_b"), neu) && fj.saw("text=writing"), "boot flashed with fastboot");
        fails("E_WRONG_IMAGE", "wrong image refused before fastboot sends it", new Run() { public void go() throws Exception { f.flash("dtbo_b", src); } }); fb.refuse = true; fails("E_FASTBOOT_REFUSED", "locked bootloader's own message comes through", new Run() { public void go() throws Exception { f.flash("boot_b", src); } }); f.reboot("recovery"); ok(fb.log.contains("reboot-recovery"), "restart to recovery");
        AppTests.run(root, new LocalShell(tmp)); RadioTests.run(new LocalShell(tmp)); AccessTests.run(root, new LocalShell(tmp)); DataTests.run(root, new LocalShell(tmp)); EdlTests.run(); InstallTests.run(root, new LocalShell(tmp)); RomTests.run(); LoadTests.run(new LocalShell(tmp)); TermTests.run(key);
        CloudTests.run(root);
        System.out.println(passed + " checks passed"); System.exit(0);
    }
    static String rom2(File r) { return r + "/rom.zip"; }
}
