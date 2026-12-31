package dev.lgv60.toolkit.core;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.CRC32;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Another V60 in EDL mode (Qualcomm 9008) on the cable. First Sahara, the language of the chip, hands over the loader LG
 * signed. Then firehose, the language of that loader, reads the storage. Four commands are used: configure, getstorageinfo,
 * read with its check value, and power. There is none that writes or erases, so nothing on that phone can change.
 */
public final class Edl {
    /** The loader for the V60 (SM8250, timelm). Any other file is refused before it gets near the phone. */
    public static final String LOADER = "823a347c582606ae7579aad0591d1cacc4e3040955046e5dded6b32b712ed675";
    static final String MODEL = "LG V60 ThinQ";
    static final int SECTOR = 4096;
    private static final int STEP = 16384;
    /** Read in pieces of 64 MB, so that a stop is answered in seconds. */
    static int chunk = (64 << 20) / SECTOR;
    private static final long DIGEST_LIMIT = 1L << 30, SPARE = 64L << 20;
    private static final String HEAD = "<?xml version=\"1.0\" encoding=\"UTF-8\" ?><data>";
    private static final Pattern LOG = Pattern.compile("<log value=\"([^\"]*)\""), RESPONSE = Pattern.compile("<response ([^>]*?)/?>"), ATTR = Pattern.compile("([A-Za-z_0-9]+)=\"([^\"]*)\""),
        CHIP = Pattern.compile("Chip serial num: (\\d+)"), DIGEST = Pattern.compile("Digest ([0-9A-Fa-f]{64})"), LUNS = Pattern.compile("\"num_physical\": ?(\\d+)"), NUMBER = Pattern.compile("(?i)(serial\\D{0,12}?)(0x[0-9a-f]+|\\d+)( \\(0x[0-9a-f]+\\))?");

    public interface Log { void line(String s); }
    private interface Sink { void take(byte[] b, int off, int n) throws IOException; }
    private static final class Answer { final List<String> logs = new ArrayList<String>(); Map<String, String> response; String text() { StringBuilder s = new StringBuilder(); for (String l : logs) s.append(l).append('\n'); return s.toString(); } }

    private final UsbPipe pipe;
    private final Log log;
    private byte[] buf = new byte[1 << 16];
    private int have, trail;
    private String serial = "";
    private String slot = "";
    private final List<Part> parts = new ArrayList<Part>();
    private final Map<String, Long> start = new HashMap<String, Long>();
    private final Map<Integer, byte[]> tables = new TreeMap<Integer, byte[]>();

    public Edl(UsbPipe pipe, Log log) { this.pipe = pipe; this.log = log; }

    public List<Part> parts() { return Collections.unmodifiableList(parts); }
    public String slot() { return slot; }
    public boolean alive() { return pipe.open(); }
    public void close() { pipe.close(); }

    /** The mark this app gives a phone: a hash of the chip's own number, the same one a rooted phone gets. */
    public String chipId() { return serial.isEmpty() ? "" : Io.shaOf("soc:" + serial).substring(0, 32); }

    // ---- the cable ----

    private boolean more(int want, long waitMs) throws IOException {
        if (have + want > buf.length) buf = Arrays.copyOf(buf, Math.max(buf.length * 2, have + want));
        int n = pipe.read(buf, have, want, (int) Math.max(1, Math.min(waitMs, 1000)));
        if (n > 0) { have += n; return true; }
        if (n < 0 && !pipe.open()) throw new Fail("E_USB_GONE");
        return false;
    }

    private void need(int n, long waitMs) throws IOException {
        long end = System.currentTimeMillis() + waitMs;
        while (have < n) {
            long left = end - System.currentTimeMillis();
            if (left <= 0) throw new Fail("E_EDL_SILENT");
            more(STEP, left);
        }
    }

    private byte[] take(int n) {
        byte[] b = Arrays.copyOf(buf, n);
        System.arraycopy(buf, n, buf, 0, have - n);
        have -= n;
        return b;
    }

    private void send(byte[] b) throws IOException { pipe.write(b, 0, b.length, 10000); }

    // ---- Sahara ----

    static byte[] words(int... w) {
        ByteBuffer b = ByteBuffer.allocate(4 * w.length).order(ByteOrder.LITTLE_ENDIAN);
        for (int x : w) b.putInt(x);
        return b.array();
    }

