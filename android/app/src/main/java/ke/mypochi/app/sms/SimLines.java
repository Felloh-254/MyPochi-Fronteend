package ke.mypochi.app.sms;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.telephony.SubscriptionManager;
import android.telephony.TelephonyManager;

import org.json.JSONObject;

import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

/**
 * Dual-SIM support: which M-Pesa account each SIM line posts to.
 *
 * A line is identified by Android's subscription id, which stays the same for
 * a SIM card even if it moves to the other slot. Messages whose SIM Android
 * did not report use {@link #UNKNOWN}.
 *
 * While the phone has only ever shown one line, everything goes to the
 * account chosen when the phone was connected, exactly as before. Once a
 * second line appears, messages from a line without a choice wait on the
 * phone ({@link #HOLD}) instead of being posted to a guessed account.
 */
public final class SimLines {
    /** The SIM was not reported for this message. */
    public static final int UNKNOWN = -1;

    /** Routes: an account id (> 0), or one of these. */
    public static final long DEFAULT = 0;  // the account chosen when the phone was connected
    public static final long IGNORE = -1;  // drop on the phone, never sent
    public static final long HOLD = -2;    // keep on the phone until the user chooses

    private static final String PREFS = "mpesa_lines";
    private final SharedPreferences prefs;

    public SimLines(Context ctx) {
        prefs = ctx.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** The SIM an incoming SMS broadcast arrived on, or UNKNOWN. */
    public static int fromIntent(Intent intent) {
        int sub = intent.getIntExtra("android.telephony.extra.SUBSCRIPTION_INDEX", UNKNOWN); // API 30+
        if (sub < 0) sub = intent.getIntExtra("subscription", UNKNOWN); // older Android
        return sub < 0 ? UNKNOWN : sub;
    }

    /** Zero-based slot the SIM is in now; -1 if removed, unknown, or Android < 10. */
    public static int slot(int subId) {
        if (subId < 0 || Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return -1;
        try {
            int s = SubscriptionManager.getSlotIndex(subId);
            return s >= 0 ? s : -1;
        } catch (Exception e) {
            return -1;
        }
    }

    /**
     * The phone number of a SIM, or null if the phone doesn't know it. Many
     * SIMs don't store their own number, so this is often null. Uses the
     * READ_SMS permission the app already has (getLine1Number accepts it),
     * and on Android 13+ also asks SubscriptionManager, which can read the
     * number from the network when READ_PHONE_NUMBERS was granted.
     */
    @SuppressLint({"MissingPermission", "HardwareIds"}) // failures are caught
    public static String phoneNumber(Context ctx, int subId) {
        if (subId < 0) return null;
        String n = null;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            try {
                SubscriptionManager sm = ctx.getSystemService(SubscriptionManager.class);
                if (sm != null) n = sm.getPhoneNumber(subId);
            } catch (Exception ignored) {
                // no READ_PHONE_NUMBERS: try the older call below
            }
        }
        if (n == null || n.trim().isEmpty()) {
            try {
                TelephonyManager tm = ctx.getSystemService(TelephonyManager.class);
                if (tm != null) n = tm.createForSubscriptionId(subId).getLine1Number();
            } catch (Exception ignored) {
                // not allowed or not available on this phone
            }
        }
        return n == null || n.trim().isEmpty() ? null : n.trim();
    }

    /** Whether slot() can tell a removed SIM from an unknown one. */
    public static boolean slotsKnown() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q;
    }

    public synchronized void markSeen(int subId) {
        if (subId < 0) return;
        Set<Integer> seen = seen();
        if (seen.add(subId)) prefs.edit().putString("seen", join(seen)).apply();
    }

    public synchronized Set<Integer> seen() {
        Set<Integer> out = new TreeSet<>();
        for (String s : prefs.getString("seen", "").split(",")) {
            try {
                if (!s.isEmpty()) out.add(Integer.parseInt(s));
            } catch (NumberFormatException ignored) {
                // skip a damaged entry
            }
        }
        return out;
    }

    /** subId → account id, or IGNORE. Lines without a choice are absent. */
    public synchronized Map<Integer, Long> choices() {
        Map<Integer, Long> out = new LinkedHashMap<>();
        try {
            JSONObject o = new JSONObject(prefs.getString("choices", "{}"));
            Iterator<String> keys = o.keys();
            while (keys.hasNext()) {
                String k = keys.next();
                out.put(Integer.parseInt(k), o.getLong(k));
            }
        } catch (Exception ignored) {
            // treat damaged settings as no choices
        }
        return out;
    }

    /** accountId > 0 posts the line there, IGNORE drops it, null clears the choice. */
    public synchronized void choose(int subId, Long accountId) {
        Map<Integer, Long> c = choices();
        if (accountId == null) c.remove(subId);
        else c.put(subId, accountId);
        JSONObject o = new JSONObject();
        try {
            for (Map.Entry<Integer, Long> e : c.entrySet()) o.put(String.valueOf(e.getKey()), (long) e.getValue());
        } catch (Exception ignored) {
            // keys and values are plain numbers
        }
        prefs.edit().putString("choices", o.toString()).apply();
    }

    /** More than one SIM line has been seen or set up on this phone. */
    public synchronized boolean multi() {
        Set<Integer> lines = seen();
        for (int k : choices().keySet()) if (k >= 0) lines.add(k);
        return lines.size() > 1;
    }

    /** Where messages from this line go now. */
    public synchronized long route(int subId) {
        Long chosen = choices().get(subId);
        if (chosen != null && (chosen > 0 || chosen == IGNORE)) return chosen;
        return multi() ? HOLD : DEFAULT;
    }

    public synchronized void clearAll() {
        prefs.edit().clear().apply();
    }

    private static String join(Set<Integer> s) {
        StringBuilder b = new StringBuilder();
        for (int x : s) {
            if (b.length() > 0) b.append(',');
            b.append(x);
        }
        return b.toString();
    }
}
