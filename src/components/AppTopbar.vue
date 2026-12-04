<script setup>
import { useRoute } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { useUiStore } from '../stores/ui'
import { useNotificationsStore } from '../stores/notifications'
import Icon from './Icon.vue'
import NotificationsPanel from './NotificationsPanel.vue'
import logo from '../assets/Logo.png'

const route = useRoute()
const auth = useAuthStore()
const ui = useUiStore()
const notifications = useNotificationsStore()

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
      <div class="profile-chip">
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
  padding: 22px 36px;
  background: var(--canvas);
  position: sticky;
  top: 0;
  z-index: 5;
}
.bell-btn {
  position: relative;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 9px;
  padding: 9px;
  color: var(--text-soft);
  display: flex;
}
.bell-btn:hover {
  color: var(--text);
}
.profile-chip {
  display: flex;
  align-items: center;
  gap: 9px;
  padding-left: 4px;
  border-left: 1px solid var(--line);
}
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
  background: var(--mint);
  color: var(--ink);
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
  width: 220px;
  padding: 9px 12px 9px 33px;
  border-radius: 9px;
  border: 1px solid var(--line);
  background: #fff;
  font-size: 13px;
  color: var(--text);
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
    padding: 12px 16px;
    padding-top: max(12px, env(safe-area-inset-top, 0px));
  }
  .topbar-logo {
    display: flex;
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
    border-left: 0;
    padding-left: 0;
  }
}
</style>