    private ByteBuffer packet(long waitMs) throws IOException {
        need(8, waitMs);
        ByteBuffer h = ByteBuffer.wrap(buf, 0, 8).order(ByteOrder.LITTLE_ENDIAN);
        int cmd = h.getInt(), n = h.getInt();
        if (cmd <= 0 || cmd > 0x20 || n < 8 || n > 4096) throw new Fail("E_EDL_TALK", Io.hex(Arrays.copyOf(buf, 8)));
        need(n, 3000);
        return ByteBuffer.wrap(take(n)).order(ByteOrder.LITTLE_ENDIAN);
    }

    /** Null when the loader is already running, which happens when this app was closed in between. */
    private ByteBuffer hello() throws IOException {
        try { need(8, 2500); } catch (Fail f) {
            if (!f.code.equals("E_EDL_SILENT")) throw f;
            have = 0;
            send((HEAD + "<nop /></data>").getBytes("UTF-8"));
            try { need(8, 2000); } catch (Fail g) { throw g.code.equals("E_EDL_SILENT") ? new Fail("E_EDL_STUCK") : g; }
        }
        if (new String(buf, 0, have, "ISO-8859-1").contains("<?xm")) return null;
        ByteBuffer b;
        try { b = packet(1000); } catch (Fail f) { throw f.code.equals("E_USB_GONE") ? f : new Fail("E_EDL_STUCK"); }
        if (b.getInt(0) != 1 || b.capacity() < 24) throw new Fail("E_EDL_STUCK");
        return b;
    }

    private void upload(ByteBuffer hello, byte[] loader) throws IOException {
        byte[] answer = words(2, 0x30, hello.getInt(8), 1, 0, 0, 1, 2, 3, 4, 5, 6);
        send(answer);
        while (true) {
            ByteBuffer b = packet(12000);
            int cmd = b.getInt(0);
            long off, n;
            if (cmd == 3 && b.capacity() >= 20) { off = b.getInt(12) & 0xffffffffL; n = b.getInt(16) & 0xffffffffL; }
            else if (cmd == 0x12 && b.capacity() >= 32) { off = b.getLong(16); n = b.getLong(24); }
            else if (cmd == 1) { send(answer); continue; }
            else if (cmd == 4 && b.capacity() >= 16) {
                if (b.getInt(12) != 0) throw new Fail("E_EDL_REFUSED", "0x" + Integer.toHexString(b.getInt(12)));
                send(words(5, 8));
                if (packet(5000).getInt(0) != 6) throw new Fail("E_EDL_TALK", "done");
                return;
            } else throw new Fail("E_EDL_TALK", "sahara " + cmd);
            if (n < 0 || n > 1 << 20 || off < 0 || off > loader.length) throw new Fail("E_EDL_TALK", off + "+" + n);
            byte[] piece = new byte[(int) n];
            Arrays.fill(piece, (byte) 0xff);
            System.arraycopy(loader, (int) off, piece, 0, (int) Math.min(n, loader.length - off));
            send(piece);
        }
    }

    // ---- firehose ----

    /** Reads one XML answer and leaves everything behind it alone, because raw data may follow at once. */
    private boolean doc(Answer a, long waitMs) throws IOException {
        long end = System.currentTimeMillis() + waitMs;
        while (true) {
            int i = find("</data>");
            if (i >= 0) {
                String s = new String(take(i + 7), "UTF-8");
                Matcher m = LOG.matcher(s);
                while (m.find()) {
                    String t = m.group(1).replace("&quot;", "\"").replace("&lt;", "<").replace("&gt;", ">").replace("&amp;", "&").trim();
                    a.logs.add(t);
                    Matcher c = CHIP.matcher(t);
                    if (c.find() && !c.group(1).equals("0")) serial = c.group(1);
                    // Serial numbers stay out of the log, which people send to each other when they ask for help.
                    if (log != null) log.line(NUMBER.matcher(t).replaceAll("$1(hidden)"));
                }
                m = RESPONSE.matcher(s);
                if (m.find()) {
                    a.response = new HashMap<String, String>();
                    Matcher x = ATTR.matcher(m.group(1));
                    while (x.find()) a.response.put(x.group(1), x.group(2));
                }
                return true;
            }
            if (have > 1 << 17) throw new Fail("E_EDL_TALK", "no end");
            long left = end - System.currentTimeMillis();
            if (left <= 0) return false;
            more(STEP, left);
        }
    }

