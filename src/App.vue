<script setup>
import { onBeforeUnmount, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from './stores/auth'
import { useUiStore } from './stores/ui'
import { useMpesaStore } from './stores/mpesa'
import { useAccountsStore } from './stores/accounts'
import AppSidebar from './components/AppSidebar.vue'
import AppTopbar from './components/AppTopbar.vue'
import AddTransactionModal from './components/AddTransactionModal.vue'
import BottomNav from './components/BottomNav.vue'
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


const handleUnauthorized = (event) => {
  const message = event.detail?.message || 'Your session has expired. Please sign in again.'
  auth.handleUnauthorized(message)

  if (router.currentRoute.value.name !== 'unauthorized') {
    router.replace({ name: 'unauthorized' })
  }
}

function handleSuccess(event) {
  ui.showToast(event.detail?.message || "Activity completed successfully")
}

function retryRouteData() {
  window.location.reload()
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
  document.addEventListener('visibilitychange', nudgeSync)
  // Background sync keeps its own copy of the API address; refresh it first.
  phoneSms.updateApiUrl(API_BASE_URL).catch(() => {}).finally(nudgeSync)
})

onBeforeUnmount(() => {
  window.removeEventListener('auth:unauthorized', handleUnauthorized)
  window.removeEventListener("app:success", handleSuccess)
  document.removeEventListener('visibilitychange', nudgeSync)
})
</script>

<template>
  <div v-if="auth.isAuthenticated" class="app-shell" :class="{ 'nav-open': ui.mobileNavOpen }">
    <AppSidebar />
    <div class="main">
      <AppTopbar class="no-print" />
      <GetAppBanner />
      <UpdateBanner />
      <ImportProgressBanner />
      <ErrorAlert
        v-if="ui.routeDataError"
        class="route-error no-print"
        :message="ui.routeDataError.message"
        type="error"
        :action="{ label: 'Retry', handler: retryRouteData }"
        @dismiss="ui.clearRouteDataError()"
      />
      <main class="content">
        <router-view v-slot="{ Component, route }">
          <component :is="Component" :key="route.fullPath" />
        </router-view>
      </main>
    </div>
    <BottomNav />
  </div>
  <router-view v-else v-slot="{ Component, route }">
    <component :is="Component" :key="route.fullPath" />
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
  padding: 4px 36px 48px;
  min-width: 0;
  overflow-x: hidden;
}

@media (max-width: 760px) {
  .content {
    /* room for the bottom navigation bar */
    padding: 4px 16px calc(96px + env(safe-area-inset-bottom));
  }
}
.app-toast {
  position: fixed;
  z-index: 2000;
  right: 24px;
  bottom: 24px;
  display: flex;
  align-items: center;
  gap: 10px;
  max-width: calc(100vw - 32px);
  padding: 12px 16px;
  border: 1px solid rgba(45, 212, 191, 0.35);
  border-radius: 12px;
  background: #102b2a;
  color: #f0fdfa;
  box-shadow: 0 12px 32px rgba(15, 23, 42, 0.2);
  font-size: 13px;
  font-weight: 600;
}
.toast-check { color: #5eead4; font-size: 16px; }
.app-toast-enter-active, .app-toast-leave-active { transition: opacity 220ms ease, transform 220ms ease; }
.app-toast-enter-from, .app-toast-leave-to { opacity: 0; transform: translateY(10px); }
@media (max-width: 640px) {.app-toast { right: 16px; bottom: calc(84px + env(safe-area-inset-bottom)); left: 16px; max-width: none; } }
</style>
