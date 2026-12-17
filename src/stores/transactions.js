import { defineStore } from 'pinia'
import { api, ApiError } from '../services/api'
// NOTE: no top-level import of './accounts' here — it's loaded lazily inside
// _refreshAccounts to avoid a circular dependency between the two stores.

const PAGE_SIZE = 200
const MAX_PAGES = 20 // 4,000 transactions ≈ a year of heavy M-Pesa use
const HISTORY_MONTHS = 12

function localMonth(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

// First day of the month `n` months back, as YYYY-MM-DD (local time).
function monthsAgoStart(n) {
  const d = new Date()
  d.setDate(1)
  d.setMonth(d.getMonth() - (n - 1))
  return `${localMonth(d)}-01`
}

export const useTransactionsStore = defineStore('transactions', {
  state: () => ({
    items: [],
    loading: false,
    error: null,
  }),

  getters: {
    sorted: (state) => {
      const items = Array.isArray(state.items) ? state.items : []
      return [...items].sort((a, b) => new Date(b.date) - new Date(a.date))
    },
    recent: (state) => {
      const items = Array.isArray(state.items) ? state.items : []
      return [...items].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 6)
    },
    // "This month" totals (the dashboard and savings rate label them so).
    thisMonth: (state) => {
      const items = Array.isArray(state.items) ? state.items : []
      const month = localMonth()
      return items.filter((t) => String(t.date || '').startsWith(month))
    },
    totalIncome() {
      return this.thisMonth
        .filter((t) => t.type === 'income')
        .reduce((s, t) => s + (t.amount || 0), 0)
    },
    totalExpenses() {
      return this.thisMonth
        .reduce((total, t) => {
          const transactionCost = Number(t.transaction_cost) || 0
          if (t.type === 'expense') return total + (Number(t.amount) || 0) + transactionCost
          if (t.type === 'transfer') return total + transactionCost
          return total
        }, 0)
    },
    balance() {
      return this.totalIncome - this.totalExpenses
    },
  },

  actions: {
    async fetch() {
      this.loading = true
      this.error = null
      try {
        // Load the last 12 months page by page. The API caps a page at 200,
        // and SMS sync easily records more than that in a month.
        const since = monthsAgoStart(HISTORY_MONTHS)
        let items = []
        for (let page = 0; page < MAX_PAGES; page++) {
          const payload = await api.getTransactions(`?limit=${PAGE_SIZE}&offset=${page * PAGE_SIZE}&start_date=${since}`)
          const batch = Array.isArray(payload)
            ? payload
            : Array.isArray(payload?.items)
              ? payload.items
              : Array.isArray(payload?.transactions)
                ? payload.transactions
                : []
          items = items.concat(batch)
          if (batch.length < PAGE_SIZE) break
        }

        // Normalize transaction details and list items for consistent display.
        items = items.map((t) => {
          const transaction = t.transaction ?? t
          const entries = t.entries ?? transaction.entries ?? []
          const categories = t.categories ?? transaction.categories ?? []
          return {
            ...t,
            ...transaction,
            account_id: transaction.account_id
              ?? transaction.from_account_id
              ?? entries[0]?.account_id
              ?? null,
            amount: transaction.amount ?? t.amount ?? Math.abs(entries[0]?.amount ?? 0),
            transaction_cost: Number(transaction.transaction_cost ?? t.transaction_cost) || 0,
            category: transaction.category ?? categories[0]?.name ?? '',
            entries,
            categories,
          }
        })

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

    // Call this after any mutation that changes account balances.
    // Lazy import avoids a top-level circular dependency with accounts.js.
    async _refreshAccounts() {
      try {
        const { useAccountsStore } = await import('./accounts')
        await useAccountsStore().fetch()
      } catch (e) {
        // Don't fail the transaction if the refresh fails — the write
        // already succeeded. Log it so the UI can retry if needed.
        console.error('[transactions] account refresh after mutation failed:', e)
      }
    },

    // options.idempotencyKey: pass a stable key (e.g. `mpesa:<CODE>`) so the
    //   same real-world transaction is never recorded twice. Defaults to a
    //   random key, which only protects against double-submits.
    // options.notify: false skips the per-write success toast.
    // options.refreshAccounts: false lets bulk callers refresh once at the end.
    async create(payload, { idempotencyKey = crypto.randomUUID(), notify = true, refreshAccounts = true } = {}) {
      this.loading = true
      this.error = null
      try {
        const { type, ...rest } = payload

        let created
        if (payload.movement === 'in' || payload.movement === 'out') {
          created = await api.createAccountMovement({
            title: rest.title,
            amount: rest.amount,
            account_id: rest.account_id,
            direction: payload.movement,
            date: rest.date,
            note: rest.note,
            source: rest.source,
            idempotency_key: idempotencyKey,
            notify,
          })
        } else if (type === 'income') {
          created = await api.createIncome({ ...rest, idempotency_key: idempotencyKey, notify })
        } else if (type === 'expense') {
          created = await api.createExpense({ ...rest, idempotency_key: idempotencyKey, notify })
        } else if (type === 'transfer') {
          created = await api.createTransfer({ ...rest, idempotency_key: idempotencyKey, notify })
        } else {
          throw new ApiError('Unknown transaction type', 400)
        }

        const transaction = created.transaction ?? created
        const entries = created.entries ?? transaction.entries ?? []
        const categories = created.categories ?? transaction.categories ?? []
        const enriched = {
          ...created,
          ...transaction,
          account_id: transaction.account_id
            ?? transaction.from_account_id
            ?? entries[0]?.account_id
            ?? null,
          amount: transaction.amount ?? Math.abs(entries[0]?.amount ?? 0),
          transaction_cost: Number(transaction.transaction_cost) || 0,
          category: transaction.category ?? categories[0]?.name ?? '',
          entries,
          categories,
        }

        this.items.unshift(enriched)

        if (refreshAccounts) await this._refreshAccounts()   // <-- auto-refetch balances
        return enriched
      } catch (e) {
        this.error = e.message
        throw e
      } finally {
        this.loading = false
      }
    },

    // Changes a transaction's title, category or note in place.
    async update(transaction, changes) {
      const next = { ...transaction, ...changes }
      await api.updateTransaction(transaction.id, {
        title: next.title,
        date: String(next.date || '').slice(0, 10),
        note: next.note || '',
        ...(next.type !== 'transfer' && next.category ? { category: next.category } : {}),
      })
      const i = this.items.findIndex((t) => t.id === transaction.id)
      if (i > -1) this.items[i] = { ...this.items[i], ...changes }
    },

    async remove(id) {
      await api.deleteTransaction(id)
      this.items = this.items.filter((t) => t.id !== id)
      await this._refreshAccounts()   // <-- reversal changes balances
    },
  },
})