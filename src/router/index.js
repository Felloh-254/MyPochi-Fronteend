import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { useAccountsStore } from '../stores/accounts'
import { useBudgetsStore } from '../stores/budgets'
import { useGoalsStore } from '../stores/goals'
import { useRecurringStore } from '../stores/recurring'
import { useSummaryStore } from '../stores/summary'
import { useTransactionsStore } from '../stores/transactions'
import { useUiStore } from '../stores/ui'
import { useMpesaStore } from '../stores/mpesa'
import { resetUserStores } from '../stores/reset'

const routeLoaders = {
  accounts: () => Promise.all([useAccountsStore().fetch(), useTransactionsStore().fetch()]),
  // The budgeted-vs-spent chart reads summary.monthly_data; there is no
  // separate budgets history endpoint.
  budgets: () => Promise.all([useBudgetsStore().fetch(), useSummaryStore().fetch()]),
  dashboard: () => Promise.all([
    useBudgetsStore().fetch(),
    useTransactionsStore().fetch(),
    useSummaryStore().fetch(),
    useAccountsStore().fetch(),
  ]),
  goals: () => useGoalsStore().fetch(),
  import: () => useAccountsStore().fetch(),
  inbox: () => Promise.all([useMpesaStore().fetch(), useAccountsStore().fetch(), useTransactionsStore().fetch()]),
  insights: () => Promise.all([
    useTransactionsStore().fetch(),
    useBudgetsStore().fetch(),
    useSummaryStore().fetch(),
  ]),
  recurring: () => Promise.all([useRecurringStore().fetch(), useAccountsStore().fetch()]),
  reports: () => Promise.all([
    useTransactionsStore().fetch(),
    useAccountsStore().fetch(),
    useBudgetsStore().fetch(),
  ]),
  settings: () => useBudgetsStore().fetch(),
  transactions: () => Promise.all([
    useTransactionsStore().fetch(),
    useBudgetsStore().fetch(),
    useAccountsStore().fetch(),
  ]),
}

const routes = [
  {
    path: '/',
    redirect: () => (useAuthStore().isAuthenticated ? '/dashboard' : '/login'),
  },
  {
    path: '/login',
    name: 'login',
    component: () => import('../views/LoginView.vue'),
    meta: { title: 'Sign in', authMode: 'login' },
    beforeEnter: (to) => {
      if (to.query.mode === 'register') {
        const { mode, ...rest } = to.query
        return { name: 'register', query: rest, replace: true }
      }
    },
  },
  {
    path: '/register',
    name: 'register',
    component: () => import('../views/LoginView.vue'),
    meta: { title: 'Create account', authMode: 'register' },
  },
  { path: '/signup', redirect: '/register' },
  // Old links to the former "Unauthorized" page land on sign-in instead.
  { path: '/unauthorized', redirect: '/login' },
  {
    path: '/dashboard',
    name: 'dashboard',
    component: () => import('../views/DashboardView.vue'),
    meta: { title: 'Dashboard', requiresAuth: true, loadData: 'dashboard' },
  },
  {
    path: '/accounts',
    name: 'accounts',
    component: () => import('../views/AccountsView.vue'),
    meta: { title: 'Accounts', requiresAuth: true, loadData: 'accounts' },
  },
  {
    path: '/budgets',
    name: 'budgets',
    component: () => import('../views/BudgetsView.vue'),
    meta: { title: 'Budgets', requiresAuth: true, loadData: 'budgets' },
  },
  {
    path: '/recurring',
    name: 'recurring',
    component: () => import('../views/RecurringView.vue'),
    meta: { title: 'Recurring', requiresAuth: true, loadData: 'recurring' },
  },
  {
    path: '/goals',
    name: 'goals',
    component: () => import('../views/GoalsView.vue'),
    meta: { title: 'Goals', requiresAuth: true, loadData: 'goals' },
  },
  {
    path: '/transactions',
    name: 'transactions',
    component: () => import('../views/TransactionsView.vue'),
    meta: { title: 'Transactions', requiresAuth: true, loadData: 'transactions' },
  },
  {
    path: '/insights',
    name: 'insights',
    component: () => import('../views/InsightsView.vue'),
    meta: { title: 'Insights', requiresAuth: true, loadData: 'insights' },
  },
  {
    path: '/reports',
    name: 'reports',
    component: () => import('../views/ReportsView.vue'),
    meta: { title: 'Reports', requiresAuth: true, loadData: 'reports' },
  },
  {
    path: '/inbox',
    name: 'inbox',
    component: () => import('../views/InboxView.vue'),
    meta: { title: 'M-Pesa', requiresAuth: true, loadData: 'inbox' },
  },
  {
    path: '/fundraisers',
    name: 'fundraisers',
    component: () => import('../views/FundraisersView.vue'),
    meta: { title: 'Fundraisers', requiresAuth: true },
  },
  {
    path: '/fundraisers/:id(\\d+)',
    name: 'fundraiser',
    component: () => import('../views/FundraiserView.vue'),
    meta: { title: 'Fundraiser', requiresAuth: true },
  },
  {
    path: '/phone-sync',
    name: 'phone-sync',
    component: () => import('../views/PhoneSyncView.vue'),
    meta: { title: 'Phone sync', requiresAuth: true },
  },
  {
    path: '/import',
    name: 'import',
    component: () => import('../views/ImportView.vue'),
    meta: { title: 'Import', requiresAuth: true, loadData: 'import' },
  },
  {
    path: '/settings',
    name: 'settings',
    component: () => import('../views/SettingsView.vue'),
    meta: { title: 'Settings', requiresAuth: true, loadData: 'settings' },
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

// Only in-app paths are followed after sign-in, never another site.
export function safeRedirect(value) {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : '/dashboard'
}

router.beforeEach((to) => {
  const auth = useAuthStore()

  // An expired token is caught here, before the screen opens, so the user
  // goes straight to sign-in instead of seeing a page full of failed loads.
  if (auth.isAuthenticated && auth.isExpired()) {
    auth.expireSession()
    resetUserStores()
  }

  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    const query = to.fullPath && to.fullPath !== '/' && to.fullPath !== '/dashboard' ? { redirect: to.fullPath } : {}
    return { name: 'login', query }
  }

  if ((to.name === 'login' || to.name === 'register') && auth.isAuthenticated) {
    return safeRedirect(to.query.redirect)
  }
})

// Loads the data a page needs; App's "Try again" calls it for the current page.
export function loadRouteData(to = router.currentRoute.value) {
  const ui = useUiStore()
  ui.clearRouteDataError()

  if (!to.meta.requiresAuth || !useAuthStore().isAuthenticated) return Promise.resolve()

  const load = routeLoaders[to.meta.loadData]
  if (!load) return Promise.resolve()
  return load().catch((error) => {
    // A session that ended is handled by App (back to sign-in), not shown here.
    if (error?.code === 'session_expired') return
    ui.setRouteDataError({
      status: error?.status || 0,
      code: error?.code || 'request',
      message: error?.message || "We couldn't load this page.",
    })
  })
}

router.afterEach((to) => {
  loadRouteData(to)
})

export default router
