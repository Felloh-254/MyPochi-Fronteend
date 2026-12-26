<script setup>
import { useRoute } from 'vue-router'
import { useUiStore } from '../stores/ui'
import { useMpesaStore } from '../stores/mpesa'
import Icon from './Icon.vue'
import SignOutButton from './SignOutButton.vue'
import logo from '../assets/Logo.png'

const route = useRoute()
const ui = useUiStore()
const mpesa = useMpesaStore()

// Grouped by what people come to do, rather than one long flat list.
const navGroups = [
  { items: [{ to: '/dashboard', label: 'Dashboard', icon: 'dashboard' }] },
  {
    title: 'Money',
    items: [
      { to: '/transactions', label: 'Transactions', icon: 'transactions' },
      { to: '/inbox', label: 'M-Pesa', icon: 'inbox', badge: true },
      { to: '/accounts', label: 'Accounts', icon: 'wallet' },
    ],
  },
  {
    title: 'Plan',
    items: [
      { to: '/budgets', label: 'Budgets', icon: 'budgets' },
      { to: '/recurring', label: 'Recurring', icon: 'repeat' },
      { to: '/goals', label: 'Goals', icon: 'target' },
    ],
  },
  {
    title: 'Community',
    items: [{ to: '/fundraisers', label: 'Fundraisers', icon: 'users' }],
  },
  {
    title: 'Understand',
    items: [
      { to: '/insights', label: 'Insights', icon: 'trending' },
      { to: '/reports', label: 'Reports', icon: 'fileText' },
    ],
  },
  {
    title: 'Data',
    items: [
      { to: '/phone-sync', label: 'Phone sync', icon: 'mobile' },
      { to: '/import', label: 'Import CSV', icon: 'upload' },
      { to: '/settings', label: 'Settings', icon: 'settings' },
    ],
  },
]
</script>

<template>
  <aside class="sidebar no-print" :class="{ collapsed: ui.sidebarCollapsed, 'nav-open': ui.mobileNavOpen }">
    <div class="brand">
      <img :src="logo" alt="MyPochi logo" class="brand-mark" />

      <!-- Desktop collapse toggle (unchanged) -->
      <button
        class="collapse-toggle"
        type="button"
        :aria-label="ui.sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'"
        :title="ui.sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'"
        @click="ui.sidebarCollapsed = !ui.sidebarCollapsed"
      >
        <Icon :name="ui.sidebarCollapsed ? 'chevronRight' : 'chevronLeft'" size="16" />
      </button>

      <!-- Mobile close (X) button — only shown on small screens when nav is open -->
      <button
        class="close-toggle"
        type="button"
        aria-label="Close navigation"
        title="Close navigation"
        @click="ui.mobileNavOpen = false"
      >
        <Icon name="close" size="18" />
      </button>
    </div>

    <nav class="nav">
      <div v-for="(group, gi) in navGroups" :key="gi" class="nav-group">
        <div v-if="group.title" class="nav-group-title">{{ group.title }}</div>
        <router-link
          v-for="item in group.items"
          :key="item.to"
          :to="item.to"
          class="nav-item"
          :class="{ active: route.path === item.to || route.path.startsWith(item.to + '/') }"
          :title="ui.sidebarCollapsed ? item.label : undefined"
          @click="ui.mobileNavOpen = false"
        >
          <Icon :name="item.icon" />
          <span>{{ item.label }}</span>
          <span v-if="item.badge && mpesa.reviewCount" class="nav-badge" :aria-label="`${mpesa.reviewCount} to review`">{{ mpesa.reviewCount }}</span>
        </router-link>
      </div>
    </nav>

    <SignOutButton v-if="!ui.sidebarCollapsed" theme="dark" class="sidebar-signout" />
    <button
      v-else
      type="button"
      class="nav-item sidebar-signout-icon"
      title="Sign out"
      aria-label="Sign out"
      @click="ui.sidebarCollapsed = false"
    >
      <Icon name="logout" />
    </button>
  </aside>

  <div v-if="ui.mobileNavOpen" class="sidebar-backdrop" @click="ui.mobileNavOpen = false"></div>
</template>

