package moe.shizuku.api;

import android.os.IBinder;
import android.os.Parcel;
import android.os.Parcelable;

/** The parcel Shizuku delivers its binder in. The class name must stay as it is. From Shizuku-API, MIT. */
public class BinderContainer implements Parcelable {
    public IBinder binder;

    public BinderContainer(IBinder binder) { this.binder = binder; }
    protected BinderContainer(Parcel in) { this.binder = in.readStrongBinder(); }

    @Override public int describeContents() { return 0; }
    @Override public void writeToParcel(Parcel dest, int flags) { dest.writeStrongBinder(binder); }

    public static final Creator<BinderContainer> CREATOR = new Creator<BinderContainer>() {
        @Override public BinderContainer createFromParcel(Parcel p) { return new BinderContainer(p); }
        @Override public BinderContainer[] newArray(int n) { return new BinderContainer[n]; }
    };
}
