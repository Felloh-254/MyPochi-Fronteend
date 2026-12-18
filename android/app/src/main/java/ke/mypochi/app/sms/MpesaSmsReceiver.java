package ke.mypochi.app.sms;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.provider.Telephony;
import android.telephony.SmsMessage;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Receives incoming SMS in real time. Messages from any sender other than
 * MPESA are ignored immediately: they are not read further, stored or sent.
 */
public class MpesaSmsReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (!Telephony.Sms.Intents.SMS_RECEIVED_ACTION.equals(intent.getAction())) return;
        if (!new SyncConfig(context).enabled()) return;

        SmsMessage[] parts = Telephony.Sms.Intents.getMessagesFromIntent(intent);
        if (parts == null || parts.length == 0) return;

        // Long messages arrive in several parts; join them per sender.
        Map<String, StringBuilder> bodies = new LinkedHashMap<>();
        long receivedAt = System.currentTimeMillis();
        for (SmsMessage p : parts) {
            if (p == null) continue;
            String from = p.getDisplayOriginatingAddress();
            if (!MpesaSender.isMpesa(from)) continue;
            StringBuilder b = bodies.get(from);
            if (b == null) {
                b = new StringBuilder();
                bodies.put(from, b);
                if (p.getTimestampMillis() > 0) receivedAt = p.getTimestampMillis();
            }
            b.append(p.getDisplayMessageBody());
        }
        if (bodies.isEmpty()) return;

        // On a dual-SIM phone this says which line the message came to.
        int subId = SimLines.fromIntent(intent);
        new SimLines(context).markSeen(subId);

        SmsQueueDb db = SmsQueueDb.get(context);
        boolean added = false;
        for (StringBuilder b : bodies.values()) added |= db.enqueue(b.toString(), receivedAt, subId);
        if (added) SyncScheduler.syncSoon(context);
    }
}
