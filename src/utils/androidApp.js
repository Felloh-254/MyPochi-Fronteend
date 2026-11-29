import { isAndroidApp } from '../native/mpesaSms'

// Stable link to the newest APK. The "Android APK" workflow replaces the file
// on every build from main, so this URL never changes.
export const APK_URL =
  import.meta.env.VITE_APK_URL ||
  'https://github.com/Felloh-254/MyPochi-Fronteend/releases/download/android-latest/mypochi.apk'

// Set only in APK builds (CI passes the build number).
export const APP_VERSION = import.meta.env.VITE_APP_VERSION || ''

// An Android phone using the website rather than the app.
export function isAndroidBrowser() {
  return !isAndroidApp() && /Android/i.test(navigator.userAgent || '')
}
