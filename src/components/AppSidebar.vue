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
.nav-item {
  position: relative;
}
.nav-badge {
  margin-left: auto;
  min-width: 18px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--rose);
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  line-height: 18px;
  text-align: center;
}
.nav-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.nav-group + .nav-group {
  margin-top: 10px;
}
.nav-group-title {
  padding: 6px 12px 4px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #6f6f9a;
}
.sidebar.collapsed .nav-group-title {
  display: none;
}
.sidebar.collapsed .nav-item .nav-badge {
  position: absolute;
  top: 4px;
  right: 6px;
  min-width: 8px;
  height: 8px;
  padding: 0;
  font-size: 0;
}
.sidebar {
  width: 248px;
  flex-shrink: 0;
  background: var(--ink);
  color: #fff;
  display: flex;
  flex-direction: column;
  padding: 24px 16px;
  position: sticky;
  top: 0;
  height: 100vh;
  overflow-x: hidden;
  transition: width 0.2s ease, padding 0.2s ease;
}
.sidebar.collapsed {
  width: 76px;
  padding-left: 12px;
  padding-right: 12px;
}
.brand {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  padding: 4px 40px 28px 8px;
}
.brand-mark {
  width: 100%;
  max-width: 100%;
  min-width: 0;
  height: auto;
  display: block;
  filter: brightness(0) invert(1);
  transition: width 0.2s ease;
}
.collapse-toggle {
  position: absolute;
  top: 4px;
  right: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 1px solid #45456f;
  border-radius: 7px;
  background: transparent;
  color: #b9b9dc;
  cursor: pointer;
}
.collapse-toggle:hover {
  background: var(--ink-2);
  color: #fff;
}

/* Close (X) button: hidden by default (desktop), shown on mobile when open */
.close-toggle {
  display: none;
  position: absolute;
  top: 4px;
  right: 0;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 1px solid #45456f;
  border-radius: 7px;
  background: transparent;
  color: #b9b9dc;
  cursor: pointer;
}
.close-toggle:hover {
  background: var(--ink-2);
  color: #fff;
}

.sidebar.collapsed .brand {
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 4px 0 28px;
}
.sidebar.collapsed .collapse-toggle {
  position: static;
}
.sidebar.collapsed .brand-mark {
  width: 42px;
  max-width: 42px;
  overflow: hidden;
}

.nav {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-top: 8px;
  overflow-y: auto;
  min-height: 0;
}
.nav-item {
  display: flex;
  align-items: center;
  gap: 11px;
  background: transparent;
  border: none;
  color: #b9b9dc;
  padding: 10px 12px;
  border-radius: 9px;
  font-size: 13.5px;
  font-weight: 500;
  text-align: left;
  text-decoration: none;
  transition:
    background 0.15s ease,
    color 0.15s ease;
}
.nav-item:hover {
  background: var(--ink-2);
  color: #fff;
}
.nav-item.active {
  background: var(--violet);
  color: #fff;
}
.sidebar.collapsed .nav-item {
  justify-content: center;
  padding-left: 10px;
  padding-right: 10px;
}
.sidebar.collapsed .nav-item span {
  display: none;
}
.sidebar-signout,
.sidebar-signout-icon {
  margin-top: auto;
  padding-top: 12px;
  border-top: 1px solid #2c2c55;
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
  .brand { padding-bottom: 14px; }
  .nav-item { padding-top: 7px; padding-bottom: 7px; }
  .nav-group + .nav-group { margin-top: 4px; }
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
    transition: transform 0.2s ease;
  }
  .sidebar.collapsed {
    width: 248px;
    padding-left: 16px;
    padding-right: 16px;
  }
  .sidebar.collapsed .brand {
    flex-direction: row;
    padding-left: 8px;
    padding-right: 8px;
  }
  .sidebar.collapsed .brand-mark {
    width: 190px;
  }
  .sidebar.collapsed .nav-item {
    justify-content: flex-start;
    padding-left: 12px;
    padding-right: 12px;
  }
  .sidebar.collapsed .nav-item span {
    display: block;
  }

  /* On mobile: hide the desktop collapse toggle, show the X when nav is open */
  .collapse-toggle {
    display: none;
  }
  .sidebar.nav-open .close-toggle {
    display: inline-flex;
  }

  .sidebar.nav-open {
    transform: translateX(0);
    box-shadow: 0 0 0 100vmax rgba(20, 20, 43, 0.4);
  }
}
</style>