    private int find(String what) {
        byte[] w = what.getBytes();
        for (int i = 0; i + w.length <= have; i++) {
            int k = 0;
            while (k < w.length && buf[i + k] == w[k]) k++;
            if (k == w.length) return i;
        }
        return -1;
    }

    private Answer answer(long waitMs) throws IOException {
        Answer a = new Answer();
        while (a.response == null) if (!doc(a, waitMs)) throw new Fail("E_EDL_SILENT");
        return a;
    }

    private Answer ask(String xml, long waitMs) throws IOException { send((HEAD + xml + "</data>").getBytes("UTF-8")); return answer(waitMs); }

    /** Reads what the loader tells by itself. */
    private void quiet(long firstMs) throws IOException {
        long w = firstMs;
        while (doc(new Answer(), w)) w = 400;
        have = 0;
    }

    private static boolean yes(Answer a) { return "ACK".equals(a.response.get("value")); }

    /** Brings the phone to the point where its partitions are known. */
    public void open(byte[] loader) throws IOException {
        MessageDigest d = Io.sha();
        d.update(loader);
        if (!Io.hex(d.digest()).equals(expect)) throw new Fail("E_EDL_LOADER");
        ByteBuffer hello = hello();
        if (hello != null) upload(hello, loader);
        quiet(5000);
        if (serial.isEmpty()) { ask("<nop />", 3000); quiet(300); }
        String size = "1048576";
        for (int i = 0; ; i++) {
            Answer a = ask("<configure MemoryName=\"ufs\" Verbose=\"0\" AlwaysValidate=\"0\" MaxDigestTableSizeInBytes=\"2048\" MaxPayloadSizeToTargetInBytes=\"" + size + "\" ZlpAwareHost=\"1\" SkipStorageInit=\"0\" />", 20000);
            if (yes(a)) break;
            String s = a.response.get("MaxPayloadSizeToTargetInBytes");
            if (i > 0 || s == null || s.equals(size)) throw new Fail("E_EDL_STORAGE");
            size = s;
        }
        quiet(300);
        int luns = 8;
        Matcher m = LUNS.matcher(ask("<getstorageinfo physical_partition_number=\"0\" />", 10000).text());
        if (m.find() && Integer.parseInt(m.group(1)) > 0 && Integer.parseInt(m.group(1)) <= 26) luns = Integer.parseInt(m.group(1));
        quiet(200);
        for (int lun = 0; lun < luns; lun++) {
            try { table(lun, true); } catch (Fail f) {
                if (!f.code.equals("E_READ") && !f.code.equals("E_EDL_TABLE")) throw f;
                if (log != null) log.line("lun " + lun + ": " + f.getMessage());
            }
        }
        if (parts.isEmpty()) throw new Fail("E_EDL_TABLE");
    }

    /** Tests hand over a loader of their own. */
    static String expect = LOADER;

    private static String where(int lun, long at, long count) { return "SECTOR_SIZE_IN_BYTES=\"" + SECTOR + "\" num_partition_sectors=\"" + count + "\" physical_partition_number=\"" + lun + "\" start_sector=\"" + at + "\""; }

    private void read(int lun, long at, long count, Sink sink) throws IOException {
        Answer a = ask("<read " + where(lun, at, count) + " />", 15000);
        if (!yes(a)) { quiet(200); throw new Fail("E_READ", "LUN " + lun); }
        if (!"true".equals(a.response.get("rawmode"))) throw new Fail("E_EDL_TALK", "read");
        if (trail > 0) { need(trail, 5000); take(trail); }
        long left = count * SECTOR, seen = System.currentTimeMillis();
        IOException broken = null;
        while (left > 0) {
            if (have == 0 && !more(STEP, 1000)) {
                if (System.currentTimeMillis() - seen > 15000) throw new Fail("E_EDL_SILENT");
                continue;
            }
            seen = System.currentTimeMillis();
            int n = (int) Math.min(have, left);
            // A full storage must not leave half a partition in the cable: the rest is still read, and dropped.
            if (broken == null) try { sink.take(buf, 0, n); } catch (IOException e) { broken = e; }
            System.arraycopy(buf, n, buf, 0, have - n);
            have -= n;
            left -= n;
        }
        a = answer(15000);
        if (broken != null) throw broken;
        if (!yes(a)) throw new Fail("E_READ", "LUN " + lun);
    }

