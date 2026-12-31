package dev.lgv60.toolkit.core;

import org.json.JSONException;
import org.json.JSONObject;

/** One partition as the kernel reports it. */
public final class Part {
    public final String name;
    public final String dev;
    public final String disk;
    public final int lun;
    public final long size;

    public Part(String name, String dev, String disk, int lun, long size) {
        this.name = name;
        this.dev = dev;
        this.disk = disk;
        this.lun = lun;
        this.size = size;
    }

    /** boot_a gives boot. */
    public String base() { return name.endsWith("_a") || name.endsWith("_b") ? name.substring(0, name.length() - 2) : name; }

    public JSONObject json() throws JSONException {
        return new JSONObject().put("name", name).put("dev", dev).put("lun", lun).put("size", size);
    }
}
