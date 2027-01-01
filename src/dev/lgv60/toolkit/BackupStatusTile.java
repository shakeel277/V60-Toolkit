package dev.lgv60.toolkit;

/** A second user-added action tile with recorded backup coverage and age. */
public class BackupStatusTile extends DeviceStatusTile {
    @Override protected boolean backupOnly() { return true; }
}
