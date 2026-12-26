import { defineStore } from 'pinia'

export const useUiStore = defineStore('ui', {
  state: () => ({
    theme: localStorage.getItem('mypochi_theme') === 'dark' ? 'dark' : 'light',
    mobileNavOpen: false,
    moreSheetOpen: false, // phone "More" menu (MoreSheet)
    sidebarCollapsed: false,
    txnModalOpen: false,
    editingTxn: null, // transaction shown in the edit sheet
    budgetModalOpen: false,
    accountModalOpen: false,
    recurringModalOpen: false,
    goalModalOpen: false,
    contributeModalOpen: false,
    contributeGoalId: null,
    notificationsPanelOpen: false,
    searchQuery: '',
    routeDataError: null,
    toastMessage: "",
  }),

  actions: {
    // Pass the click event to grow the new theme out of the button that was
    // pressed (View Transitions API); other browsers get a short crossfade.
    toggleTheme(event) {
      const next = this.theme === 'dark' ? 'light' : 'dark'
      const apply = () => {
        this.theme = next
        localStorage.setItem('mypochi_theme', next)
        document.documentElement.dataset.theme = next
        document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next === 'dark' ? '#0a0b12' : '#f4f5fa')
      }
      const root = document.documentElement
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      if (reduced) return apply()
      if (!document.startViewTransition) {
        root.classList.add('theme-fade')
        apply()
        setTimeout(() => root.classList.remove('theme-fade'), 320)
        return
      }
      const x = event?.clientX ?? window.innerWidth - 40
      const y = event?.clientY ?? 40
      const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
      const transition = document.startViewTransition(apply)
      transition.ready
        .then(() => {
          root.animate(
            { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
            { duration: 480, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', pseudoElement: '::view-transition-new(root)' },
          )
        })
        .catch(() => {})
    },
    showToast(message) {
      this.toastMessage = message
      clearTimeout(this._toastTimeout)
      this._toastTimeout = setTimeout(() => { this.toastMessage = ""; this._toastTimeout = null }, 3200)
    },
    setRouteDataError(error) {
      this.routeDataError = error
    },
    clearRouteDataError() {
      this.routeDataError = null
    },

    // ---- mobile nav ----
    openMobileNav() {
      this.mobileNavOpen = true
    },
    closeMobileNav() {
      this.mobileNavOpen = false
    },
    toggleMobileNav() {
      this.mobileNavOpen = !this.mobileNavOpen
    },

    openTxnModal() {
      this.txnModalOpen = true
    },
    openEditTxn(transaction) {
      this.editingTxn = transaction
    },
    openBudgetModal() {
      this.budgetModalOpen = true
    },
    openAccountModal() {
      this.accountModalOpen = true
    },
    openRecurringModal() {
      this.recurringModalOpen = true
    },
    openGoalModal() {
      this.goalModalOpen = true
    },
    openContributeModal(goalId) {
      this.contributeGoalId = goalId
      this.contributeModalOpen = true
    },
  },
})
