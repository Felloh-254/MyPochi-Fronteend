package ke.mypochi.app.sms;

/** Decides whether an SMS sender is Safaricom M-Pesa. Nothing else is ever read. */
public final class MpesaSender {
    private MpesaSender() {}

    /** Accepts "MPESA" and "M-PESA" in any case; rejects everything else. */
    public static boolean isMpesa(String address) {
        if (address == null) return false;
        StringBuilder b = new StringBuilder();
        for (char c : address.toCharArray()) {
            if (Character.isLetterOrDigit(c)) b.append(Character.toUpperCase(c));
        }
        return "MPESA".contentEquals(b);
    }
}
