package ke.mypochi.app.sms;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Sync settings. The device token is encrypted with an AES key that lives in
 * the Android Keystore and never leaves it, so the token is not readable from
 * a copy of the app's files.
 */
public final class SyncConfig {
    private static final String PREFS = "mpesa_sync";
    private static final String KEY_ALIAS = "mypochi_device_token_key";

    private final SharedPreferences prefs;

    public SyncConfig(Context ctx) {
        prefs = ctx.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public String apiUrl() { return prefs.getString("api_url", ""); }
    public boolean enabled() { return prefs.getBoolean("enabled", false); }
    public boolean tokenRejected() { return prefs.getBoolean("token_rejected", false); }
    public long lastSyncAt() { return prefs.getLong("last_sync_at", 0); }
    public String lastError() { return prefs.getString("last_error", ""); }
    public long lastBackfillFrom() { return prefs.getLong("backfill_from", 0); }

    public boolean isConfigured() {
        return enabled() && !apiUrl().isEmpty() && token() != null && !tokenRejected();
    }

    public void save(String apiUrl, String token) throws Exception {
        prefs.edit()
                .putString("api_url", apiUrl.replaceAll("/+$", ""))
                .putString("token", encrypt(token))
                .putBoolean("enabled", true)
                .putBoolean("token_rejected", false)
                .putString("last_error", "")
                .apply();
    }

    /** Points sync at a new backend address; returns true if it changed. */
    public boolean updateApiUrl(String apiUrl) {
        String url = apiUrl.replaceAll("/+$", "");
        if (apiUrl().isEmpty() || apiUrl().equals(url)) return false;
        prefs.edit().putString("api_url", url).putString("last_error", "").apply();
        return true;
    }

    public void clear() {
        prefs.edit().clear().apply();
    }

    public void markSynced() {
        prefs.edit().putLong("last_sync_at", System.currentTimeMillis()).putString("last_error", "").apply();
    }

    public void setError(String error) { prefs.edit().putString("last_error", error).apply(); }
    public void setTokenRejected() { prefs.edit().putBoolean("token_rejected", true).apply(); }
    public void setBackfillFrom(long from) { prefs.edit().putLong("backfill_from", from).apply(); }

    public String token() {
        String enc = prefs.getString("token", null);
        if (enc == null) return null;
        try {
            return decrypt(enc);
        } catch (Exception e) {
            return null;
        }
    }

    private static SecretKey key() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(KEY_ALIAS)) {
            return ((KeyStore.SecretKeyEntry) ks.getEntry(KEY_ALIAS, null)).getSecretKey();
        }
        KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        kg.init(new KeyGenParameterSpec.Builder(KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build());
        return kg.generateKey();
    }

    private static String encrypt(String plain) throws Exception {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, key());
        byte[] iv = c.getIV();
        byte[] ct = c.doFinal(plain.getBytes(StandardCharsets.UTF_8));
        return Base64.encodeToString(iv, Base64.NO_WRAP) + ":" + Base64.encodeToString(ct, Base64.NO_WRAP);
    }

    private static String decrypt(String enc) throws Exception {
        String[] parts = enc.split(":", 2);
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(parts[0], Base64.NO_WRAP)));
        return new String(c.doFinal(Base64.decode(parts[1], Base64.NO_WRAP)), StandardCharsets.UTF_8);
    }
}
