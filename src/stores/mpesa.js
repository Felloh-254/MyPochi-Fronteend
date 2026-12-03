import { defineStore } from 'pinia'
import { api } from '../services/api'

// Splits pasted text into individual M-Pesa messages. Each confirmation
// starts with a 10-character transaction code, so a new message begins
// wherever one appears at the start of a line.
export function splitMessages(text) {
  const lines = String(text || '').split(/\r?\n/)
  const out = []
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed) continue
    if (/^[A-Z0-9]{10}\s+confirmed/i.test(trimmed) || !out.length) out.push(trimmed)
    else out[out.length - 1] += ' ' + trimmed
  }
  return out
}

export const useMpesaStore = defineStore('mpesa', {
  state: () => ({
    pending: [],
    rules: [],
    settings: { review_all: false },
    lastResult: null,
    // The statement import being followed: a job from the server
    // ({ id, status, processed, total, posted, ... }). Kept after it
    // finishes so the summary stays visible until dismissed.
    importJob: null,
    loading: false,
    error: null,
  }),

  getters: {
    importActive: (state) => ['queued', 'running'].includes(state.importJob?.status),
    importPercent: (state) => {
      const job = state.importJob
      if (!job?.total) return 0
      return Math.min(100, Math.round((job.processed / job.total) * 100))
    },

    reviewCount: (state) => state.pending.filter((p) => p.reason === 'review').length,
    waitingCount: (state) => state.pending.filter((p) => p.reason === 'waiting').length,

    // How inbox items will move an M-Pesa account once saved. Mirrors
    // mpesaEffect in the backend (internal/service/mpesa_service.go).
    pendingNetFor: (state) => (accountId) => state.pending
      .filter((p) => p.account_id === accountId)
      .reduce((sum, p) => sum + messageEffect(p.kind, p.message), 0),
  },

  actions: {
    async fetch() {
      this.loading = true
      this.error = null
      try {
        const [pending, rules, settings] = await Promise.all([
          api.getMpesaPending(),
          api.getMpesaRules(),
          api.getMpesaSettings(),
        ])
        this.pending = (Array.isArray(pending) ? pending : []).map(withMessage)
        this.rules = Array.isArray(rules) ? rules : []
        this.settings = settings || { review_all: false }
      } catch (e) {
        this.error = e.message
        throw e
      } finally {
        this.loading = false
      }
    },

    async fetchPending() {
      const pending = await api.getMpesaPending()
      this.pending = (Array.isArray(pending) ? pending : []).map(withMessage)
    },

    // messages: [{ body, received_at? }]. Only text is sent; nothing else
    // from the phone leaves the device.
    async ingest(messages, accountId = null) {
      this.error = null
      const payload = {
        messages: messages.map((m) => ({
          sender: m.sender || 'MPESA',
          body: m.body,
          received_at: m.received_at || new Date().toISOString(),
        })),
      }
      if (accountId) payload.account_id = accountId
      const result = await api.ingestMpesa(payload)
      this.lastResult = result
      await this._afterChange()
      return result
    },

    // Uploads the PDF; the server reads it straight away (bad PIN or file
    // fails here) and imports the rows in the background.
    async importStatement(file, pin, accountId) {
      this.error = null
      const job = await api.importMpesaStatement(file, pin, accountId)
      this._followImport(job)
      return job
    },

    // After a reload or sign-in, pick up an import still running on the
    // server so its progress shows again.
    async resumeImport() {
      if (this.importActive) return
      try {
        const res = await api.getMpesaImports()
        const active = (res?.imports || []).find((j) => ['queued', 'running'].includes(j.status))
        if (active) this._followImport(active)
      } catch {
        // not critical: the import keeps running on the server either way
      }
    },

    dismissImport() {
      if (this.importActive) return
      this.importJob = null
    },

    // Stops polling, e.g. on sign-out. The server-side import is unaffected.
    stopImportPolling() {
      clearTimeout(this._importTimer)
      this._importTimer = null
    },

    _followImport(job) {
      this.stopImportPolling()
      this.importJob = job
      if (this.importActive) this._scheduleImportPoll()
    },

    _scheduleImportPoll() {
      // Poll less often while the tab is hidden.
      const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden'
      this._importTimer = setTimeout(() => this._pollImport(), hidden ? 15000 : 3000)
    },

    async _pollImport() {
      const id = this.importJob?.id
      if (!id) return
      let job
      try {
        job = await api.getMpesaImport(id)
      } catch (e) {
        if (e.status === 401 || e.status === 403 || e.status === 404) {
          this.importJob = null
          return
        }
        this._scheduleImportPoll() // network blip: try again
        return
      }
      if (this.importJob?.id !== id) return // replaced meanwhile
      this.importJob = job
      if (this.importActive) {
        this._scheduleImportPoll()
        return
      }
      this._importTimer = null
      await this._afterChange()
      const { useUiStore } = await import('./ui')
      useUiStore().showToast(
        job.status === 'done' ? 'M-Pesa statement import finished' : 'M-Pesa statement import failed',
      )
    },

    async approve(id, payload) {
      const result = await api.approveMpesaPending(id, payload)
      this.pending = this.pending.filter((p) => p.id !== id)
      if (payload.remember) this.rules = await api.getMpesaRules()
      await this._afterChange()
      return result
    },

    async dismiss(id) {
      await api.dismissMpesaPending(id)
      this.pending = this.pending.filter((p) => p.id !== id)
    },

    async saveRule(rule) {
      await api.saveMpesaRule(rule)
      this.rules = await api.getMpesaRules()
    },

    async deleteRule(id) {
      await api.deleteMpesaRule(id)
      this.rules = this.rules.filter((r) => r.id !== id)
    },

    async setReviewAll(value) {
      this.settings = await api.saveMpesaSettings({ review_all: value })
    },

    async adjust(accountId) {
      const result = await api.adjustMpesaBalance(accountId)
      await this._afterChange()
      return result
    },

    // Ingest can create transactions and accounts (Fuliza, loans, M-Shwari),
    // so refresh what other views show.
    async _afterChange() {
      const [{ useAccountsStore }, { useTransactionsStore }] = await Promise.all([
        import('./accounts'),
        import('./transactions'),
      ])
      await Promise.allSettled([
        this.fetchPending(),
        useAccountsStore().fetch(),
        useTransactionsStore().fetch(),
      ])
    },
  },
})

const INFLOW_KINDS = new Set(['received', 'deposit', 'from_mshwari', 'fuliza_draw'])

export function messageEffect(kind, message = {}) {
  const amount = Number(message.amount) || 0
  if (kind === 'reversal') return 0
  if (INFLOW_KINDS.has(kind)) return amount
  return -(amount + (Number(message.fee) || 0))
}

// App balance (plus inbox items, which the SMS balance already includes)
// minus the latest SMS balance. null when no SMS balance is known.
export function effectiveDrift(accountsStore, mpesaStore, accountId) {
  const raw = accountsStore.driftFor(accountId)
  if (raw == null) return null
  return Math.round((raw + mpesaStore.pendingNetFor(accountId)) * 100) / 100
}

function withMessage(p) {
  const message = typeof p.message === 'string' ? safeParse(p.message) : p.message || {}
  return { ...p, message }
}

function safeParse(s) {
  try {
    return JSON.parse(s)
  } catch {
    return {}
  }
}
