package dev.lgv60.toolkit;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.hardware.usb.UsbConstants;
import android.hardware.usb.UsbDevice;
import android.hardware.usb.UsbDeviceConnection;
import android.hardware.usb.UsbEndpoint;
import android.hardware.usb.UsbInterface;
import android.hardware.usb.UsbManager;
import dev.lgv60.toolkit.core.Fail;
import dev.lgv60.toolkit.core.UsbPipe;
import java.io.IOException;

/** Finds a phone on the USB cable and opens its ADB, fastboot or EDL interface. */
final class UsbLink {
    static final String REPLY = "dev.lgv60.toolkit.USB_REPLY";
    static final int ADB = 1, FASTBOOT = 3, EDL = 9008;

    interface Changed { void run(boolean attached); }

    static final class Found { UsbDevice device; UsbInterface iface; int protocol; String name() { return device.getDeviceName(); } }

    private final Context c;
    private final UsbManager usb;
    private final Object lock = new Object();
    private Boolean reply;

    UsbLink(Context c, final Changed changed) {
        this.c = c;
        this.usb = (UsbManager) c.getSystemService(Context.USB_SERVICE);
        IntentFilter f = new IntentFilter(REPLY);
        f.addAction(UsbManager.ACTION_USB_DEVICE_ATTACHED);
        f.addAction(UsbManager.ACTION_USB_DEVICE_DETACHED);
        Compat.register(c, new BroadcastReceiver() {
            @Override public void onReceive(Context x, Intent i) {
                if (REPLY.equals(i.getAction())) {
                    synchronized (lock) { reply = i.getBooleanExtra(UsbManager.EXTRA_PERMISSION_GRANTED, false); lock.notifyAll(); }
                } else changed.run(UsbManager.ACTION_USB_DEVICE_ATTACHED.equals(i.getAction()));
            }
        }, f);
    }

    boolean supported() { return usb != null && c.getPackageManager().hasSystemFeature("android.hardware.usb.host"); }

    Found find() {
        if (usb == null) return null;
        for (UsbDevice d : usb.getDeviceList().values()) {
            for (int i = 0; i < d.getInterfaceCount(); i++) {
                UsbInterface f = d.getInterface(i);
                // Qualcomm's emergency download mode: one interface with a pipe in and a pipe out.
                if (d.getVendorId() == 0x05c6 && d.getProductId() == 0x9008) {
                    if (f.getEndpointCount() < 2) continue;
                    Found r = new Found();
                    r.device = d;
                    r.iface = f;
                    r.protocol = EDL;
                    return r;
                }
                if (f.getInterfaceClass() != 255 || f.getInterfaceSubclass() != 66) continue;
                if (f.getInterfaceProtocol() != ADB && f.getInterfaceProtocol() != FASTBOOT) continue;
                Found r = new Found();
                r.device = d;
                r.iface = f;
                r.protocol = f.getInterfaceProtocol();
                return r;
            }
        }
        return null;
    }

    /** A phone is plugged in, whether or not its USB debugging is on. */
    boolean anyDevice() { return usb != null && !usb.getDeviceList().isEmpty(); }

    /** Non-sensitive USB descriptor details for cable/mode troubleshooting. */
    org.json.JSONObject diag() throws org.json.JSONException {
        org.json.JSONObject r = new org.json.JSONObject().put("host", supported()).put("count", usb == null ? 0 : usb.getDeviceList().size());
        if (usb == null || usb.getDeviceList().isEmpty()) return r;
        org.json.JSONArray list = new org.json.JSONArray();
        for (UsbDevice d : usb.getDeviceList().values()) {
            String prod = "";
            try { prod = d.getProductName() == null ? "" : d.getProductName(); } catch (Exception ignored) { }
            list.put(new org.json.JSONObject()
                .put("vid", String.format("%04x", d.getVendorId()))
                .put("pid", String.format("%04x", d.getProductId()))
                .put("product", prod)
                .put("interfaces", d.getInterfaceCount()));
        }
        return r.put("devices", list);
    }

    boolean allowed(Found f) { return usb.hasPermission(f.device); }

    UsbPipe open(Found f) throws IOException {
        if (!usb.hasPermission(f.device)) {
            synchronized (lock) {
                reply = null;
                usb.requestPermission(f.device, Compat.reply(c, REPLY, 1));
                long end = System.currentTimeMillis() + 60000;
                // Android's own "open with" window may give the permission too, without telling this one.
                while (reply == null && !usb.hasPermission(f.device)) {
                    long left = end - System.currentTimeMillis();
                    if (left <= 0) break;
                    try { lock.wait(Math.min(left, 400)); } catch (InterruptedException e) { break; }
                }
            }
            if (!usb.hasPermission(f.device)) throw new Fail("E_USB_DENIED");
        }
        UsbEndpoint in = null, out = null;
        for (int i = 0; i < f.iface.getEndpointCount(); i++) {
            UsbEndpoint e = f.iface.getEndpoint(i);
            if (e.getType() != UsbConstants.USB_ENDPOINT_XFER_BULK) continue;
            if (e.getDirection() == UsbConstants.USB_DIR_IN) in = e; else out = e;
        }
        UsbDeviceConnection con = usb.openDevice(f.device);
        if (con == null || in == null || out == null || !con.claimInterface(f.iface, true)) {
            if (con != null) con.close();
            throw new Fail("E_USB_BUSY");
        }
        return new Pipe(con, f.name(), f.iface, in, out);
    }

    private final class Pipe implements UsbPipe {
        private static final int STEP = 16384;
        private final UsbDeviceConnection con;
        private final UsbInterface iface;
        private final UsbEndpoint in, out;
        private final String name;
        private volatile boolean open = true;

        Pipe(UsbDeviceConnection con, String name, UsbInterface iface, UsbEndpoint in, UsbEndpoint out) {
            this.con = con; this.name = name; this.iface = iface; this.in = in; this.out = out;
        }

        @Override public int read(byte[] b, int off, int len, int timeoutMs) {
            if (!open) return -1;
            return con.bulkTransfer(in, b, off, Math.min(len, STEP), timeoutMs);
        }

        @Override public void write(byte[] b, int off, int len, int timeoutMs) throws IOException {
            if (len == 0) { con.bulkTransfer(out, b, 0, 0, timeoutMs); return; }
            while (len > 0) {
                if (!open) throw new Fail("E_USB_GONE");
                int n = con.bulkTransfer(out, b, off, Math.min(len, STEP), timeoutMs);
                if (n <= 0) throw new Fail("E_USB_GONE");
                off += n;
                len -= n;
            }
        }

        @Override public int maxPacket() { return out.getMaxPacketSize(); }

        @Override public boolean open() { return open && usb.getDeviceList().containsKey(name); }

        @Override public void close() {
            if (!open) return;
            open = false;
            try { con.releaseInterface(iface); } catch (Exception ignored) { }
            con.close();
        }
    }
}
