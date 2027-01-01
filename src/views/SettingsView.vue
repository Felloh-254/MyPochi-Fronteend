<script setup>
import { useAuthStore } from '../stores/auth'
import { useBudgetsStore } from '../stores/budgets'
import SignOutButton from '../components/SignOutButton.vue'
import { APK_URL, APP_VERSION } from '../utils/androidApp'
import { isAndroidApp } from '../native/mpesaSms'

const inApp = isAndroidApp()

const auth = useAuthStore()
const budgetsStore = useBudgetsStore()
const memberSince = auth.user?.created_at
  ? new Date(auth.user.created_at).toLocaleDateString('en-KE', { month: 'long', year: 'numeric' })
  : 'Member'

</script>

<template>
  <div class="view">
    <div class="section-head">
      <div>
        <h2>Settings</h2>
        <p>Your profile, preferences and connected services.</p>
      </div>
    </div>

    <div class="card settings-card content-enter">
      <div class="settings-avatar">{{ auth.initials }}</div>
      <div class="profile-copy">
        <div class="name">{{ auth.user?.name }}</div>
        <div class="email">{{ auth.user?.email }}</div>
        <div class="member-pill">MyPochi member · {{ memberSince }}</div>
      </div>
      <span class="verified-badge" aria-label="Account signed in">✓</span>
    </div>

    <div class="settings-section">
      <div class="settings-section-title"><h3>Preferences</h3><span>YOUR FINANCIAL VIEW</span></div>
      <div class="card content-enter content-enter--delay-1">
      <div class="settings-row"><span><strong>Currency</strong><small>Used across balances and reports</small></span><span class="settings-value">KES <i>Ksh</i></span></div>
      <div class="settings-row">
        <span><strong>Budget categories</strong><small>Categories you are tracking</small></span>
        <router-link class="settings-value settings-link" to="/budgets">{{ budgetsStore.items.length }} <span>›</span></router-link>
      </div>
      <router-link class="settings-row settings-nav-row" to="/accounts"><span><strong>Accounts</strong><small>Balances and account details</small></span><span class="chevron">›</span></router-link>
      </div>
    </div>

    <div class="settings-section">
      <div class="settings-section-title"><h3>Connected services</h3><span>SYNC & APP</span></div>
      <div class="card content-enter content-enter--delay-1">
      <div class="settings-row">
        <span><strong>MyPochi for Android</strong><small>{{ inApp ? `Version ${APP_VERSION || 'dev'}` : 'Automatic M-Pesa recording' }}</small></span>
        <span class="status-pill"><span></span>{{ inApp ? 'Installed' : 'Available' }}</span>
      </div>
      <router-link class="settings-row settings-nav-row" to="/phone-sync"><span><strong>Phone sync</strong><small>Manage your device and M-Pesa sync</small></span><span class="chevron">›</span></router-link>
      <a v-if="!inApp" class="settings-row settings-nav-row" :href="APK_URL" target="_blank" rel="noopener" download><span><strong>Install the Android app</strong><small>Record M-Pesa activity automatically</small></span><span class="chevron">↓</span></a>
      </div>
    </div>

    <div class="privacy-note"><span class="privacy-icon">⌑</span><div><strong>Your money stays yours</strong><p>MyPochi helps you organize your finances. You stay in control of your accounts and data.</p></div></div>

    <div class="signout-row content-enter content-enter--delay-2">
      <SignOutButton />
    </div>
  </div>
</template>

<style scoped>
.signout-row {
  max-width: 360px;
}
@media (max-width: 760px) {
  .signout-row {
    max-width: none;
  }
}
.app-link {
  text-decoration: none;
  padding: 6px 12px;
  font-size: 12.5px;
}
.view {
  display: flex;
  flex-direction: column;
  gap: 20px;
  max-width: 1180px;
}
.settings-card {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 24px;
  background: linear-gradient(135deg, var(--card), color-mix(in srgb, var(--accent-soft) 38%, var(--card)));
}
.settings-avatar {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background: var(--violet);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: 'Space Grotesk', sans-serif;
  font-weight: 700;
  font-size: 20px;
  flex-shrink: 0;
}
.name {
  font-weight: 600;
  font-size: 15px;
}
.email {
  color: var(--text-soft);
  font-size: 13px;
}
.settings-row {
  display: flex;
  justify-content: space-between;
  padding: 15px 0;
  border-bottom: 1px solid var(--line);
  font-size: 13.5px;
  color: var(--text);
  text-decoration: none;
}
.settings-row:last-child {
  border-bottom: none;
}
.settings-section { display: flex; flex-direction: column; gap: 10px; }
.settings-section-title { display: flex; align-items: baseline; justify-content: space-between; padding: 0 3px; }
.settings-section-title h3 { font-size: 16px; }
.settings-section-title > span { color: var(--text-faint); font-size: 9px; font-weight: 700; letter-spacing: .12em; }
.settings-row > span:first-child { display: flex; flex-direction: column; gap: 4px; }
.settings-row strong { font-size: 13px; font-weight: 600; }
.settings-row small { color: var(--text-soft); font-size: 11.5px; }
.member-pill { display: inline-flex; width: fit-content; margin-top: 9px; padding: 5px 9px; border-radius: 99px; background: var(--accent-soft); color: var(--accent-ink); font-size: 10.5px; font-weight: 600; }
.verified-badge { display: grid; place-items: center; width: 29px; height: 29px; margin-left: auto; border-radius: 50%; background: var(--mint-soft); color: var(--success-ink); font-weight: 800; }
.settings-value { color: var(--text); font-size: 13px; font-weight: 700; }
.settings-value i { color: var(--text-soft); font-size: 11px; font-style: normal; font-weight: 500; }
.settings-link { text-decoration: none; }
.settings-link span, .chevron { color: var(--text-faint); font-size: 22px; line-height: .8; }
.settings-nav-row { display: flex; align-items: center; }
.settings-nav-row:hover strong { color: var(--accent-ink); }
.status-pill { display: inline-flex; align-items: center; gap: 7px; padding: 6px 9px; border-radius: 99px; background: var(--mint-soft); color: var(--success-ink); font-size: 10.5px; font-weight: 700; }
.status-pill span { width: 6px; height: 6px; border-radius: 50%; background: var(--mint); }
.privacy-note { display: flex; gap: 12px; padding: 15px 17px; border: 1px solid var(--line); border-radius: var(--radius); background: var(--surface-2); }
.privacy-icon { display: grid; place-items: center; flex: 0 0 30px; height: 30px; border-radius: 10px; background: var(--accent-soft); color: var(--accent-ink); font-size: 20px; }
.privacy-note strong { font-size: 12.5px; }
.privacy-note p { margin-top: 4px; color: var(--text-soft); font-size: 11.5px; line-height: 1.5; }
@media (max-width: 760px) {
  .view { gap: 16px; }
  .settings-card { padding: 18px; border-radius: 20px; }
  .settings-avatar { width: 50px; height: 50px; font-size: 17px; }
  .settings-row { gap: 12px; }
  .settings-row small { max-width: 230px; }
}
</style>
