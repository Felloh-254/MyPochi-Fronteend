import { defineStore } from 'pinia'
import { api, ApiError } from '../services/api'

export const useAccountsStore = defineStore('accounts', {
  state: () => ({
    items: [],
    loading: false,
    error: null,
  }),

  getters: {
    // Balance comes straight from the backend.
    // The backend updates account_balances transactionally (with a version
    // column), so it is the single source of truth. Do NOT add transaction
    // netting here — that double-counts every ledger entry.
    balanceFor: (state) => (accountId) => {
      const items = Array.isArray(state.items) ? state.items : []
      const account = items.find((a) => a.id === accountId)
      if (!account) return 0
      return account.balance ?? account.starting_balance ?? 0
    },

    // Net worth: loan balances are negative, so they reduce the total.
    // Fuliza owed and money invested (Ziidi, M-Shwari...) are kept inside
    // their M-Pesa line, so they are added here explicitly.
    totalBalance() {
      const items = Array.isArray(this.items) ? this.items : []
      return items.reduce((sum, a) => sum + this.balanceFor(a.id)
        - Number(a.fuliza_outstanding || 0) + Number(a.invested_balance || 0), 0)
    },

    // Money invested across all lines (Ziidi, M-Shwari, money market funds).
    totalInvested: (state) => (Array.isArray(state.items) ? state.items : [])
      .reduce((sum, a) => sum + Number(a.invested_balance || 0), 0),

    // Total currently owed across loan accounts, as a positive number.
    totalOwed: (state) => (Array.isArray(state.items) ? state.items : [])
      .filter((a) => a.type === 'loan')
      .reduce((sum, a) => sum + Math.max(0, -(a.balance || 0)), 0)
      + (Array.isArray(state.items) ? state.items : []).reduce((sum, a) => sum + Number(a.fuliza_outstanding || 0), 0),

    // App balance minus the latest balance reported by SMS. null when no SMS
    // has reported a balance; |drift| < 1 shilling is treated as matching.
    driftFor: (state) => (accountId) => {
      const a = (Array.isArray(state.items) ? state.items : []).find((x) => x.id === accountId)
      if (!a || a.reported_balance == null) return null
      // held_balance: fundraiser money sitting in this account (it is part
      // of what the SMS reports, but kept out of your own balance).
      return Math.round(((a.balance || 0) + (a.held_balance || 0) - a.reported_balance) * 100) / 100
    },

    mpesaAccounts: (state) => (Array.isArray(state.items) ? state.items : []).filter((a) => a.provider === 'mpesa'),
  },

  actions: {
    async fetch() {
      this.loading = true
      this.error = null
      try {
        const payload = await api.getAccounts()
        const items = Array.isArray(payload)
          ? payload
          : Array.isArray(payload?.items)
            ? payload.items
            : Array.isArray(payload?.accounts)
              ? payload.accounts
              : []
        this.items = items
      } catch (e) {
        this.items = []
        this.error = e.message
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
          throw e
        }
        throw e
      } finally {
        this.loading = false
      }
    },

    async create(payload) {
      this.loading = true
      this.error = null
      try {
        const created = await api.createAccount(payload)
        this.items.push(created)
        return created
      } catch (e) {
        this.error = e.message || 'Could not create account.'
        throw e
      } finally {
        this.loading = false
      }
    },

    async update(id, payload) {
      this.loading = true
      this.error = null
      try {
        const updated = await api.updateAccount(id, payload)
        const idx = this.items.findIndex((a) => a.id === id)
        if (idx > -1) this.items[idx] = updated
        return updated
      } catch (e) {
        this.error = e.message || 'Could not update account.'
        throw e
      } finally {
        this.loading = false
      }
    },

    async remove(id) {
      await api.deleteAccount(id)
      this.items = this.items.filter((a) => a.id !== id)
    },
  },
})
