<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from './stores/auth'
import { useUiStore } from './stores/ui'
import { useMpesaStore } from './stores/mpesa'
import { useAccountsStore } from './stores/accounts'
import { resetUserStores } from './stores/reset'
import { loadRouteData } from './router'
import AppSidebar from './components/AppSidebar.vue'
import AppTopbar from './components/AppTopbar.vue'
import AddTransactionModal from './components/AddTransactionModal.vue'
import BottomNav from './components/BottomNav.vue'
import MoreSheet from './components/MoreSheet.vue'
import EditTransactionModal from './components/EditTransactionModal.vue'
import UpdateBanner from './components/UpdateBanner.vue'
import GetAppBanner from './components/GetAppBanner.vue'
import ImportProgressBanner from './components/ImportProgressBanner.vue'
import { isAndroidApp, phoneSms } from './native/mpesaSms'
import { API_BASE_URL } from './services/api'
import ErrorAlert from './components/ErrorAlert.vue'
import './styles/animations.css'

const auth = useAuthStore()
const ui = useUiStore()
const mpesa = useMpesaStore()

// Show progress of a statement import still running on the server after a
// reload or sign-in; stop following it on sign-out.
watch(() => auth.isAuthenticated, (signedIn) => {
  if (signedIn) {
    mpesa.resumeImport()
    mpesa.refresh()
  } else {
    mpesa.stopImportPolling()
    mpesa.importJob = null
  }
}, { immediate: true })
const router = useRouter()
const route = useRoute()


// The session ended (token expired, or the server refused it): sign out
// quietly, clear this user's data, and open sign-in. After signing in again
// the user is returned to the page they were on.
function handleUnauthorized() {
  if (!auth.isAuthenticated) return
  const current = router.currentRoute.value
  // On a cold start the router may not have resolved the first page yet;
  // fall back to the address bar so the user still returns there.
  const path = current.matched.length
    ? (current.meta.requiresAuth ? current.fullPath : '')
    : `${window.location.pathname}${window.location.search}`
  const redirect = path && !['/', '/dashboard', '/login'].includes(path) ? path : undefined
  auth.expireSession()
  resetUserStores()
  router.replace({ name: 'login', query: redirect ? { redirect } : {} })
}

function handleSuccess(event) {
  ui.showToast(event.detail?.message || "Activity completed successfully")
}

const retrying = ref(false)
async function retryRouteData() {
  if (retrying.value) return
  retrying.value = true
  try {
    await loadRouteData()
  } finally {
    retrying.value = false
  }
}

// Coming back online retries a page that failed because the phone was offline.
function handleOnline() {
  if (ui.routeDataError?.code === 'offline') retryRouteData()
}

// Timers stop while a phone sleeps, so check the session whenever the app
// comes back to the foreground, before anything else runs.
function handleVisibility() {
  if (document.visibilityState !== 'visible') return
  if (auth.checkExpiry()) return
  nudgeSync()
}

// In the Android app, nudge a sync whenever the app is opened so anything
// queued offline goes up promptly. No-op in the browser.
function nudgeSync() {
  if (isAndroidApp() && auth.isAuthenticated && document.visibilityState === 'visible') {
    autoLinkSims().finally(() => phoneSms.syncNow().catch(() => {}))
  }
}

// Dual-SIM: link SIM lines to the M-Pesa account with the same number, so
// messages held for a line without an account go up without a visit to
// Phone sync.
async function autoLinkSims() {
  try {
    const status = await phoneSms.status()
    if (!status.configured || (!status.multiLine && !status.held)) return
    const accounts = useAccountsStore()
    if (!accounts.mpesaAccounts.length) await accounts.fetch()
    await phoneSms.autoLinkLines(accounts.mpesaAccounts)
  } catch {
    // older app build, offline, or nothing to link
  }
}

onMounted(() => {
  window.addEventListener('auth:unauthorized', handleUnauthorized)
  window.addEventListener("app:success", handleSuccess)
  window.addEventListener('online', handleOnline)
  document.addEventListener('visibilitychange', handleVisibility)
  auth.watchExpiry()
  // Background sync keeps its own copy of the API address; refresh it first.
  phoneSms.updateApiUrl(API_BASE_URL).catch(() => {}).finally(nudgeSync)
})

onBeforeUnmount(() => {
  window.removeEventListener('auth:unauthorized', handleUnauthorized)
  window.removeEventListener("app:success", handleSuccess)
  window.removeEventListener('online', handleOnline)
  document.removeEventListener('visibilitychange', handleVisibility)
})
</script>

