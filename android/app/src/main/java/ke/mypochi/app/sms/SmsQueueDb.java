package ke.mypochi.app.sms;

import android.content.ContentValues;
import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;

/**
 * Local, app-private store for M-Pesa SMS waiting to be synced ("queue") and
 * for messages the server could not read yet ("review"). Only messages from
 * the MPESA sender are ever written here. Rows are deleted once synced.
 */
public class SmsQueueDb extends SQLiteOpenHelper {
    private static final String NAME = "mpesa_sms.db";
    private static final int VERSION = 1;
    private static SmsQueueDb instance;
    private final SharedPreferences prefs;

    public static final class Item {
        public final long id;
        public final String body;
        public final long receivedAt;
        public final String reason;

        Item(long id, String body, long receivedAt, String reason) {
            this.id = id;
            this.body = body;
            this.receivedAt = receivedAt;
            this.reason = reason;
        }
    }

    public static synchronized SmsQueueDb get(Context ctx) {
        if (instance == null) instance = new SmsQueueDb(ctx.getApplicationContext());
        return instance;
    }

    private SmsQueueDb(Context ctx) {
        super(ctx, NAME, null, VERSION);
        prefs = ctx.getSharedPreferences("mpesa_queue", Context.MODE_PRIVATE);
    }

    @Override
    public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE queue (id INTEGER PRIMARY KEY AUTOINCREMENT, hash TEXT NOT NULL UNIQUE, " +
                "body TEXT NOT NULL, received_at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0)");
        db.execSQL("CREATE TABLE review (id INTEGER PRIMARY KEY AUTOINCREMENT, hash TEXT NOT NULL UNIQUE, " +
                "body TEXT NOT NULL, received_at INTEGER NOT NULL, reason TEXT NOT NULL DEFAULT '')");
    }

    @Override
    public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {}

    static String hash(String body, long receivedAt) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            // M-Pesa messages contain a unique transaction code, so the text
            // alone identifies a message (receive times differ between the
            // live broadcast and the inbox copy of the same SMS).
            byte[] d = md.digest(body.trim().replaceAll("\\s+", " ").getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte x : d) sb.append(String.format("%02x", x));
            return sb.toString();
        } catch (Exception e) {
            return Integer.toHexString(body.trim().hashCode());
        }
    }

    /** Adds a message unless it is already queued or in review. Returns true if added. */
    public synchronized boolean enqueue(String body, long receivedAt) {
        String h = hash(body, receivedAt);
        SQLiteDatabase db = getWritableDatabase();
        try (Cursor c = db.rawQuery("SELECT 1 FROM review WHERE hash = ?", new String[]{h})) {
            if (c.moveToFirst()) return false;
        }
        ContentValues v = new ContentValues();
        v.put("hash", h);
        v.put("body", body);
        v.put("received_at", receivedAt);
        return db.insertWithOnConflict("queue", null, v, SQLiteDatabase.CONFLICT_IGNORE) != -1;
    }

    public synchronized List<Item> nextBatch(int limit) {
        List<Item> out = new ArrayList<>();
        try (Cursor c = getReadableDatabase().rawQuery(
                "SELECT id, body, received_at FROM queue ORDER BY attempts, received_at, id LIMIT ?",
                new String[]{String.valueOf(limit)})) {
            while (c.moveToNext()) out.add(new Item(c.getLong(0), c.getString(1), c.getLong(2), ""));
        }
        return out;
    }

    /** Counts a failed send; messages with fewer failures go first. Returns the new count. */
    public synchronized int addAttempt(long id) {
        SQLiteDatabase db = getWritableDatabase();
        String[] arg = {String.valueOf(id)};
        db.execSQL("UPDATE queue SET attempts = attempts + 1 WHERE id = ?", arg);
        try (Cursor c = db.rawQuery("SELECT attempts FROM queue WHERE id = ?", arg)) {
            return c.moveToFirst() ? c.getInt(0) : 0;
        }
    }

    private static final long REVIEW_RETRY_MS = 12L * 60 * 60 * 1000;

    /**
     * Sends set-aside messages again, at most twice a day: the server learns
     * new formats over time, so they usually clear without the user.
     */
    public synchronized void retryStaleReview() {
        long now = System.currentTimeMillis();
        long last = prefs.getLong("review_retry_at", 0);
        if (last <= now && now - last < REVIEW_RETRY_MS) return;
        prefs.edit().putLong("review_retry_at", now).apply();
        for (Item it : listReview()) retryReview(it.id);
    }

    public synchronized void delete(long id) {
        getWritableDatabase().delete("queue", "id = ?", new String[]{String.valueOf(id)});
    }

    /** Moves a queued message to the on-device review list. */
    public synchronized void moveToReview(Item item, String reason) {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            ContentValues v = new ContentValues();
            v.put("hash", hash(item.body, item.receivedAt));
            v.put("body", item.body);
            v.put("received_at", item.receivedAt);
            v.put("reason", reason == null ? "" : reason);
            db.insertWithOnConflict("review", null, v, SQLiteDatabase.CONFLICT_REPLACE);
            db.delete("queue", "id = ?", new String[]{String.valueOf(item.id)});
            db.setTransactionSuccessful();
        } finally {
            db.endTransaction();
        }
    }

    public synchronized List<Item> listReview() {
        List<Item> out = new ArrayList<>();
        try (Cursor c = getReadableDatabase().rawQuery(
                "SELECT id, body, received_at, reason FROM review ORDER BY received_at DESC", null)) {
            while (c.moveToNext()) out.add(new Item(c.getLong(0), c.getString(1), c.getLong(2), c.getString(3)));
        }
        return out;
    }

    public synchronized void deleteReview(long id) {
        getWritableDatabase().delete("review", "id = ?", new String[]{String.valueOf(id)});
    }

    /** Sends a review item back to the queue, e.g. after the server learned its format. */
    public synchronized void retryReview(long id) {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            db.execSQL("INSERT OR IGNORE INTO queue (hash, body, received_at) " +
                    "SELECT hash, body, received_at FROM review WHERE id = ?", new Object[]{id});
            db.delete("review", "id = ?", new String[]{String.valueOf(id)});
            db.setTransactionSuccessful();
        } finally {
            db.endTransaction();
        }
    }

    public synchronized int count(String table) {
        try (Cursor c = getReadableDatabase().rawQuery("SELECT COUNT(*) FROM " + table, null)) {
            return c.moveToFirst() ? c.getInt(0) : 0;
        }
    }

    public synchronized void clearAll() {
        SQLiteDatabase db = getWritableDatabase();
        db.delete("queue", null, null);
        db.delete("review", null, null);
    }
}
