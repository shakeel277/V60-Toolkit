package dev.lgv60.toolkit.core;

/** One running task. The interface listens to its events and may cancel it while that is still safe. */
public abstract class Job {
    private volatile boolean cancelled;
    private volatile boolean locked;

    /** code is an event name; data is alternating keys and values. */
    public abstract void emit(String code, Object... data);

    /** Asks the job to stop. Returns false while a partition is being written, because stopping there breaks it. */
    public boolean cancel() {
        if (locked) return false;
        cancelled = true;
        return true;
    }

    public void check() throws Fail { if (cancelled && !locked) throw new Fail("E_CANCELLED"); }

    void lock(boolean on) { locked = on; emit("lock", "on", on); }
}
