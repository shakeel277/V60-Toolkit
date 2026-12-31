package dev.lgv60.toolkit.core;

import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Reads the partition table and identity of the phone behind a shell. */
public final class Phone {
    /** Partitions from the LG V60 crossflash list. */
    public static final String[] MAIN = {"abl_a", "abl_b", "ftm", "op_a", "op_b", "modem_a", "modem_b", "sid_a", "sid_b"};
    public static final String[] LUN5 = {"ALIGN_TO_128K_2", "modemst1", "modemst2", "fsg", "fsc", "mdm1m9kefs1", "mdm1m9kefs2", "mdm1m9kefs3", "last_parti"};
    /** Partitions the flash screen may write from a file the user picks. */
    public static final String[] FLASHABLE = {"boot", "recovery", "dtbo", "vendor_boot", "init_boot", "vbmeta", "vbmeta_system"};

    /** Tests point these at a fake tree. */
    public static String sys = "/sys";
    public static String dev = "/dev/block";

    public final List<Part> parts = new ArrayList<Part>();
    public String slot = "";
    public String model = "";
    public String device = "";
    public String release = "";
    /** Hash of the chip's own serial, which flashing cannot change. */
    public String chipId = "";
    /** Hash of ro.serialno, used only when the chip serial is not readable. */
    public String serialId = "";
    public int lun5 = 5;

    private Phone() {}

    private static String script() {
        return "S=" + sys + "; D=" + dev + "\n"
            + "for u in $S/class/block/*/uevent; do d=${u%/uevent}; [ -f \"$d/partition\" ] || continue\n"
            + " pn=; while IFS='=' read -r k v; do [ \"$k\" = PARTNAME ] && pn=$v; done < \"$u\"\n"
            + " sz=0; read -r sz < \"$d/size\"; p=$(readlink -f \"$d\"); p=${p%/*}\n"
            + " echo \"P|${d##*/}|${p##*/}|$sz|$pn\"; done\n"
            + "for b in $S/block/sd*; do [ -e \"$b/device\" ] || continue; l=$(readlink -f \"$b/device\"); echo \"L|${b##*/}|${l##*:}\"; done\n"
            + "for n in $D/by-name $D/bootdevice/by-name; do [ -d \"$n\" ] || continue\n"
            + " for l in \"$n\"/*; do t=$(readlink -f \"$l\"); echo \"N|${l##*/}|${t##*/}\"; done; break; done\n"
            + "echo \"S|$(getprop ro.boot.slot_suffix)\"\n"
            + "echo \"M|$(getprop ro.product.model)\"\n"
            + "echo \"C|$(getprop ro.product.device)\"\n"
            + "echo \"R|$(getprop ro.build.version.release)\"\n"
            + "echo \"U|$(cat $S/devices/soc0/serial_number 2>/dev/null)\"\n"
            + "echo \"I|$(getprop ro.serialno)\"\n"
            + "true";
    }

    public static Phone read(Shell sh) throws IOException {
        Phone ph = new Phone();
        String out = sh.run(script()).text;
        Map<String, Integer> luns = new HashMap<String, Integer>();
        Map<String, String> byName = new HashMap<String, String>();
        List<String[]> raw = new ArrayList<String[]>();
        for (String line : out.split("\n")) {
            String[] f = line.trim().split("\\|", -1);
            if (f.length < 2) continue;
            String k = f[0];
            if (k.equals("P") && f.length >= 5) raw.add(f);
            else if (k.equals("L") && f.length >= 3) { try { luns.put(f[1], Integer.parseInt(f[2].trim())); } catch (NumberFormatException ignored) { } }
            else if (k.equals("N") && f.length >= 3) byName.put(f[2], f[1]);
            else if (k.equals("S")) ph.slot = f[1];
            else if (k.equals("M")) ph.model = f[1];
            else if (k.equals("C")) ph.device = f[1];
            else if (k.equals("R")) ph.release = f[1];
            else if (k.equals("U") && usable(f[1])) ph.chipId = Io.shaOf("soc:" + f[1].trim()).substring(0, 32);
            else if (k.equals("I") && usable(f[1])) ph.serialId = Io.shaOf("serial:" + f[1].trim()).substring(0, 32);
        }
        for (String[] f : raw) {
            String name = f[4].isEmpty() ? byName.get(f[1]) : f[4];
            if (name == null || name.isEmpty() || !f[1].matches("[A-Za-z0-9]+")) continue;
            long size;
            try { size = Long.parseLong(f[3].trim()) * 512L; } catch (NumberFormatException e) { continue; }
            Integer lun = luns.get(f[2]);
            ph.parts.add(new Part(name, f[1], f[2], lun == null ? -1 : lun, size));
        }
        for (Part p : ph.parts) if (p.name.equalsIgnoreCase("modemst1") && p.lun >= 0) ph.lun5 = p.lun;
        return ph;
    }

    /** A V60 in EDL mode, as its loader describes it. */
    public static Phone of(Edl e) {
        Phone ph = new Phone();
        ph.parts.addAll(e.parts());
        ph.slot = e.slot();
        ph.model = Edl.MODEL;
        ph.device = "timelm";
        ph.chipId = e.chipId();
        for (Part p : ph.parts) if (p.name.equalsIgnoreCase("modemst1")) ph.lun5 = p.lun;
        return ph;
    }

    private static boolean usable(String s) {
        s = s.trim();
        return s.length() >= 4 && !s.equalsIgnoreCase("unknown") && !s.matches("0+");
    }

    /**
     * Finds a partition by name. Several LUNs hold partitions called last_parti or ALIGN_TO_128K_2,
     * so for the LUN 5 list only a match on that LUN counts.
     */
    public Part find(String name, boolean onLun5) {
        Part any = null;
        for (Part p : parts) {
            if (!p.name.equalsIgnoreCase(name)) continue;
            if (!onLun5) return p;
            if (p.lun == lun5) return p;
            if (p.lun < 0) any = p;
        }
        return any;
    }

    public Part byDev(String dev) {
        for (Part p : parts) if (p.dev.equals(dev)) return p;
        return null;
    }

    public static String path(Part p) { return dev + "/" + p.dev; }

    public static boolean flashable(Part p) {
        String b = p.base();
        for (String f : FLASHABLE) if (f.equals(b)) return true;
        return false;
    }
}
