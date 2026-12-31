package dev.lgv60.toolkit;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import org.json.JSONObject;

/** Two things Android starts by itself, only when the user switched them on: the regular backup, and a look for news. */
public class AutoJobs extends JobService {
    static final int BACKUP = 61, NEWS = 62;

    static void plan(Context c, JSONObject auto, boolean news) {
        JobScheduler s = (JobScheduler) c.getSystemService(JOB_SCHEDULER_SERVICE);
        ComponentName me = new ComponentName(c, AutoJobs.class);
        if (auto != null && auto.optBoolean("on")) {
            long every = Math.max(1, auto.optInt("days", 7)) * 86400000L;
            JobInfo j = new JobInfo.Builder(BACKUP, me).setPeriodic(every).setRequiresCharging(auto.optBoolean("charging", true)).setPersisted(true).build();
            if (!same(s, j)) s.schedule(j);
        } else s.cancel(BACKUP);
        if (news) {
            JobInfo j = new JobInfo.Builder(NEWS, me).setPeriodic(6 * 3600000L).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).build();
            if (!same(s, j)) s.schedule(j);
        } else s.cancel(NEWS);
    }

    /** Planning a job again would start its waiting time from zero. */
    private static boolean same(JobScheduler s, JobInfo j) {
        for (JobInfo o : s.getAllPendingJobs()) if (o.getId() == j.getId()) return o.getIntervalMillis() == j.getIntervalMillis() && o.isRequireCharging() == j.isRequireCharging();
        return false;
    }

    @Override public boolean onStartJob(final JobParameters p) {
        final Engine e = Engine.get(this);
        new Thread("auto") {
            @Override public void run() {
                boolean again = false;
                try { if (p.getJobId() == BACKUP) again = !e.autoBackup(false); else e.lookForNews(); }
                catch (Throwable t) { android.util.Log.w("V60Toolkit", "auto", t); }
                jobFinished(p, again);
            }
        }.start();
        return true;
    }

    /** Android wants the time back, for example because the charger was pulled. */
    @Override public boolean onStopJob(JobParameters p) {
        if (p.getJobId() == BACKUP) Engine.stopAuto();
        return true;
    }
}