    private byte[] bytes(int lun, long at, long count) throws IOException {
        final byte[] r = new byte[(int) (count * SECTOR)];
        final int[] n = {0};
        read(lun, at, count, new Sink() { @Override public void take(byte[] b, int off, int len) { System.arraycopy(b, off, r, n[0], len); n[0] += len; } });
        return r;
    }

    private void table(int lun, boolean first) throws IOException {
        byte[] head = bytes(lun, 0, 2);
        int at = -1;
        for (int i = SECTOR; i <= SECTOR + 4 && at < 0; i++) if (new String(head, i, 8, "ISO-8859-1").equals("EFI PART")) at = i;
        if (at > SECTOR && trail == 0 && first) {
            // This loader puts a byte or two between its answer and the data. Learn it once, clear the line, read again.
            trail = at - SECTOR;
            quiet(500);
            table(lun, false);
            return;
        }
        if (at != SECTOR) throw new Fail("E_EDL_TABLE", "LUN " + lun);
        ByteBuffer h = ByteBuffer.wrap(head, SECTOR, SECTOR).slice().order(ByteOrder.LITTLE_ENDIAN);
        int size = h.getInt(12), num = h.getInt(80), each = h.getInt(84);
        long list = h.getLong(72);
        if (size < 92 || size > 512 || each < 128 || each > 1024 || num <= 0 || num > 1024 || list < 2 || list > 64) throw new Fail("E_EDL_TABLE", "LUN " + lun);
        byte[] c = Arrays.copyOfRange(head, SECTOR, SECTOR + size);
        Arrays.fill(c, 16, 20, (byte) 0);
        if (crc(c, 0, size) != h.getInt(16)) throw new Fail("E_EDL_TABLE", "LUN " + lun);
        byte[] raw = bytes(lun, 0, list + (num * (long) each + SECTOR - 1) / SECTOR);
        int from = (int) list * SECTOR;
        if (crc(raw, from, num * each) != h.getInt(88)) throw new Fail("E_EDL_TABLE", "LUN " + lun);
        for (int i = 0; i < num; i++) {
            ByteBuffer e = ByteBuffer.wrap(raw, from + i * each, each).slice().order(ByteOrder.LITTLE_ENDIAN);
            if (e.getLong(0) == 0 && e.getLong(8) == 0) continue;
            long a = e.getLong(32), b = e.getLong(40);
            if (b < a) continue;
            StringBuilder n = new StringBuilder();
            for (int k = 56; k < 128 && e.getChar(k) != 0; k += 2) n.append(e.getChar(k));
            String disk = "sd" + (char) ('a' + lun);
            Part p = new Part(n.toString(), disk + (i + 1), disk, lun, (b - a + 1) * SECTOR);
            parts.add(p);
            start.put(p.dev, a);
            if ((p.name.equals("boot_a") || p.name.equals("boot_b")) && (e.get(54) & 4) != 0) slot = p.name.substring(4);
        }
        tables.put(lun, raw);
    }

    private static int crc(byte[] b, int off, int n) { CRC32 c = new CRC32(); c.update(b, off, n); return (int) c.getValue(); }

    // ---- backup ----

