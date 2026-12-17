package ke.mypochi.app.sms;

import android.Manifest;
import android.content.ContentResolver;
import android.database.Cursor;
import android.net.Uri;
import android.provider.Telephony;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.List;

/**
 * Bridge between the web app and the native M-Pesa SMS capture.
 *
 * Privacy: the inbox query asks Android only for messages whose sender looks
 * like M-Pesa, and each row is checked again with MpesaSender.isMpesa before
 * anything is queued. Other messages are never read into the app.
 */
@CapacitorPlugin(
        name = "MpesaSms",
        permissions = {
                @Permission(alias = "sms", strings = {Manifest.permission.RECEIVE_SMS, Manifest.permission.READ_SMS})
        }
)
public class MpesaSmsPlugin extends Plugin {

    /** Saves the API URL and device token, then starts background sync. */
    @PluginMethod
    public void configure(PluginCall call) {
        String apiUrl = call.getString("apiUrl", "");
        String token = call.getString("token", "");
        if (apiUrl == null || !apiUrl.startsWith("https://") && !apiUrl.startsWith("http://")) {
            call.reject("apiUrl must be an http(s) URL");
            return;
        }
        if (token == null || !token.startsWith("mpd_")) {
            call.reject("a device token is required");
            return;
        }
        try {
            new SyncConfig(getContext()).save(apiUrl, token);
        } catch (Exception e) {
            call.reject("Could not store the device token securely", e);
            return;
        }
        SyncScheduler.schedulePeriodic(getContext());
        SyncScheduler.syncSoon(getContext());
        call.resolve(statusObject());
    }

    /**
     * Called each time the app opens, so a phone connected under an older
     * backend address follows the one built into this APK. Keeps the token and
     * queue; does nothing if the phone isn't connected.
     */
    @PluginMethod
    public void updateApiUrl(PluginCall call) {
        String apiUrl = call.getString("apiUrl", "");
        if (apiUrl == null || !apiUrl.startsWith("https://") && !apiUrl.startsWith("http://")) {
            call.reject("apiUrl must be an http(s) URL");
            return;
        }
        if (new SyncConfig(getContext()).updateApiUrl(apiUrl)) {
            SyncScheduler.restartSync(getContext());
        }
        call.resolve(statusObject());
    }

    /** Stops syncing and deletes the token and every queued message on this phone. */
    @PluginMethod
    public void disconnect(PluginCall call) {
        SyncScheduler.cancelAll(getContext());
        new SyncConfig(getContext()).clear();
        SmsQueueDb.get(getContext()).clearAll();
        call.resolve(statusObject());
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(statusObject());
    }

    @PluginMethod
    public void syncNow(PluginCall call) {
        SyncScheduler.syncSoon(getContext());
        call.resolve(statusObject());
    }

    /**
     * Reads M-Pesa messages from the inbox between `from` and `to` (epoch ms)
     * and queues them for upload. Needs the READ_SMS permission.
     */
    @PluginMethod
    public void backfill(PluginCall call) {
        if (getPermissionState("sms") != PermissionState.GRANTED) {
            requestPermissionForAlias("sms", call, "backfillAfterPermission");
            return;
        }
        runBackfill(call);
    }

    @PermissionCallback
    private void backfillAfterPermission(PluginCall call) {
        if (getPermissionState("sms") == PermissionState.GRANTED) {
            runBackfill(call);
        } else {
            call.reject("SMS permission was not granted");
        }
    }

    private void runBackfill(PluginCall call) {
        final long from = call.getLong("from", 0L);
        final long to = call.getLong("to", System.currentTimeMillis());
        if (from <= 0 || to < from) {
            call.reject("choose a valid date range");
            return;
        }
        getBridge().execute(() -> {
            int found = 0;
            int queued = 0;
            ContentResolver cr = getContext().getContentResolver();
            Uri inbox = Telephony.Sms.Inbox.CONTENT_URI;
            String[] cols = {Telephony.Sms.ADDRESS, Telephony.Sms.BODY, Telephony.Sms.DATE};
            // The provider filters by sender before any row reaches the app.
            String where = "(" + Telephony.Sms.ADDRESS + " = ? OR " + Telephony.Sms.ADDRESS + " = ? OR "
                    + Telephony.Sms.ADDRESS + " = ?) AND " + Telephony.Sms.DATE + " >= ? AND " + Telephony.Sms.DATE + " <= ?";
            String[] args = {"MPESA", "M-PESA", "Mpesa", String.valueOf(from), String.valueOf(to)};
            SmsQueueDb db = SmsQueueDb.get(getContext());
            try (Cursor c = cr.query(inbox, cols, where, args, Telephony.Sms.DATE + " ASC")) {
                if (c != null) {
                    while (c.moveToNext()) {
                        if (!MpesaSender.isMpesa(c.getString(0))) continue;
                        found++;
                        if (db.enqueue(c.getString(1), c.getLong(2))) queued++;
                    }
                }
            } catch (SecurityException e) {
                call.reject("SMS permission was not granted");
                return;
            } catch (Exception e) {
                call.reject("Could not read M-Pesa messages", e);
                return;
            }
            new SyncConfig(getContext()).setBackfillFrom(from);
            if (queued > 0) SyncScheduler.syncSoon(getContext());
            JSObject res = statusObject();
            res.put("found", found);
            res.put("added", queued);
            call.resolve(res);
        });
    }

    /** Messages the server could not read yet; kept only on this phone. */
    @PluginMethod
    public void listReview(PluginCall call) {
        JSArray items = new JSArray();
        List<SmsQueueDb.Item> list = SmsQueueDb.get(getContext()).listReview();
        for (SmsQueueDb.Item it : list) {
            JSObject o = new JSObject();
            o.put("id", it.id);
            o.put("body", it.body);
            o.put("receivedAt", it.receivedAt);
            o.put("reason", it.reason);
            items.put(o);
        }
        JSObject res = new JSObject();
        res.put("items", items);
        call.resolve(res);
    }

    @PluginMethod
    public void deleteReview(PluginCall call) {
        SmsQueueDb.get(getContext()).deleteReview(call.getLong("id", -1L));
        call.resolve(statusObject());
    }

    /** Re-sends review items, e.g. after the server learned a new format. */
    @PluginMethod
    public void retryReview(PluginCall call) {
        SmsQueueDb db = SmsQueueDb.get(getContext());
        Long id = call.getLong("id");
        if (id != null) {
            db.retryReview(id);
        } else {
            for (SmsQueueDb.Item it : db.listReview()) db.retryReview(it.id);
        }
        SyncScheduler.syncSoon(getContext());
        call.resolve(statusObject());
    }

    private JSObject statusObject() {
        SyncConfig cfg = new SyncConfig(getContext());
        SmsQueueDb db = SmsQueueDb.get(getContext());
        JSObject o = new JSObject();
        o.put("configured", cfg.isConfigured());
        o.put("enabled", cfg.enabled());
        o.put("tokenRejected", cfg.tokenRejected());
        o.put("permission", getPermissionState("sms") == PermissionState.GRANTED ? "granted"
                : getPermissionState("sms") == PermissionState.DENIED ? "denied" : "prompt");
        o.put("queued", db.count("queue"));
        o.put("review", db.count("review"));
        o.put("lastSyncAt", cfg.lastSyncAt());
        o.put("lastError", cfg.lastError());
        o.put("backfillFrom", cfg.lastBackfillFrom());
        return o;
    }
}
