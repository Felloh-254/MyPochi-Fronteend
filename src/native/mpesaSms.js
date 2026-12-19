// Thin wrapper around the native MpesaSms plugin (android/app/src/main/java/
// ke/mypochi/app/sms). In a normal browser every call is a safe no-op, so the
// web app keeps working unchanged.
import { Capacitor, registerPlugin } from '@capacitor/core'

const MpesaSms = registerPlugin('MpesaSms')

export const isAndroidApp = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'

const OFF = { configured: false, enabled: false, permission: 'prompt', queued: 0, held: 0, multiLine: false, review: 0, lastSyncAt: 0, lastError: '', tokenRejected: false }

export const phoneSms = {
  async status() {
    return isAndroidApp() ? MpesaSms.status() : OFF
  },
  async checkPermission() {
    if (!isAndroidApp()) return 'prompt'
    const r = await MpesaSms.checkPermissions()
    return r.sms
  },
  async requestPermission() {
    if (!isAndroidApp()) return 'denied'
    const r = await MpesaSms.requestPermissions({ permissions: ['sms'] })
    return r.sms
  },
  configure: (apiUrl, token) => MpesaSms.configure({ apiUrl, token }),
  // Moves an already connected phone to this build's backend address.
  updateApiUrl: async (apiUrl) => (isAndroidApp() ? MpesaSms.updateApiUrl({ apiUrl }) : OFF),
  disconnect: () => (isAndroidApp() ? MpesaSms.disconnect() : OFF),
  syncNow: () => (isAndroidApp() ? MpesaSms.syncNow() : OFF),
  // from/to are Date objects or epoch milliseconds.
  backfill: (from, to = Date.now()) => MpesaSms.backfill({ from: +from, to: +to }),
  async listReview() {
    return isAndroidApp() ? (await MpesaSms.listReview()).items : []
  },
  deleteReview: (id) => MpesaSms.deleteReview({ id }),
  // Dual-SIM: the SIM lines M-Pesa messages arrive on, each with its choice
  // ('unset' | 'account' | 'ignore') and latest message (shown, never sent).
  async lines() {
    return isAndroidApp() ? MpesaSms.lines() : { multi: false, lines: [] }
  },
  // choice: an account id, 'ignore', or null to clear.
  chooseLine: (subId, choice) =>
    MpesaSms.chooseLine(
      choice === 'ignore' ? { subId, ignore: true } : choice ? { subId, accountId: Number(choice) } : { subId },
    ),
  retryReview: (id) => MpesaSms.retryReview(id == null ? {} : { id }),

  // Links each SIM line that has no choice yet to the M-Pesa account whose
  // account number is that SIM's phone number. Only lines whose number the
  // phone reports, and only exact, unambiguous matches; anything else is
  // left for the user to choose. Returns how many lines were linked.
  async autoLinkLines(mpesaAccounts, info) {
    if (!isAndroidApp() || !mpesaAccounts?.length) return 0
    const current = info || (await phoneSms.lines())
    const lines = current?.lines || []
    const taken = new Set(lines.filter((l) => l.choice === 'account').map((l) => Number(l.accountId)))
    let linked = 0
    for (const line of lines) {
      if (line.choice !== 'unset' || line.subId < 0) continue
      const key = phoneKey(line.number)
      if (!key) continue
      const matches = mpesaAccounts.filter((a) => phoneKey(a.account_number) === key)
      if (matches.length !== 1 || taken.has(Number(matches[0].id))) continue
      await phoneSms.chooseLine(line.subId, matches[0].id)
      taken.add(Number(matches[0].id))
      linked++
    }
    return linked
  },
}

// The last 9 digits of a Kenyan number, so 0712…, 254712… and +254 712…
// compare equal. Null for anything too short to be a phone number.
export function phoneKey(value) {
  const digits = String(value || '').replace(/\D/g, '')
  return digits.length >= 9 ? digits.slice(-9) : null
}
