import { defineStore } from 'pinia'
import { api, resetSessionSignal } from '../services/api'

// setTimeout overflows past ~24.8 days; longer waits are re-armed in steps.
const MAX_TIMER_MS = 2_147_000_000
// Treat a token as expired slightly early so a request never races its expiry.
const EXPIRY_SKEW_MS = 15_000

// Reads the `exp` claim of a JWT (seconds) as milliseconds. The signature is
// not checked here: the server does that. This only tells the UI when to stop.
export function tokenExpiry(token) {
  try {
    const part = token.split('.')[1]
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/'))
    const exp = JSON.parse(json).exp
    return typeof exp === 'number' ? exp * 1000 : null
  } catch {
    return null
  }
}

const notices = {
  expired: {
    tone: 'warning',
    icon: 'clock',
    title: 'Your session expired',
    message: 'For your security, we signed you out. Sign in again to pick up where you left off.',
  },
  signedOut: {
    tone: 'info',
    icon: 'check',
    title: "You've signed out",
    message: 'See you soon. Your data is safe and waiting for you.',
  },
}

let expiryTimer = null

// Remembered on the device after any sign-in, and kept after signing out, so
// a returning user opens on sign-in (email filled in) instead of the welcome
// cards. Only the email is kept: never the token or the password.
const LAST_EMAIL_KEY = 'mypochi_last_email'

// Users already signed in before this was added have no remembered email yet:
// take it from their saved account so they too skip the welcome cards later.
try {
  const saved = JSON.parse(localStorage.getItem('mypochi_user') || 'null')
  if (!localStorage.getItem(LAST_EMAIL_KEY) && saved?.email) localStorage.setItem(LAST_EMAIL_KEY, saved.email)
} catch {
  // unreadable saved user: nothing to remember
}

export function lastSignedInEmail() {
  return localStorage.getItem(LAST_EMAIL_KEY) || ''
}

export function hasSignedInOnDevice() {
  return !!lastSignedInEmail()
}

export const useAuthStore = defineStore('auth', {
  state: () => ({
    token: localStorage.getItem('mypochi_token') || null,
    user: JSON.parse(localStorage.getItem('mypochi_user') || 'null'),
    loading: false,
    error: null,
    // Shown on the sign-in screen after a session ends: { tone, icon, title, message, email }.
    sessionNotice: null,
  }),

  getters: {
    isAuthenticated: (state) => !!state.token,
    initials: (state) => {
      if (!state.user?.name) return '?'
      return state.user.name
        .split(' ')
        .map((p) => p[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    },
  },

  actions: {
    login(email, password) {
      return this._authenticate(() => api.login({ email, password }), 'We could not sign you in. Please try again.')
    },

    register(email, password, name) {
      return this._authenticate(() => api.register({ email, password, name }), 'We could not create your account. Please try again.')
    },

    googleLogin(credential) {
      return this._authenticate(() => api.googleLogin({ credential }), 'Google sign-in did not work. Please try again.')
    },

    async _authenticate(call, fallback) {
      this.loading = true
      this.error = null
      try {
        this._setSession(await call())
      } catch (e) {
        this.error = e.message || fallback
        throw e
      } finally {
        this.loading = false
      }
    },

    // True when the stored token is past (or about to pass) its expiry.
    isExpired() {
      if (!this.token) return false
      const exp = tokenExpiry(this.token)
      return exp !== null && Date.now() >= exp - EXPIRY_SKEW_MS
    },

    clearSession() {
      clearTimeout(expiryTimer)
      expiryTimer = null
      this.token = null
      this.user = null
      this.error = null
      localStorage.removeItem('mypochi_token')
      localStorage.removeItem('mypochi_user')
    },

    // The session ran out (token expired or the server refused it). The
    // email is kept so the sign-in form can be filled in for them.
    expireSession() {
      if (!this.token) return
      const email = this.user?.email || ''
      this.clearSession()
      this.sessionNotice = { ...notices.expired, email }
    },

    logout() {
      this.clearSession()
      this.sessionNotice = { ...notices.signedOut, email: '' }
    },

    dismissNotice() {
      this.sessionNotice = null
    },

    // Arms a timer that ends the session the moment the token expires, so the
    // user is taken to sign-in instead of meeting failed requests. Timers do
    // not run while a phone sleeps, so App also calls checkExpiry() on resume.
    watchExpiry() {
      clearTimeout(expiryTimer)
      expiryTimer = null
      const exp = this.token ? tokenExpiry(this.token) : null
      if (exp === null) return
      const wait = exp - EXPIRY_SKEW_MS - Date.now()
      if (wait <= 0) {
        this.checkExpiry()
        return
      }
      expiryTimer = setTimeout(() => this.watchExpiry(), Math.min(wait, MAX_TIMER_MS))
    },

    // Signals the app (see App.vue) if the session is over. Returns true then.
    checkExpiry() {
      if (!this.isExpired()) return false
      window.dispatchEvent(new CustomEvent('auth:unauthorized', { detail: { reason: 'expired' } }))
      return true
    },

    _setSession(data) {
      this.token = data.token
      this.user = data.user
      this.sessionNotice = null
      localStorage.setItem('mypochi_token', data.token)
      localStorage.setItem('mypochi_user', JSON.stringify(data.user))
      if (data.user?.email) localStorage.setItem(LAST_EMAIL_KEY, data.user.email)
      resetSessionSignal()
      this.watchExpiry()
    },
  },
})
