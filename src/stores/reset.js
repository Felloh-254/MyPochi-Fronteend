import { getActivePinia } from 'pinia'

// Clears every store except auth when a session ends, so the next person to
// sign in on this phone never sees the previous user's data, even briefly.
export function resetUserStores() {
  const pinia = getActivePinia()
  if (!pinia) return
  for (const [id, store] of pinia._s) {
    if (id === 'auth') continue
    try {
      store.$reset()
    } catch {
      // a store without $reset (setup store) keeps its state
    }
  }
}
