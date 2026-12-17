import { APP_VERSION } from './androidApp'

// The "Android APK" workflow writes "MyPochi for Android 0.1.N" into the
// release notes after uploading the APK behind APK_URL.
const RELEASE_URL = 'https://api.github.com/repos/Felloh-254/MyPochi-Fronteend/releases/tags/android-latest'

export function isNewer(candidate, current) {
  const a = String(candidate).split('.').map(Number)
  const b = String(current).split('.').map(Number)
  if ([...a, ...b].some(Number.isNaN)) return false
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0)
  }
  return false
}

// The newest published version when it is newer than this app, else null.
export async function findUpdate() {
  if (!APP_VERSION) return null
  const res = await fetch(RELEASE_URL, { headers: { Accept: 'application/vnd.github+json' } })
  if (!res.ok) return null
  const latest = String((await res.json()).body || '').match(/MyPochi for Android (\d+(?:\.\d+)+)/)?.[1]
  return latest && isNewer(latest, APP_VERSION) ? latest : null
}
