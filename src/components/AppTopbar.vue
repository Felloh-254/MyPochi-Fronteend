<script setup>
import { onBeforeUnmount, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { useUiStore } from '../stores/ui'
import { useNotificationsStore } from '../stores/notifications'
import Icon from './Icon.vue'
import NotificationsPanel from './NotificationsPanel.vue'
import SignOutButton from './SignOutButton.vue'
import ThemeToggle from './ThemeToggle.vue'
import logo from '../assets/Logo.png'

const route = useRoute()
const auth = useAuthStore()
const ui = useUiStore()
const notifications = useNotificationsStore()

// The avatar is the account button. Phones get the "More" sheet (account,
// every page, sign out); larger screens get a small menu under the avatar.
const menuOpen = ref(false)
const menuEl = ref(null)

function onAvatar() {
  if (window.matchMedia('(max-width: 760px)').matches) {
    ui.moreSheetOpen = true
    return
  }
  menuOpen.value ? closeMenu() : openMenu()
}

function onOutside(event) {
  if (menuEl.value && !menuEl.value.contains(event.target)) closeMenu()
}
function onKey(event) {
  if (event.key === 'Escape') closeMenu()
}
function openMenu() {
  menuOpen.value = true
  document.addEventListener('pointerdown', onOutside)
  document.addEventListener('keydown', onKey)
}
function closeMenu() {
  menuOpen.value = false
  document.removeEventListener('pointerdown', onOutside)
  document.removeEventListener('keydown', onKey)
}
onBeforeUnmount(closeMenu)

const todayLabel = new Date().toLocaleDateString('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
})
</script>

<template>
  <header class="topbar">
    <button class="menu-toggle" @click="ui.mobileNavOpen = !ui.mobileNavOpen" aria-label="Toggle menu">
      <Icon name="menu" size="18" />
    </button>
    <router-link to="/dashboard" class="topbar-logo" aria-label="MyPochi home">
      <img :src="logo" alt="MyPochi" width="120" height="60" />
    </router-link>
    <div class="date-context">
      <span class="eyebrow">Today</span>
      <p>{{ todayLabel }}</p>
    </div>
    <div class="topbar-actions">
      <div v-if="route.name === 'dashboard' || route.name === 'transactions'" class="search">
        <Icon name="search" size="15" />
        <input v-model="ui.searchQuery" placeholder="Search transactions" />
      </div>
      <button class="bell-btn" @click="ui.notificationsPanelOpen = !ui.notificationsPanelOpen" aria-label="Notifications">
        <Icon name="bell" size="17" />
        <span v-if="notifications.count" class="bell-badge">{{ notifications.count }}</span>
      </button>
      <ThemeToggle />
      <div ref="menuEl" class="profile-wrap">
      <button
        type="button"
        class="profile-chip"
        aria-haspopup="true"
        :aria-expanded="menuOpen || ui.moreSheetOpen"
        aria-label="Your account"
        @click="onAvatar"
      >
        <img
          v-if="auth.user?.avatar || auth.user?.avatar_url || auth.user?.picture"
          :src="auth.user.avatar || auth.user.avatar_url || auth.user.picture"
          :alt="`${auth.user?.name || 'User'} profile photo`"
          class="profile-avatar"
        />
        <div v-else class="profile-avatar profile-initials">{{ auth.initials }}</div>
        <div class="profile-details">
          <strong>{{ auth.user?.name || 'User' }}</strong>
          <span>{{ auth.user?.email }}</span>
        </div>
        <Icon name="chevronRight" size="14" class="profile-caret" />
      </button>
      <Transition name="menu">
        <div v-if="menuOpen" class="account-menu" role="menu">
          <div class="account-menu-head">
            <strong>{{ auth.user?.name || 'Your account' }}</strong>
            <span>{{ auth.user?.email }}</span>
          </div>
          <router-link to="/settings" class="account-menu-item" role="menuitem" @click="closeMenu">
            <Icon name="settings" size="16" /> Settings
          </router-link>
          <router-link to="/phone-sync" class="account-menu-item" role="menuitem" @click="closeMenu">
            <Icon name="mobile" size="16" /> Phone sync
          </router-link>
          <div class="account-menu-foot"><SignOutButton /></div>
        </div>
      </Transition>
      </div>
    </div>
    <NotificationsPanel v-if="ui.notificationsPanelOpen" />
  </header>
</template>

