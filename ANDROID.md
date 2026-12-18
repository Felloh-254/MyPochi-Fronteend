# MyPochi Android app (sideloaded APK)

The Android app is this Vue app wrapped with [Capacitor](https://capacitorjs.com), plus a small native plugin that captures M-Pesa SMS. The APK is built by GitHub Actions, so you don't need Android Studio, the Android SDK or a JDK on your computer.

## How it works

| Part | Where | What it does |
| --- | --- | --- |
| `MpesaSmsReceiver` | `android/app/src/main/java/ke/mypochi/app/sms/` | Receives each new SMS as it arrives (`RECEIVE_SMS`) and drops it at once unless the sender is `MPESA`. |
| Inbox backfill | `MpesaSmsPlugin.backfill` | Reads past messages (`READ_SMS`) from a date you choose. The query asks Android only for the M-Pesa sender. |
| Local queue | `SmsQueueDb` | Holds M-Pesa messages until they upload, so nothing is lost while you're offline. Rows are deleted once synced. |
| Sync | `SyncWorker` + `SyncScheduler` | Uploads in batches of 50 when the phone is online, retries with backoff, and runs a 6-hourly safety sync. |
| Dual SIM | `SimLines` + `InboxLines` | Records which SIM each M-Pesa message arrived on. With one line, everything goes to the account chosen when connecting. Once a second line shows up, each line posts to the account picked for it under **Phone sync → SIM lines**, and a line with no choice waits on the phone rather than going to a guessed account. |
| Device token | `SyncConfig` | A per-phone token from `POST /api/devices`, encrypted with an Android Keystore key. It can only submit M-Pesa messages; it can't read any data. Revoke it from **Phone sync** in the app. |
| Parser | backend `internal/mpesa` | The server parses the text, records the transaction and discards the text. Messages it can't read stay on the phone, on the M-Pesa page under "couldn't be read yet", and are tried again automatically. |

App backups are disabled, so queued messages and the token are never copied to Google Drive.

## One-time setup

### 1. Backend

1. Apply the migrations: `make migrate-up` (adds `0017_devices`).
2. Add the app's WebView origin to `CORS_ORIGIN`, for example:
   `CORS_ORIGIN=https://your-frontend.example,https://localhost`
3. The backend must be reachable over **https**. Android blocks plain http by default.

### 2. GitHub repository (MyPochi-Fronteend)

1. Go to **Settings → Secrets and variables → Actions → Variables** and add the variable `VITE_API_URL` with your backend's URL, for example `https://budgetflow.example.com`.
2. Optional but recommended: add a **stable signing key**. Without one, every build is signed with a new random key. Android then refuses to update the app, and you have to uninstall it first, which deletes any messages still waiting to sync.

   Create the key once on your computer. This uses `openssl` only, no Java:

   ```bash
   PASS='choose-a-password'
   openssl req -x509 -newkey rsa:2048 -nodes -days 10000 -subj "/CN=MyPochi Debug" \
     -keyout /tmp/k.pem -out /tmp/c.pem
   openssl pkcs12 -export -name androiddebugkey -inkey /tmp/k.pem -in /tmp/c.pem \
     -passout "pass:$PASS" -out /tmp/mypochi-debug.p12
   base64 -w0 /tmp/mypochi-debug.p12; echo
   rm /tmp/k.pem /tmp/c.pem
   ```

   Then add two **Secrets** in the same settings page:
   - `DEBUG_KEYSTORE_BASE64`: the long base64 line printed above
   - `DEBUG_KEYSTORE_PASSWORD`: the password you chose

   Keep `/tmp/mypochi-debug.p12` somewhere safe, or delete it; GitHub keeps the copy it needs.

## Build the APK

1. Open a pull request (for example from `feature/phase2-android`), push to `main`, or use **Actions → Android APK → Run workflow**. The **Run workflow** button only appears after this workflow file is on `main`.
2. Wait about 5–8 minutes for the run to finish.
3. Open the finished run and download the artifact **mypochi-0.1.N-debug** at the bottom of the page. It is a `.zip`; inside is `mypochi-0.1.N-debug.apk`. Artifacts are kept for 14 days.

If the build fails at **Check API URL**, set the `VITE_API_URL` variable from step 2.1.

## Install on your phone

**File transfer (no extra tools):**

1. Get the `.apk` onto the phone. Either:
   - unzip it on your computer and copy it over USB (choose "File transfer" on the phone), or
   - send it to yourself on Telegram or WhatsApp, or put it in Google Drive.
2. On the phone, tap the APK. If asked, allow **Install unknown apps** for the app you opened it from (Files, Chrome, Telegram…).
3. Google Play Protect may warn about an unknown developer. Choose **More details → Install anyway**. This is expected for a sideloaded debug build.

**USB with adb (optional):** if you already have `adb`, run `adb install -r mypochi-0.1.N-debug.apk`. Nothing here requires it.

**Updating:** install the new APK over the old one. With the stable key from setup step 2.2 this keeps your data. Without it, uninstall first.

## First run

1. Sign in with email and password. Google sign-in is hidden in the app because Google blocks it inside app WebViews.
2. Go to **Accounts** and create a **Mobile money → M-Pesa** account with your current M-Pesa balance, if you don't have one yet.
3. Go to **More → Phone sync** and:
   1. read what is collected and choose the M-Pesa account;
   2. tap **Allow SMS access** (Android calls it "send and view SMS messages"; MyPochi never sends SMS);
   3. tap **Connect**;
   4. optionally import past messages (last 7 or 30 days, this month, or from a date).
4. Open the **M-Pesa** page and answer any quick questions. Everything else is recorded automatically, and the account balance follows the balance in the latest M-Pesa message.

### "Restricted setting" when allowing SMS (Android 13+)

Android blocks SMS permission for apps installed from a file. If the permission dialog says **Restricted setting**:

1. Open **Settings → Apps → MyPochi**.
2. Tap the **⋮** menu (top right) → **Allow restricted settings**, and confirm with your PIN or fingerprint.
3. Go back to MyPochi → **Phone sync** → **Allow SMS access**.

### Messages not syncing in the background

Tecno, Infinix, Itel, Xiaomi, Oppo and similar phones stop background apps aggressively. In **Settings → Apps → MyPochi**:
- allow **Autostart**, and
- set **Battery** to **No restrictions** (or "Don't optimise").

Opening the app always triggers a sync.

## Test checklist

- [ ] Send yourself a small amount (or buy KES 10 of airtime). The transaction appears with an **SMS** tag within about a minute.
- [ ] Turn on airplane mode, do an M-Pesa transaction (or wait for one), then reconnect. It syncs, and **Phone sync** shows "Waiting to sync: 0".
- [ ] Import the last 7 days twice. The second import records no duplicates.
- [ ] Dual-SIM phone with M-Pesa on both lines: after a transaction on each, **Phone sync** shows **SIM lines** with both SIMs and their messages waiting. Choose a different M-Pesa account for each; each account then gets only its own line's transactions and balance. Try a Samsung and a Tecno or Infinix if you can, since phones report the SIM differently.
- [ ] Get an SMS from someone else. Nothing about it appears in the app.
- [ ] Disconnect the phone in **Phone sync**. New M-Pesa messages stop syncing, and the phone appears under **Connected phones** no more.

## Later: what Google Play would require

None of this blocks the sideloaded APK. It only matters if you publish on Google Play.

- **SMS permission policy.** Play allows `READ_SMS` and `RECEIVE_SMS` only for apps that are the default SMS handler or that qualify for a listed exception, approved through the **Permissions Declaration Form**. Budgeting from SMS is not guaranteed to be approved. Expect review, and possibly rejection.
- **Have a plan B ready.** Ship a Play build flavour without the SMS permissions. It would rely on the paste box on the M-Pesa page, M-Pesa statement CSV import, and Daraja for businesses. The **SMS User Consent API** (one message at a time, with a prompt each time) is allowed without the permission, but it doesn't suit continuous capture. Keep the full SMS build as a sideloaded or "direct download" variant.
- **Prominent disclosure and consent.** Before asking for permission, the app must explain what it collects and why. The **Phone sync** screen already does this, and Play reviews it.
- **Privacy policy and Data safety form.** You need a public privacy policy URL. Declare that SMS (financial messages from M-Pesa only) are collected, sent to your server, processed and not stored, and that the user can delete them.
- **Release signing.** Play needs an upload key and an `.aab` bundle built with `./gradlew bundleRelease`, not the debug APK. Keep that key safe; losing it complicates future updates.
- **Target API level.** Play requires a recent `targetSdkVersion`. The project currently targets 36, set in `android/variables.gradle`.

## Developing

- Web code changes: commit them, and the next APK build picks them up (`npm run build` + `npx cap sync android` run in CI).
- Native code lives in `android/app/src/main/java/ke/mypochi/app/`. The plugin's JavaScript side is `src/native/mpesaSms.js`.
- In a normal browser the plugin calls are harmless no-ops, so the web app is unaffected.
