package dev.lgv60.toolkit;

import android.content.Context;
import android.graphics.Point;
import android.hardware.display.DisplayManager;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.view.Display;

import org.json.JSONArray;
import org.json.JSONObject;

/** Read-only Android public-API inventory. It neither changes display nor audio routing. */
final class HardwareLab {
    private HardwareLab() {}

    static JSONObject snapshot(Context c) throws Exception {
        JSONObject result = new JSONObject();
        JSONArray displays = new JSONArray();
        boolean displayAvailable = false;
        try {
            DisplayManager manager = (DisplayManager) c.getSystemService(Context.DISPLAY_SERVICE);
            if (manager != null) {
                for (Display d : manager.getDisplays()) {
                    Point size = new Point();
                    d.getRealSize(size);
                    displays.put(new JSONObject()
                        .put("id", d.getDisplayId())
                        .put("primary", d.getDisplayId() == Display.DEFAULT_DISPLAY)
                        .put("name", d.getName())
                        .put("width", size.x)
                        .put("height", size.y)
                        .put("refreshHz", Math.round(d.getRefreshRate()))
                        .put("on", d.getState() == Display.STATE_ON)
                        .put("presentation", (d.getFlags() & Display.FLAG_PRESENTATION) != 0));
                }
                displayAvailable = true;
            }
        } catch (RuntimeException ignored) { /* Some ROMs restrict external display discovery. */ }
        result.put("displayAvailable", displayAvailable).put("displays", displays);

        JSONArray outputs = new JSONArray();
        boolean audioAvailable = false;
        int volume = -1, maxVolume = -1;
        try {
            AudioManager audio = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
            if (audio != null) {
                volume = audio.getStreamVolume(AudioManager.STREAM_MUSIC);
                maxVolume = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
                for (AudioDeviceInfo device : audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
                    int type = device.getType();
                    outputs.put(new JSONObject()
                        .put("type", audioType(type))
                        .put("wired", type == AudioDeviceInfo.TYPE_WIRED_HEADSET || type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES)
                        .put("label", String.valueOf(device.getProductName())));
                }
                audioAvailable = true;
            }
        } catch (RuntimeException ignored) { /* Do not guess device routes on restricted ROMs. */ }
        return result.put("audioAvailable", audioAvailable).put("audioOutputs", outputs)
            .put("volume", volume).put("maxVolume", maxVolume);
    }

    private static String audioType(int type) {
        switch (type) {
            case AudioDeviceInfo.TYPE_BUILTIN_EARPIECE: return "earpiece";
            case AudioDeviceInfo.TYPE_BUILTIN_SPEAKER: return "speaker";
            case AudioDeviceInfo.TYPE_WIRED_HEADSET: return "wiredHeadset";
            case AudioDeviceInfo.TYPE_WIRED_HEADPHONES: return "wiredHeadphones";
            case AudioDeviceInfo.TYPE_BLUETOOTH_SCO: return "bluetooth";
            case AudioDeviceInfo.TYPE_BLUETOOTH_A2DP: return "bluetooth";
            case AudioDeviceInfo.TYPE_HDMI: return "hdmi";
            case AudioDeviceInfo.TYPE_HDMI_ARC: return "hdmi";
            case AudioDeviceInfo.TYPE_USB_DEVICE: return "usb";
            case AudioDeviceInfo.TYPE_USB_ACCESSORY: return "usb";
            case 22: return "usb"; // TYPE_USB_HEADSET, API 26; compile target is API 23.
            default: return "other";
        }
    }
}