<style scoped>
.topbar {
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 16px 36px;
  background: var(--glass);
  -webkit-backdrop-filter: saturate(1.6) blur(14px);
  backdrop-filter: saturate(1.6) blur(14px);
  border-bottom: 1px solid color-mix(in srgb, var(--line) 70%, transparent);
  position: sticky;
  top: 0;
  z-index: 5;
}
.bell-btn {
  position: relative;
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  padding: 0;
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: 12px;
  color: var(--text-soft);
  transition: color 0.2s ease, background 0.2s ease, border-color 0.2s ease;
}
.bell-btn:hover {
  color: var(--text);
  background: var(--surface-2);
  border-color: var(--line-strong);
}
.profile-wrap {
  position: relative;
}
.profile-chip {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 4px 8px 4px 4px;
  border: 1px solid transparent;
  border-radius: 999px;
  background: transparent;
  text-align: left;
  transition: background 0.15s ease, border-color 0.15s ease;
}
.profile-chip:hover,
.profile-chip[aria-expanded='true'] {
  border-color: var(--line);
  background: var(--card);
}
.profile-caret {
  color: var(--text-faint);
  transform: rotate(90deg);
  transition: transform 0.15s ease;
}
.profile-chip[aria-expanded='true'] .profile-caret {
  transform: rotate(-90deg);
}
.account-menu {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: 20;
  width: 260px;
  padding: 8px;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: var(--card);
  box-shadow: var(--shadow-lg);
}
.account-menu-head {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 10px 10px;
  border-bottom: 1px solid var(--line);
  margin-bottom: 6px;
}
.account-menu-head strong { font-size: 14px; color: var(--text); }
.account-menu-head span { overflow: hidden; font-size: 12px; color: var(--text-soft); text-overflow: ellipsis; white-space: nowrap; }
.account-menu-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px;
  border-radius: 9px;
  color: var(--text);
  font-size: 13.5px;
  font-weight: 500;
  text-decoration: none;
}
.account-menu-item:hover { background: var(--surface-2); }
.account-menu-item svg { color: var(--text-soft); }
.account-menu-foot { margin-top: 6px; padding-top: 8px; border-top: 1px solid var(--line); }
.account-menu-foot :deep(.sign-out-btn) { min-height: 42px; font-size: 14px; }
.menu-enter-active, .menu-leave-active { transition: opacity 0.15s ease, transform 0.15s ease; }
.menu-enter-from, .menu-leave-to { opacity: 0; transform: translateY(-4px); }
.profile-avatar {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
}
.profile-initials {
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, var(--violet), var(--teal));
  color: #fff;
  font-family: 'Space Grotesk', sans-serif;
  font-size: 12px;
  font-weight: 700;
}
.profile-details {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.profile-details strong,
.profile-details span {
  max-width: 150px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.profile-details strong {
  color: var(--text);
  font-size: 12.5px;
}
.profile-details span {
  color: var(--text-soft);
  font-size: 11px;
}
.bell-badge {
  position: absolute;
  top: -5px;
  right: -5px;
  background: var(--rose);
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  min-width: 16px;
  height: 16px;
  border-radius: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 3px;
}
.menu-toggle {
  display: none;
  background: none;
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 8px;
}
.topbar-logo {
  /* Phones only — the sidebar carries the logo on larger screens. */
  display: none;
  flex-shrink: 0;
  align-items: center;
  border-radius: 8px;
}
.topbar-logo img {
  display: block;
  /* The artwork has transparent padding; trim it so the wordmark itself sits
     ~30px tall and lines up with the page gutter. */
  width: 120px;
  height: 60px;
  margin: -14px -8px -14px -8px;
  object-fit: contain;
}
.date-context {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.date-context p {
  font-size: 12.5px;
  color: var(--text-soft);
}
.topbar-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 12px;
}
.search {
  position: relative;
  color: var(--text-faint);
}
.search svg {
  position: absolute;
  left: 11px;
  top: 50%;
  transform: translateY(-50%);
}
.search input {
  width: 240px;
  height: 40px;
  padding: 0 12px 0 34px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--card);
  font-size: 13px;
  color: var(--text);
  transition: border-color 0.2s ease, box-shadow 0.2s ease, width 0.3s var(--ease);
}
.search input:focus {
  outline: none;
  border-color: var(--violet);
  box-shadow: var(--ring);
}
@media (min-width: 1100px) {
  .search input:focus { width: 300px; }
}
.search input::placeholder {
  color: var(--text-faint);
}

@media (max-width: 760px) {
  /* Phones use the bottom bar's "More" button for the menu. */
  .menu-toggle {
    display: none;
  }
  .topbar {
    gap: 12px;
    padding: 10px 16px;
    padding-top: max(10px, env(safe-area-inset-top, 0px));
  }
  .topbar-logo {
    display: flex;
  }
  .topbar-logo img {
    filter: var(--logo-filter);
  }
  .topbar-actions {
    flex: 1 1 auto;
    min-width: 0;
    justify-content: flex-end;
    gap: 10px;
  }
  .search {
    flex: 0 1 170px;
    min-width: 0;
  }
  .search input {
    width: 100%;
  }
  .date-context {
    display: none;
  }
  .profile-details {
    display: none;
  }
  .profile-chip {
    padding: 0;
    border: 0;
    background: none;
  }
  .profile-chip:hover,
  .profile-chip[aria-expanded='true'] {
    background: none;
  }
  .profile-caret {
    display: none;
  }
  /* 44px touch target around the 36px avatar. */
  .profile-avatar {
    width: 36px;
    height: 36px;
    box-shadow: 0 0 0 4px var(--canvas), 0 0 0 5px var(--line);
  }
  .profile-wrap {
    display: grid;
    place-items: center;
    min-width: 44px;
    min-height: 44px;
  }

}
</style>
