package ke.mypochi.app.sms;

import android.content.Context;

import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;

/**
 * Uploads queued M-Pesa SMS to the backend in batches using the device token.
 * Synced messages are deleted from the phone's queue; messages the server
 * cannot read yet move to the on-device review list.
 */
public class SyncWorker extends Worker {
    // Small batches finish well inside the read timeout on a slow connection.
    private static final int BATCH = 25;
    // Sends after which a message the server can't save is set aside.
    private static final int MAX_ATTEMPTS = 8;

    public SyncWorker(@NonNull Context ctx, @NonNull WorkerParameters params) {
        super(ctx, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        SyncConfig cfg = new SyncConfig(getApplicationContext());
        if (!cfg.isConfigured()) return Result.success();
        SmsQueueDb db = SmsQueueDb.get(getApplicationContext());

        db.retryStaleReview();
        for (int round = 0; round < 80; round++) { // at most 2,000 messages per run
            List<SmsQueueDb.Item> batch = db.nextBatch(BATCH);
            if (batch.isEmpty()) break;
            try {
                int status = upload(cfg, db, batch);
                if (status == 401) {
                    cfg.setTokenRejected();
                    cfg.setError("This phone was disconnected. Connect it again in the app.");
                    return Result.failure();
                }
                if (status != 200) {
                    cfg.setError(status == 400
                            ? "The server could not record these messages. Open the app's M-Pesa inbox for details."
                            : "Server error " + status + "; will retry.");
                    return Result.retry();
                }
                if (retryLater) {
                    cfg.setError("Some messages could not be saved yet; will retry.");
                    return Result.retry();
                }
            } catch (Exception e) {
                cfg.setError("Offline or server unreachable; will retry.");
                return Result.retry();
            }
        }
        cfg.markSynced();
        return Result.success();
    }

    /** Set when the server understood a message but could not save it. */
    private boolean retryLater;

    private int upload(SyncConfig cfg, SmsQueueDb db, List<SmsQueueDb.Item> batch) throws Exception {
        SimpleDateFormat iso = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US);
        iso.setTimeZone(TimeZone.getTimeZone("UTC"));

        JSONArray messages = new JSONArray();
        for (SmsQueueDb.Item it : batch) {
            messages.put(new JSONObject()
                    .put("sender", "MPESA")
                    .put("body", it.body)
                    .put("received_at", iso.format(new Date(it.receivedAt))));
        }
        byte[] payload = new JSONObject().put("messages", messages).toString().getBytes(StandardCharsets.UTF_8);

        HttpURLConnection conn = (HttpURLConnection) new URL(cfg.apiUrl() + "/api/device/mpesa/messages").openConnection();
        try {
            conn.setRequestMethod("POST");
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(120000);
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setRequestProperty("Authorization", "Device " + cfg.token());
            try (OutputStream os = conn.getOutputStream()) {
                os.write(payload);
            }
            int status = conn.getResponseCode();
            if (status != 200) return status;

            JSONObject resp = new JSONObject(read(conn.getInputStream()));
            JSONArray results = resp.optJSONArray("results");
            for (int i = 0; i < batch.size(); i++) {
                JSONObject r = results != null ? results.optJSONObject(i) : null;
                String st = r != null ? r.optString("status") : "";
                if (r != null && r.optBoolean("retryable") && db.addAttempt(batch.get(i).id) < MAX_ATTEMPTS) {
                    retryLater = true; // stays queued
                } else if ("unparseable".equals(st)) {
                    db.moveToReview(batch.get(i), r.optString("detail"));
                } else {
                    // posted, duplicate, review, waiting, reversed, ignored, rejected:
                    // the server now owns it (or it was not a transaction).
                    db.delete(batch.get(i).id);
                }
            }
            return 200;
        } finally {
            conn.disconnect();
        }
    }

    private static String read(InputStream in) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        return out.toString("UTF-8");
    }
}
