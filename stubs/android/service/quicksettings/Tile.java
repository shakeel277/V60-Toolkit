package android.service.quicksettings;

// Android 7.0+ platform API signatures only. These stubs are never packaged.
public class Tile {
    public static final int STATE_UNAVAILABLE = 0;
    public static final int STATE_INACTIVE = 1;
    public static final int STATE_ACTIVE = 2;
    public void setLabel(CharSequence label) {}
    public void setContentDescription(CharSequence description) {}
    public void setState(int state) {}
    public void updateTile() {}
}
