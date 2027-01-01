package dev.lgv60.toolkit;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.os.IBinder;
import android.os.Parcel;
import android.os.ParcelFileDescriptor;
import android.os.RemoteException;
import dev.lgv60.toolkit.core.Fail;
import dev.lgv60.toolkit.core.Shell;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import moe.shizuku.api.BinderContainer;
import moe.shizuku.server.IRemoteProcess;
import moe.shizuku.server.IShizukuApplication;
import moe.shizuku.server.IShizukuService;

/** A small Shizuku client, written from the Shizuku-API sources (MIT). Shizuku calls this provider to hand over its binder. */
public class ShizukuLink extends ContentProvider {
    private static final String TOKEN = "moe.shizuku.server.IShizukuService";
    private static final String EXTRA = "moe.shizuku.privileged.api.intent.extra.BINDER";
    private static volatile IShizukuService service;
    private static volatile boolean granted;
    private static volatile int uid = -1;
    static volatile Runnable onChange;

    private static final IShizukuApplication.Stub APP = new IShizukuApplication.Stub() {
        @Override public void bindApplication(Bundle data) {
            uid = data.getInt("shizuku:attach-reply-uid", -1);
            granted = data.getBoolean("shizuku:attach-reply-permission-granted", false);
            changed();
        }
        @Override public void dispatchRequestPermissionResult(int code, Bundle data) {
            granted = data.getBoolean("shizuku:request-permission-reply-allowed", false);
            changed();
        }
        @Override public void showPermissionConfirmation(int a, int b, String c, int d) { }
    };

    private static void changed() { Runnable r = onChange; if (r != null) r.run(); }

    static boolean installed(Context c) {
        try { c.getPackageManager().getPackageInfo("moe.shizuku.privileged.api", 0); return true; } catch (PackageManager.NameNotFoundException e) { return false; }
    }

    static boolean running() { IShizukuService s = service; return s != null && s.asBinder().pingBinder(); }

    static boolean allowed() {
        if (!running()) return false;
        if (granted) return true;
        try { granted = service.checkSelfPermission(); } catch (Exception e) { return false; }
        return granted;
    }

    /** 0 when Shizuku was started with root, 2000 when it was started over ADB. */
    static int uid() {
        if (!running()) return -1;
        if (uid < 0) try { uid = service.getUid(); } catch (Exception ignored) { }
        return uid;
    }

    static void ask() throws IOException {
        if (!running()) throw new Fail("E_SHIZUKU_OFF");
        try { service.requestPermission(60); } catch (Exception e) { throw new Fail("E_SHIZUKU_OFF"); }
    }

    static Shell shell(final Context c) {
        return new Shell() {
            @Override public Proc start(String cmd) throws IOException {
                if (!allowed()) throw new Fail("E_SHIZUKU_OFF");
                final IRemoteProcess p;
                final ParcelFileDescriptor out;
                try {
                    p = service.newProcess(new String[] {"sh", "-c", cmd}, null, null);
                    out = p.getInputStream();
                } catch (Exception e) { throw new Fail("E_SHIZUKU_OFF"); }
                final InputStream in = new ParcelFileDescriptor.AutoCloseInputStream(out);
                return new Proc() {
                    private OutputStream os;
                    @Override public InputStream out() { return in; }
                    @Override public OutputStream in() throws IOException {
                        if (os == null) try { os = new ParcelFileDescriptor.AutoCloseOutputStream(p.getOutputStream()); } catch (RemoteException e) { throw new Fail("E_SHIZUKU_OFF"); }
                        return os;
                    }
                    @Override public void kill() {
                        dev.lgv60.toolkit.core.Io.close(in);
                        dev.lgv60.toolkit.core.Io.close(os);
                        try { p.destroy(); } catch (Exception ignored) { }
                    }
                };
            }
            @Override public void put(InputStream src, long size, String path, Progress pr) throws IOException { LocalPut.put(this, src, size, path, pr); }
            @Override public boolean isRoot() { return uid() == 0; }
            @Override public String toString() { return "Shizuku " + uid(); }
        };
    }

    @Override public boolean onCreate() { return true; }

    @Override public Bundle call(String method, String arg, Bundle extras) {
        if (extras == null) return null;
        extras.setClassLoader(BinderContainer.class.getClassLoader());
        Bundle reply = new Bundle();
        if ("sendBinder".equals(method) && !running()) {
            BinderContainer box = extras.getParcelable(EXTRA);
            if (box != null && box.binder != null) attach(box.binder);
        }
        return reply;
    }

    private void attach(IBinder b) {
        granted = false;
        uid = -1;
        service = IShizukuService.Stub.asInterface(b);
        try {
            b.linkToDeath(new IBinder.DeathRecipient() { @Override public void binderDied() { service = null; granted = false; uid = -1; changed(); } }, 0);
        } catch (RemoteException e) { service = null; return; }
        String pkg = getContext().getPackageName();
        try {
            Bundle args = new Bundle();
            args.putInt("shizuku:attach-api-version", 13);
            args.putString("shizuku:attach-package-name", pkg);
            if (!hello(b, 18, args, null)) hello(b, 14, null, pkg);
        } catch (Exception e) {
            android.util.Log.w("V60Toolkit", "Shizuku attach", e);
        }
        changed();
    }

    private static boolean hello(IBinder b, int code, Bundle args, String pkg) throws RemoteException {
        Parcel d = Parcel.obtain(), r = Parcel.obtain();
        try {
            d.writeInterfaceToken(TOKEN);
            d.writeStrongBinder(APP.asBinder());
            if (args != null) { d.writeInt(1); args.writeToParcel(d, 0); } else d.writeString(pkg);
            boolean ok = b.transact(code, d, r, 0);
            r.readException();
            return ok;
        } finally { r.recycle(); d.recycle(); }
    }

    @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) { return null; }
    @Override public String getType(Uri u) { return null; }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