    /** Saves partitions the way Backup.save does, so the result is a backup like any other. */
    public JSONObject backup(List<Part> want, File dir, long now, Job job) throws IOException, JSONException {
        long total = 0, before = 0;
        for (Part p : want) total += p.size;
        if (!dir.isDirectory() && !dir.mkdirs()) throw new Fail("E_FOLDER", dir.getPath());
        if (dir.getUsableSpace() < total + SPARE) throw new Fail("E_SPACE", Long.toString(total + SPARE));
        JSONArray saved = new JSONArray(), failed = new JSONArray(), gpt = new JSONArray();
        for (Map.Entry<Integer, byte[]> t : tables.entrySet()) {
            FileOutputStream o = new FileOutputStream(new File(dir, "gpt_main" + t.getKey() + ".bin"));
            try { o.write(t.getValue()); } catch (IOException e) { throw new Fail("E_WRITE", "gpt"); } finally { Io.close(o); }
            gpt.put("gpt_main" + t.getKey() + ".bin");
        }
        StringBuilder sums = new StringBuilder();
        IOException end = null;
        for (int i = 0; i < want.size() && end == null; i++) {
            Part p = want.get(i);
            job.emit("part_start", "name", p.name, "dev", p.dev, "index", i, "count", want.size());
            try {
                job.check();
                JSONObject one = one(p, dir, before, total, job);
                saved.put(one);
                sums.append(one.getString("sha256")).append("  ").append(one.getString("file")).append('\n');
                job.emit("part_ok", "name", p.name, "dev", p.dev, "blank", one.getBoolean("blank"));
            } catch (Fail f) {
                failed.put(p.name);
                job.emit("part_fail", "name", p.name, "dev", p.dev, "code", f.code);
                // One partition the phone refuses does not stop the others. A stop, a full storage or a lost cable does.
                if (!f.code.equals("E_READ") && !f.code.equals("E_VERIFY")) end = f;
            }
            before += p.size;
        }
        JSONObject info = new JSONObject().put("format", 1).put("kind", "backup").put("time", now).put("model", MODEL).put("device", "timelm").put("android", "").put("slot", slot)
            .put("chipId", chipId()).put("serialId", "").put("source", "edl").put("parts", saved).put("failed", failed).put("tables", gpt);
        if (saved.length() > 0) {
            // What was finished before a stop is complete and stays usable.
            Io.writeText(new File(dir, "SHA256SUMS.txt"), sums.toString());
            Io.writeText(new File(dir, Backup.INFO), info.toString(1));
        }
        if (end != null) throw end;
        if (saved.length() == 0) throw new Fail("E_NOTHING_SAVED");
        return info;
    }

    private JSONObject one(final Part p, File dir, final long before, final long total, final Job job) throws IOException, JSONException {
        String name = p.name.replaceAll("[^A-Za-z0-9._-]", "_");
        if (new File(dir, name + ".img").exists()) name += "_" + p.dev;
        final File out = new File(dir, name + ".img"), tmp = new File(dir, name + ".img.part");
        final MessageDigest m = Io.sha();
        final boolean[] blank = {true};
        final long[] done = {0, 0};
        final int[] first = {-1};
        boolean ok = false;
        final FileOutputStream o = new FileOutputStream(tmp);
        try {
            long at = start.get(p.dev), count = p.size / SECTOR;
            for (long k = 0; k < count; k += chunk) {
                job.check();
                read(p.lun, at + k, Math.min(chunk, count - k), new Sink() {
                    @Override public void take(byte[] b, int off, int n) throws IOException {
                        if (first[0] < 0) first[0] = b[off];
                        if (blank[0]) for (int i = off; i < off + n; i++) if (b[i] != (byte) first[0]) { blank[0] = false; break; }
                        m.update(b, off, n);
                        try { o.write(b, off, n); } catch (IOException e) { throw new Fail("E_WRITE", p.name); }
                        done[0] += n;
                        if (done[0] - done[1] >= 1 << 20 || done[0] == p.size) { done[1] = done[0]; job.emit("bytes", "name", p.name, "dev", p.dev, "done", done[0], "size", p.size, "all", before + done[0], "total", total); }
                    }
                });
            }
            try { o.getFD().sync(); o.close(); } catch (IOException e) { throw new Fail("E_WRITE", p.name); }
            String sha = Io.hex(m.digest());
            job.emit("part_check", "name", p.name, "dev", p.dev);
            if (done[0] != p.size || !sha.equals(Io.shaOf(tmp, job))) throw new Fail("E_VERIFY", p.name);
            // Where it is quick, the other phone counts its own copy as well.
            if (p.size <= DIGEST_LIMIT) {
                Answer a = ask("<getsha256digest " + where(p.lun, at, count) + " />", 20000 + p.size / 20000);
                Matcher d = DIGEST.matcher(a.text());
                if (yes(a) && d.find() && !d.group(1).equalsIgnoreCase(sha)) throw new Fail("E_VERIFY", p.name);
            }
            if (!tmp.renameTo(out)) throw new Fail("E_WRITE", p.name);
            ok = true;
            return new JSONObject().put("name", p.name).put("file", out.getName()).put("dev", p.dev).put("lun", p.lun).put("size", p.size).put("sha256", sha).put("blank", blank[0]);
        } finally {
            Io.close(o);
            if (!ok) tmp.delete();
        }
    }

    public void restart() throws IOException { ask("<power DelayInSeconds=\"1\" value=\"reset\" />", 5000); }
}