<template>
  <!-- The shell is for signed-in pages only. Right after sign-in the route is
       still /login for a moment; showing the shell then put the login form
       inside the app frame, which looked like sign-in had failed. -->
  <div v-if="auth.isAuthenticated && route.meta.requiresAuth" class="app-shell" :class="{ 'nav-open': ui.mobileNavOpen }">
    <AppSidebar />
    <div class="main">
      <AppTopbar class="no-print" />
      <GetAppBanner />
      <UpdateBanner />
      <ImportProgressBanner />
      <ErrorAlert
        v-if="ui.routeDataError"
        class="route-error no-print"
        :title="ui.routeDataError.code === 'offline' ? 'No connection' : `Couldn't load this page`"
        :message="ui.routeDataError.message"
        :type="ui.routeDataError.code === 'offline' ? 'warning' : 'error'"
        :icon="ui.routeDataError.code === 'offline' ? 'wifiOff' : undefined"
        :action="{ label: retrying ? 'Trying…' : 'Try again', handler: retryRouteData, busy: retrying }"
        @dismiss="ui.clearRouteDataError()"
      />
      <main class="content">
        <router-view v-slot="{ Component, route }">
          <Transition name="route" mode="out-in">
            <div :key="route.fullPath" class="route-page">
              <component :is="Component" />
            </div>
          </Transition>
        </router-view>
      </main>
    </div>
    <BottomNav />
    <MoreSheet />
  </div>
  <router-view v-else v-slot="{ Component, route }">
    <Transition name="route-fade" mode="out-in">
      <component :is="Component" :key="route.fullPath" />
    </Transition>
  </router-view>

  <AddTransactionModal v-if="auth.isAuthenticated && ui.txnModalOpen" />
  <EditTransactionModal v-if="auth.isAuthenticated && ui.editingTxn" :key="ui.editingTxn.id" :transaction="ui.editingTxn" @close="ui.editingTxn = null" />
  <Transition name="app-toast">
    <div v-if="auth.isAuthenticated && ui.toastMessage" class="app-toast" role="status" aria-live="polite">
      <span class="toast-check" aria-hidden="true">✓</span>
      {{ ui.toastMessage }}
    </div>
  </Transition>
</template>

<style scoped>
.app-shell {
  display: flex;
  min-height: 100vh;
}
.main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.content {
  padding: 8px 36px 56px;
  min-width: 0;
  overflow-x: hidden;
}

@media (max-width: 760px) {
  .content {
    /* room for the bottom navigation bar */
    padding: 4px 16px calc(96px + env(safe-area-inset-bottom));
  }
}
.route-error { margin: 12px 36px 4px; }
@media (max-width: 760px) { .route-error { margin: 10px 16px 4px; } }
.route-page { min-width: 0; }
/* Page change: the old page fades quickly, the new one rises in. */
.route-enter-active { transition: opacity 0.32s var(--ease), transform 0.32s var(--ease); }
.route-leave-active { transition: opacity 0.14s ease-in, transform 0.14s ease-in; }
.route-enter-from { opacity: 0; transform: translateY(10px); }
.route-leave-to { opacity: 0; transform: translateY(-4px); }
.route-fade-enter-active, .route-fade-leave-active { transition: opacity 0.22s ease; }
.route-fade-enter-from, .route-fade-leave-to { opacity: 0; }

.app-toast {
  position: fixed;
  z-index: 2000;
  right: 24px;
  bottom: 24px;
  display: flex;
  align-items: center;
  gap: 10px;
  max-width: calc(100vw - 32px);
  padding: 11px 16px 11px 12px;
  border: 1px solid var(--hero-line);
  border-radius: 14px;
  background: var(--hero-solid);
  color: var(--hero-ink);
  box-shadow: var(--shadow-lg);
  font-size: 13px;
  font-weight: 600;
}
.toast-check {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--mint);
  color: #062a17;
  font-size: 12px;
}
.app-toast-enter-active { transition: opacity 0.3s var(--ease), transform 0.3s var(--ease); }
.app-toast-leave-active { transition: opacity 0.2s ease, transform 0.2s ease; }
.app-toast-enter-from { opacity: 0; transform: translateY(14px) scale(0.96); }
.app-toast-leave-to { opacity: 0; transform: translateY(8px); }
@media (max-width: 640px) {.app-toast { right: 16px; bottom: calc(88px + env(safe-area-inset-bottom)); left: 16px; max-width: none; } }
</style>
