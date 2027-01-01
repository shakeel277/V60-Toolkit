package dev.lgv60.toolkit;

import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;
import android.util.Log;

/** User-added Quick Settings tile: reads status only; tapping opens Toolkit. */
public class DeviceStatusTile extends TileService {
    protected boolean backupOnly() { return false; }

    @Override public void onStartListening() {
        super.onStartListening();
        try {
            Tile tile = getQsTile();
            if (tile == null) return;
            StatusSnapshot s = StatusSnapshot.read(this);
            String label = backupOnly() ? "V60 " + (s.ur ? "Backup " : "Backup ") + s.backupShort() :
                "V60 " + (s.battery < 0 ? (s.ur ? "Status" : "Status") : s.battery + "%");
            String subtitle = backupOnly() ? s.lastText() : s.storageText();
            tile.setLabel(label);
            // API 29+ subtitle. It is optional; old tiles still have label and accessibility text.
            try { Tile.class.getMethod("setSubtitle", CharSequence.class).invoke(tile, subtitle); }
            catch (Exception ignored) { }
            tile.setContentDescription(label + " · " + subtitle + " · " + (s.ur ? "Toolkit kholein" : "Open Toolkit"));
            tile.setState(Tile.STATE_INACTIVE); // Action tile, not a toggle or a purported enabled state.
            tile.updateTile();
        } catch (RuntimeException ignored) { }
    }

    @Override public void onClick() {
        super.onClick();
        Intent intent = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                // On API 34 with target 34 the Intent overload is no longer supported.
                PendingIntent pending = PendingIntent.getActivity(this, backupOnly() ? 82 : 81, intent,
                    Compat.IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
                TileService.class.getMethod("startActivityAndCollapse", PendingIntent.class).invoke(this, pending);
            } else {
                startActivityAndCollapse(intent);
            }
        } catch (Exception e) {
            // Do not attempt a background launch or perform any other operation.
            Log.w("V60Toolkit", "Quick Settings could not open Toolkit", e);
        }
    }
}
