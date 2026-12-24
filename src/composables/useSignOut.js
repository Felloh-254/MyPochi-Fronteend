import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { resetUserStores } from '../stores/reset'

// One way to sign out from anywhere (menu, sheet, settings): end the
// session, clear this user's data from memory, and open sign-in.
export function useSignOut() {
  const router = useRouter()
  const auth = useAuthStore()

  return function signOut() {
    auth.logout()
    resetUserStores()
    router.replace({ name: 'login' })
  }
}