<style scoped>
.sidebar {
  width: 252px;
  flex-shrink: 0;
  background: var(--sidebar-bg);
  border-right: 1px solid var(--sidebar-line);
  color: var(--sidebar-ink);
  display: flex;
  flex-direction: column;
  padding: 22px 14px 18px;
  position: sticky;
  top: 0;
  height: 100vh;
  height: 100dvh;
  overflow-x: hidden;
  transition: width 0.3s var(--ease), padding 0.3s var(--ease), transform 0.3s var(--ease);
}
.sidebar.collapsed {
  width: 78px;
  padding-left: 12px;
  padding-right: 12px;
}
.brand {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  padding: 0 40px 22px 10px;
}
.brand-mark {
  width: 150px;
  max-width: 100%;
  min-width: 0;
  height: auto;
  display: block;
  margin: -12px 0 -14px -6px;
  filter: var(--logo-filter);
  transition: width 0.3s var(--ease);
}
.collapse-toggle,
.close-toggle {
  position: absolute;
  top: 4px;
  right: 2px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 1px solid var(--sidebar-line);
  border-radius: 9px;
  background: var(--sidebar-bg);
  color: var(--sidebar-ink-soft);
  cursor: pointer;
  transition: background 0.2s ease, color 0.2s ease, border-color 0.2s ease;
}
.collapse-toggle:hover,
.close-toggle:hover {
  background: var(--sidebar-hover);
  color: var(--sidebar-ink);
}
.close-toggle {
  display: none;
  width: 34px;
  height: 34px;
}
.sidebar.collapsed .brand {
  flex-direction: column;
  align-items: center;
  gap: 14px;
  padding: 0 0 20px;
}
.sidebar.collapsed .collapse-toggle {
  position: static;
}
.sidebar.collapsed .brand-mark {
  width: 50px;
  margin: -6px 0;
}

.nav {
  display: flex;
  flex-direction: column;
  gap: 2px;
  overflow-y: auto;
  min-height: 0;
  margin: 0 -4px;
  padding: 0 4px;
  scrollbar-width: none;
}
.nav::-webkit-scrollbar { display: none; }
.nav-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.nav-group + .nav-group {
  margin-top: 12px;
}
.nav-group-title {
  padding: 6px 12px 5px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--sidebar-ink-soft);
  opacity: 0.8;
}
.sidebar.collapsed .nav-group-title {
  display: none;
}
.nav-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  background: transparent;
  border: none;
  color: var(--sidebar-ink-soft);
  padding: 9px 12px;
  border-radius: 11px;
  font-size: 13.5px;
  font-weight: 500;
  text-align: left;
  text-decoration: none;
  transition: background 0.2s ease, color 0.2s ease;
}
.nav-item svg {
  flex-shrink: 0;
  transition: transform 0.25s var(--ease);
}
.nav-item:hover {
  background: var(--sidebar-hover);
  color: var(--sidebar-ink);
}
.nav-item:hover svg {
  transform: translateX(1px);
}
.nav-item.active {
  background: var(--accent-soft);
  color: var(--accent-ink);
  font-weight: 600;
}
.nav-item.active::before {
  content: '';
  position: absolute;
  left: -14px;
  top: 9px;
  bottom: 9px;
  width: 3px;
  border-radius: 0 3px 3px 0;
  background: var(--violet);
}
.nav-badge {
  margin-left: auto;
  min-width: 20px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--rose);
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  line-height: 20px;
  text-align: center;
}
.sidebar.collapsed .nav-item {
  justify-content: center;
  padding-left: 10px;
  padding-right: 10px;
}
.sidebar.collapsed .nav-item.active::before {
  left: -12px;
}
.sidebar.collapsed .nav-item span {
  display: none;
}
.sidebar.collapsed .nav-item .nav-badge {
  display: block;
  position: absolute;
  top: 5px;
  right: 8px;
  min-width: 8px;
  height: 8px;
  padding: 0;
  font-size: 0;
}
.sidebar-signout,
.sidebar-signout-icon {
  margin-top: auto;
  padding-top: 12px;
  border-top: 1px solid var(--sidebar-line);
}
.sidebar-signout-icon {
  justify-content: center;
  border-radius: 0;
}
.sidebar-backdrop {
  position: fixed;
  inset: 0;
  z-index: -1;
}

/* Short laptop screens: tighter rows so every page and Sign out fit without scrolling. */
@media (min-width: 761px) and (max-height: 880px) {
  .brand { padding-bottom: 12px; }
  .nav-item { padding-top: 7px; padding-bottom: 7px; }
  .nav-group + .nav-group { margin-top: 6px; }
  .nav-group-title { padding-top: 4px; padding-bottom: 2px; }
}

@media (max-width: 760px) {
  .sidebar {
    position: fixed;
    left: 0;
    top: 0;
    bottom: 0;
    z-index: 40;
    transform: translateX(-100%);
  }
  .sidebar.collapsed {
    width: 252px;
    padding-left: 14px;
    padding-right: 14px;
  }
  .sidebar.collapsed .brand {
    flex-direction: row;
    padding: 0 40px 22px 10px;
  }
  .sidebar.collapsed .brand-mark {
    width: 150px;
  }
  .sidebar.collapsed .nav-item {
    justify-content: flex-start;
    padding-left: 12px;
    padding-right: 12px;
  }
  .sidebar.collapsed .nav-item span {
    display: block;
  }
  .collapse-toggle {
    display: none;
  }
  .sidebar.nav-open .close-toggle {
    display: inline-flex;
  }
  .sidebar.nav-open {
    transform: translateX(0);
    box-shadow: 0 0 0 100vmax var(--overlay);
  }
}
</style>
