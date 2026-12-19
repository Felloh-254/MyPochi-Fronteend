package ke.mypochi.app.sms;

import android.Manifest;
import android.content.ContentResolver;
import android.database.Cursor;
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
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;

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
        new SimLines(getContext()).clearAll();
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
            String where = InboxLines.MPESA_WHERE + " AND " + Telephony.Sms.DATE + " >= ? AND " + Telephony.Sms.DATE + " <= ?";
            String[] args = {"MPESA", "M-PESA", "Mpesa", String.valueOf(from), String.valueOf(to)};
            SmsQueueDb db = SmsQueueDb.get(getContext());
            SimLines lines = new SimLines(getContext());
            try (Cursor c = InboxLines.query(cr, where, args, Telephony.Sms.DATE + " ASC")) {
                if (c != null) {
                    while (c.moveToNext()) {
                        if (!MpesaSender.isMpesa(c.getString(0))) continue;
                        found++;
                        int subId = InboxLines.subId(c);
                        lines.markSeen(subId);
                        if (db.enqueue(c.getString(1), c.getLong(2), subId)) queued++;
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

    /**
     * The SIM lines M-Pesa messages arrive on, for choosing an account per
     * line. Each line carries its latest message so the user can tell them
     * apart; the text is shown on this phone only and never sent.
     */
    @PluginMethod
    public void lines(PluginCall call) {
        getBridge().execute(() -> {
            SimLines lines = new SimLines(getContext());
            Map<Integer, Integer> queued = SmsQueueDb.get(getContext()).queuedByLine();
            Map<Integer, Long> choices = lines.choices();
            Map<Integer, InboxLines.Line> inbox = getPermissionState("sms") == PermissionState.GRANTED
                    ? InboxLines.recent(getContext(), 500)
                    : new TreeMap<>();

            Set<Integer> ids = new TreeSet<>(lines.seen());
            ids.addAll(choices.keySet());
            ids.addAll(queued.keySet());
            ids.addAll(inbox.keySet());

            JSArray out = new JSArray();
            int n = 0;
            for (int subId : ids) {
                n++;
                int slot = SimLines.slot(subId);
                JSObject o = new JSObject();
                o.put("subId", subId);
                o.put("slot", slot);
                String label;
                if (slot >= 0) label = "SIM " + (slot + 1);
                else if (subId < 0) label = "SIM not reported";
                else if (SimLines.slotsKnown()) label = "SIM no longer in this phone";
                else label = "Line " + n;
                o.put("label", label);
                // The SIM's own number, where the phone knows it, so the app
                // can link the line to the M-Pesa account with that number.
                String number = SimLines.phoneNumber(getContext(), subId);
                if (number != null) o.put("number", number);
                Long choice = choices.get(subId);
                o.put("choice", choice == null ? "unset" : choice == SimLines.IGNORE ? "ignore" : "account");
                o.put("accountId", choice != null && choice > 0 ? choice : null);
                long route = lines.route(subId);
                Integer q = queued.get(subId);
                o.put("queued", q == null ? 0 : q);
                o.put("held", route == SimLines.HOLD && q != null ? q : 0);
                InboxLines.Line l = inbox.get(subId);
                if (l != null) {
                    o.put("recent", l.count);
                    o.put("sample", l.sample);
                    o.put("sampleAt", l.sampleAt);
                }
                out.put(o);
            }
            JSObject res = new JSObject();
            res.put("multi", lines.multi());
            res.put("lines", out);
            call.resolve(res);
        });
    }

    /**
     * Sets where one SIM line's messages go: {subId, accountId} posts to that
     * account, {subId, ignore: true} drops them on the phone, and
     * {subId} alone clears the choice.
     */
    @PluginMethod
    public void chooseLine(PluginCall call) {
        Integer subId = call.getInt("subId");
        if (subId == null || subId < SimLines.UNKNOWN) {
            call.reject("subId is required");
            return;
        }
        // Not call.getLong: org.json parses a small number like 5 as an
        // Integer, and getLong then returns null, which cleared the choice
        // instead of saving it.
        Long accountId = call.getData().has("accountId") && !call.getData().isNull("accountId")
                ? call.getData().optLong("accountId", 0)
                : null;
        boolean ignore = Boolean.TRUE.equals(call.getBoolean("ignore", false));
        if (!ignore && accountId != null && accountId <= 0) {
            call.reject("accountId must be positive");
            return;
        }
        new SimLines(getContext()).choose(subId, ignore ? Long.valueOf(SimLines.IGNORE) : accountId);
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
        SimLines lines = new SimLines(getContext());
        int held = 0;
        for (Map.Entry<Integer, Integer> e : db.queuedByLine().entrySet()) {
            if (lines.route(e.getKey()) == SimLines.HOLD) held += e.getValue();
        }
        o.put("held", held);
        o.put("multiLine", lines.multi());
        o.put("review", db.count("review"));
        o.put("lastSyncAt", cfg.lastSyncAt());
        o.put("lastError", cfg.lastError());
        o.put("backfillFrom", cfg.lastBackfillFrom());
        return o;
    }
}
