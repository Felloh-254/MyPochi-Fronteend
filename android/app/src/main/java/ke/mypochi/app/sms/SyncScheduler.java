package ke.mypochi.app.sms;

import android.content.Context;

import androidx.work.BackoffPolicy;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;

import java.util.concurrent.TimeUnit;

/** Schedules uploads only when the phone is online; retries with backoff. */
public final class SyncScheduler {
    private static final String ONCE = "mpesa-sync";
    private static final String PERIODIC = "mpesa-sync-periodic";

    private SyncScheduler() {}

    private static Constraints online() {
        return new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
    }

    public static void syncSoon(Context ctx) {
        OneTimeWorkRequest req = new OneTimeWorkRequest.Builder(SyncWorker.class)
                .setConstraints(online())
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
                .build();
        // Appending means a message that arrives during a running sync is
        // picked up by a follow-up run rather than waiting for the periodic one.
        WorkManager.getInstance(ctx).enqueueUniqueWork(ONCE, ExistingWorkPolicy.APPEND_OR_REPLACE, req);
    }

    /** Drops any run waiting out a retry delay and starts a fresh one. */
    public static void restartSync(Context ctx) {
        WorkManager.getInstance(ctx).cancelUniqueWork(ONCE);
        syncSoon(ctx);
    }

    /** Safety net: catches anything left in the queue (e.g. after a reboot). */
    public static void schedulePeriodic(Context ctx) {
        PeriodicWorkRequest req = new PeriodicWorkRequest.Builder(SyncWorker.class, 6, TimeUnit.HOURS)
                .setConstraints(online())
                .build();
        WorkManager.getInstance(ctx).enqueueUniquePeriodicWork(PERIODIC, ExistingPeriodicWorkPolicy.KEEP, req);
    }

    public static void cancelAll(Context ctx) {
        WorkManager.getInstance(ctx).cancelUniqueWork(ONCE);
        WorkManager.getInstance(ctx).cancelUniqueWork(PERIODIC);
    }
}
