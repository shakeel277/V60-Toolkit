package android.service.quicksettings;
import android.app.Service;
import android.content.Intent;
import android.os.IBinder;

// Android 7.0+ platform API signatures only; the real system service is used on-device.
public abstract class TileService extends Service {
    @Override public IBinder onBind(Intent intent) { return null; }
    public Tile getQsTile() { return null; }
    public void onStartListening() {}
    public void onClick() {}
    public void startActivityAndCollapse(Intent intent) {}
}
