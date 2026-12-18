package ke.mypochi.app.sms;

import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.provider.Telephony;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Reads the SIM line of M-Pesa messages in the phone's inbox. Every query
 * asks Android only for messages whose sender looks like M-Pesa, and rows are
 * checked again with MpesaSender.isMpesa.
 */
public final class InboxLines {
    private InboxLines() {}

    /** Sender filter applied by the SMS provider before any row reaches the app. */
    public static final String MPESA_WHERE = "(" + Telephony.Sms.ADDRESS + " = ? OR "
            + Telephony.Sms.ADDRESS + " = ? OR " + Telephony.Sms.ADDRESS + " = ?)";

    /** One SIM line as seen in the inbox. */
    public static final class Line {
        public int count;
        public String sample;    // latest message, shown only on this phone
        public long sampleAt;
    }

    /**
     * Columns: address, body, date and, where the phone has it, sub_id.
     * Falls back to the first three on phones without a SIM column.
     */
    public static Cursor query(ContentResolver cr, String where, String[] args, String order) {
        String[] base = {Telephony.Sms.ADDRESS, Telephony.Sms.BODY, Telephony.Sms.DATE};
        String[] withSim = {Telephony.Sms.ADDRESS, Telephony.Sms.BODY, Telephony.Sms.DATE, Telephony.Sms.SUBSCRIPTION_ID};
        try {
            return cr.query(Telephony.Sms.Inbox.CONTENT_URI, withSim, where, args, order);
        } catch (SecurityException e) {
            throw e;
        } catch (Exception e) {
            return cr.query(Telephony.Sms.Inbox.CONTENT_URI, base, where, args, order);
        }
    }

    /** The SIM line of the current row, or SimLines.UNKNOWN. */
    public static int subId(Cursor c) {
        if (c.getColumnCount() < 4 || c.isNull(3)) return SimLines.UNKNOWN;
        int sub = c.getInt(3);
        return sub < 0 ? SimLines.UNKNOWN : sub;
    }

    /** SIM lines among the most recent M-Pesa messages, newest sample first. */
    public static Map<Integer, Line> recent(Context ctx, int maxMessages) {
        Map<Integer, Line> out = new LinkedHashMap<>();
        String[] args = {"MPESA", "M-PESA", "Mpesa"};
        try (Cursor c = query(ctx.getContentResolver(), MPESA_WHERE, args, Telephony.Sms.DATE + " DESC")) {
            int n = 0;
            while (c != null && c.moveToNext() && n < maxMessages) {
                if (!MpesaSender.isMpesa(c.getString(0))) continue;
                n++;
                int sub = subId(c);
                Line l = out.get(sub);
                if (l == null) {
                    l = new Line();
                    l.sample = c.getString(1);
                    l.sampleAt = c.getLong(2);
                    out.put(sub, l);
                }
                l.count++;
            }
        } catch (Exception e) {
            // no permission or no SMS provider: nothing to show
        }
        return out;
    }

    /**
     * Some phones leave the SIM out of the live broadcast but record it in
     * the inbox. Looks queued messages up there and fills in their line.
     */
    public static void fillUnknown(Context ctx, SmsQueueDb db) {
        List<SmsQueueDb.Item> unknown = db.unknownLine(200);
        if (unknown.isEmpty()) return;
        long from = Long.MAX_VALUE;
        long to = 0;
        for (SmsQueueDb.Item it : unknown) {
            from = Math.min(from, it.receivedAt);
            to = Math.max(to, it.receivedAt);
        }
        // The inbox stores its own receive time; allow for the difference.
        long slack = 24L * 60 * 60 * 1000;
        String where = MPESA_WHERE + " AND " + Telephony.Sms.DATE + " >= ? AND " + Telephony.Sms.DATE + " <= ?";
        String[] args = {"MPESA", "M-PESA", "Mpesa", String.valueOf(from - slack), String.valueOf(to + slack)};

        Map<String, Integer> lineByHash = new LinkedHashMap<>();
        try (Cursor c = query(ctx.getContentResolver(), where, args, null)) {
            while (c != null && c.moveToNext()) {
                if (!MpesaSender.isMpesa(c.getString(0))) continue;
                int sub = subId(c);
                if (sub >= 0) lineByHash.put(SmsQueueDb.hash(c.getString(1), 0), sub);
            }
        } catch (Exception e) {
            return; // no permission: leave them unknown
        }
        if (lineByHash.isEmpty()) return;
        SimLines lines = new SimLines(ctx);
        for (SmsQueueDb.Item it : unknown) {
            Integer sub = lineByHash.get(SmsQueueDb.hash(it.body, 0));
            if (sub != null) {
                db.setLine(it.id, sub);
                lines.markSeen(sub);
            }
        }
    }
}
