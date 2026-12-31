package dev.lgv60.toolkit.core;

import java.io.*;
import java.util.*;
import org.json.*;

/** The EDL side against a stand-in V60: every way its loader may answer, and what happens when something goes wrong. */
class EdlTests extends Tests {
    interface Set { void on(FakeEdl f); }
    static final byte[] LOADER = rnd(679088, 9);
    static FakeEdl phone(Set s) throws IOException { FakeEdl f = new FakeEdl(LOADER); if (s != null) s.on(f); return f.on(); }
    static final List<String> said = new ArrayList<String>();
    static Edl open(FakeEdl f) throws IOException { Edl e = new Edl(f, new Edl.Log() { public void line(String s) { said.add(s); } }); e.open(LOADER); return e; }
    static List<Part> pick(Edl e, String... n) { List<Part> l = new ArrayList<Part>(); for (String x : n) for (Part p : e.parts()) if (p.name.equals(x) && (!x.equals("last_parti") || p.lun == 5)) l.add(p); return l; }
    static final String[] ALL18 = {"abl_a", "abl_b", "ftm", "op_a", "op_b", "modem_a", "modem_b", "sid_a", "sid_b", "ALIGN_TO_128K_2", "modemst1", "modemst2", "fsg", "fsc", "mdm1m9kefs1", "mdm1m9kefs2", "mdm1m9kefs3", "last_parti"};
    static int n;
    static File dir() { return new File(root, "edl" + ++n); }
    static boolean same(FakeEdl f, File d, String name, int lun) throws IOException { return Arrays.equals(get(new File(d, name + ".img")), f.content(name, lun)); }

    static void run() throws Exception {
        System.out.println("EDL: a V60 in 9008 mode on the cable");
        ok(Edl.LOADER.equals(Io.shaOf(new File("assets/edl/prog_ufs_firehose_8250_lge.elf"), new J())), "the loader in the app is LG's own file for the V60");
        final FakeEdl b = phone(null);
        fails("E_EDL_LOADER", "any other loader is refused before the phone hears a word", new Run() { public void go() throws Exception { open(b); } }); ok(b.asked.isEmpty(), "and nothing was sent"); b.close();
        String real = Edl.expect; Edl.expect = Io.hex(Io.sha().digest(LOADER)); int chunk = Edl.chunk;
        try { all(); } finally { Edl.expect = real; Edl.chunk = chunk; }
    }

    static void all() throws Exception {
        Object[][] ways = {{"plain", null}, {"answer and data in one packet", new Set() { public void on(FakeEdl f) { f.together = true; } }}, {"one more byte before the data", new Set() { public void on(FakeEdl f) { f.tail = "\n"; } }}, {"two more bytes, all in one packet", new Set() { public void on(FakeEdl f) { f.tail = "\n\0"; f.together = true; } }},
            {"loader already running", new Set() { public void on(FakeEdl f) { f.running = true; } }}, {"smaller packets wanted", new Set() { public void on(FakeEdl f) { f.small = true; } }}};
        for (Object[] w : ways) {
            FakeEdl f = phone((Set) w[1]); Edl e = open(f); Edl.chunk = 100;
            ok(e.parts().size() == 32 && e.slot().equals("_b") && e.chipId().equals(Io.shaOf("soc:305419896").substring(0, 32)), w[0] + ": partitions, slot and phone mark read");
            List<Part> l = pick(e, ALL18); ok(l.size() == 18 && l.get(17).dev.equals("sdf9") && l.get(9).lun == 5, "all 18 found, the network ones on LUN 5");
            File d = dir(); J j = new J(); JSONObject i = e.backup(l, d, 5000, j);
            boolean good = i.getJSONArray("parts").length() == 18 && i.getJSONArray("failed").length() == 0; for (Part p : l) good &= same(f, d, p.name, p.lun);
            ok(good && Backup.verify(d, new J()).length() == 0 && Backup.info(d).getString("slot").equals("_b"), "saved byte for byte, and the app's own check accepts it");
            ok(i.getJSONArray("parts").getJSONObject(13).getBoolean("blank") && !i.getJSONArray("parts").getJSONObject(10).getBoolean("blank"), "the empty fsc is marked as empty");
            e.restart(); HashSet<String> a = new HashSet<String>(f.asked); a.removeAll(Arrays.asList("nop", "configure", "getstorageinfo", "read", "getsha256digest", "power"));
            ok(f.wrong.isEmpty() && a.isEmpty(), "only reading commands were sent " + f.wrong);
        }
        ok(!said.toString().contains("305419896") && !said.toString().contains("abcdef01"), "serial numbers stay out of the log");

        fails("E_EDL_REFUSED", "a phone that does not take the loader", new Run() { public void go() throws Exception { open(phone(new Set() { public void on(FakeEdl f) { f.refuse = true; } })); } });
        fails("E_EDL_STUCK", "a phone that says nothing", new Run() { public void go() throws Exception { open(phone(new Set() { public void on(FakeEdl f) { f.mute = true; } })); } });
        Edl e = open(phone(new Set() { public void on(FakeEdl f) { f.badLun = 0; f.noNum = true; } })); ok(e.parts().size() == 28 && e.chipId().isEmpty(), "one unreadable LUN does not hide the others");
        FakeEdl f = phone(new Set() { public void on(FakeEdl x) { x.badRead = "4:518"; x.lie = "5:37"; } }); e = open(f); Edl.chunk = 1000; File d = dir(); J j = new J(); JSONObject i = e.backup(pick(e, "abl_a", "boot_a", "modemst1", "modemst2"), d, 1, j);
        ok(i.getJSONArray("failed").toString().equals("[\"boot_a\",\"modemst1\"]") && i.getJSONArray("parts").length() == 2 && !new File(d, "boot_a.img").exists() && !new File(d, "modemst1.img.part").exists(), "an unreadable and a changed partition are named, the rest is saved " + i.getJSONArray("failed"));
        final Edl c = open(phone(new Set() { public void on(FakeEdl x) { x.cutAt = 200000; } })); final File cd = dir();
        fails("E_USB_GONE", "cable out in the middle", new Run() { public void go() throws Exception { c.backup(pick(c, "sid_a", "modem_a", "modem_b"), cd, 1, new J()); } }); ok(Backup.info(cd).getJSONArray("parts").length() == 1 && Backup.verify(cd, new J()).length() == 0, "what was finished before stays usable");
        final FakeEdl sf = phone(null); final Edl s = open(sf); final File sd = dir(); Edl.chunk = 50; final J sj = new J() { public void emit(String k, Object... v) { if (k.equals("part_start") && v[1].equals("modem_b")) cancel(); } };
        fails("E_CANCELLED", "stop", new Run() { public void go() throws Exception { s.backup(pick(s, "sid_a", "modem_a", "modem_b"), sd, 1, sj); } }); ok(s.backup(pick(s, "sid_b"), dir(), 1, new J()).getJSONArray("parts").length() == 1 && sf.wrong.isEmpty(), "and the phone goes on answering after a stop");
        final Edl w = open(phone(null)); final File file = new File(root, "a-file"); w("a-file", "x");
        fails("E_FOLDER", "no folder", new Run() { public void go() throws Exception { w.backup(pick(w, "sid_a"), new File(file, "x"), 1, new J()); } });
    }
}
