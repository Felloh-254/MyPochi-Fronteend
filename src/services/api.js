const BASE_URL = import.meta.env.VITE_API_URL

// The absolute API URL, also handed to the Android app for background sync.
export const API_BASE_URL = BASE_URL

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

// `notify: false` suppresses the global success toast, e.g. for bulk imports
// that report one summary instead of a toast per row.
async function request(path, { method = 'GET', body, auth = true, idempotencyKey, notify = true } = {}) {
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData
  const headers = isFormData ? {} : { 'Content-Type': 'application/json' }
  if (auth) {
    const token = localStorage.getItem('mypochi_token')
    if (token) headers.Authorization = `Bearer ${token}`
  }

  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey
  }

  let res
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
    })
  } catch (networkErr) {
    throw new ApiError(`Could not reach the API at ${BASE_URL}`, 0)
  }

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      localStorage.removeItem('mypochi_token')
      localStorage.removeItem('mypochi_user')
      window.dispatchEvent(
        new CustomEvent('auth:unauthorized', {
          detail: {
            status: res.status,
            message: data.error || 'Your session has expired. Please sign in again.',
          },
        }),
      )
    }

    throw new ApiError(data.error || `Request failed (${res.status})`, res.status)
  }
  if (notify && method !== "GET" && !path.startsWith("/api/auth/")) {
    const segment = path.split("?")[0].split("/").filter(Boolean).at(1)
    const labels = { transactions: "Transaction", accounts: "Account", budgets: "Budget", goals: "Goal", recurring: "Recurring transaction" }
    const label = labels[segment] || "Activity"
    let message = `${label} saved successfully`
    if (method === "POST" && segment === "goals" && path.includes("/contribute")) message = "Goal contribution added"
    else if (method === "POST") message = `${label} created successfully`
    else if (method === "DELETE") message = `${label} deleted successfully`
    window.dispatchEvent(new CustomEvent("app:success", { detail: { message } }))
  }
  return data
}

// Mirrors the routes registered backend.
export const api = {
  register: (payload) => request('/api/auth/register', {
    method: 'POST',
    body: payload,
    auth: false
  }),
  login: (payload) => request('/api/auth/login', {
    method: 'POST',
    body: payload,
    auth: false
  }),
  googleLogin: (payload) => request('/api/auth/google', {
    method: 'POST',
    body: payload,
    auth: false,
  }),
  me: () => request('/api/me'),

  getBudgets: (month) => request(`/api/budgets${month ? `?month=${month}` : ''}`),
  createBudget: (payload) => request('/api/budgets', {
    method: 'POST',
    body: payload
  }),
  updateBudget: (id, payload) => request(`/api/budgets/${id}`, {
    method: 'PUT',
    body: payload
  }),
  deleteBudget: (id) => request(`/api/budgets/${id}`, {
    method: 'DELETE'
  }),
  copyBudgets: (month) => request('/api/budgets/copy', {
    method: 'POST',
    body: { month }
  }),

  getAccounts: () => request('/api/accounts'),
  // Only allowed while the account has no transactions (e.g. before a first import).
  setOpeningBalance: (id, balance) => request(`/api/accounts/${id}/opening-balance`, { method: 'PUT', body: { balance }, notify: false }),
  createAccount: (payload) => request('/api/accounts', {
    method: 'POST',
    body: payload
  }),
  updateAccount: (id, payload) => request(`/api/accounts/${id}`, {
    method: 'PUT',
    body: payload
  }),
  deleteAccount: (id) => request(`/api/accounts/${id}`, {
    method: 'DELETE'
  }),

  getTransactions: (query = '') => request(`/api/transactions${query}`),
  createIncome: ({ idempotency_key, notify, ...body } = {}) => request('/api/transactions/income', {
    method: 'POST',
    body,
    idempotencyKey: idempotency_key,
    notify,
  }),
  createExpense: ({ idempotency_key, notify, ...body } = {}) => request('/api/transactions/expense', {
    method: 'POST',
    body,
    idempotencyKey: idempotency_key,
    notify,
  }),
  createTransfer: ({ idempotency_key, notify, ...body } = {}) => request('/api/transactions/transfer', {
    method: 'POST',
    body,
    idempotencyKey: idempotency_key,
    notify,
  }),
  createAccountMovement: ({ idempotency_key, notify, ...body } = {}) => request('/api/transactions/account-movement', {
    method: 'POST',
    body,
    idempotencyKey: idempotency_key,
    notify,
  }),
  // Send title, date and note every time: the server replaces all three.
  updateTransaction: (id, payload) => request(`/api/transactions/${id}`, { method: 'PUT', body: payload, notify: false }),
  deleteTransaction: (id) => request(`/api/transactions/${id}`, {
    method: 'DELETE'
  }),

  getRecurring: () => request('/api/recurring'),
  createRecurring: (payload) => request('/api/recurring', {
    method: 'POST',
    body: payload
  }),
  updateRecurring: (id, payload) => request(`/api/recurring/${id}`, {
    method: 'PUT',
    body: payload
  }),
  deleteRecurring: (id) => request(`/api/recurring/${id}`, {
    method: 'DELETE'
  }),
  pauseRecurring: (id) => request(`/api/recurring/${id}/pause`, { method: 'POST' }),
  resumeRecurring: (id) => request(`/api/recurring/${id}/resume`, { method: 'POST' }),
  runRecurring: () => request('/api/recurring/run', { method: 'POST' }),

  getGoals: () => request('/api/goals'),
  createGoal: (payload) => request('/api/goals', {
    method: 'POST',
    body: payload
  }),
  updateGoal: (id, payload) => request(`/api/goals/${id}`, {
    method: 'PUT',
    body: payload
  }),
  deleteGoal: (id) => request(`/api/goals/${id}`, {
    method: 'DELETE'
  }),
  contributeToGoal: (id, payload) => request(`/api/goals/${id}/contribute`, {
    method: 'POST',
    body: payload
  }),

  // ---- M-Pesa SMS ingest ----
  ingestMpesa: (payload) => request('/api/mpesa/messages', { method: 'POST', body: payload, notify: false }),
  importMpesaStatement: (file, pin, accountId) => {
    const body = new FormData()
    body.append('file', file)
    if (pin) body.append('pin', pin)
    if (accountId) body.append('account_id', String(accountId))
    return request('/api/mpesa/statements', { method: 'POST', body, notify: false })
  },
  // Any bank's statement PDF -> { headers, rows, preamble }. The server reads
  // the table and discards the file; nothing is stored.
  extractStatement: (file, password) => {
    const body = new FormData()
    body.append('file', file)
    if (password) body.append('password', password)
    return request('/api/statements/extract', { method: 'POST', body, notify: false })
  },
  // Statement imports run in the background on the server; poll for progress.
  getMpesaImports: () => request('/api/mpesa/statements'),
  getMpesaImport: (id) => request(`/api/mpesa/statements/${id}`),
  getMpesaPending: () => request('/api/mpesa/pending'),
  approveMpesaPending: (id, payload) => request(`/api/mpesa/pending/${id}/approve`, { method: 'POST', body: payload, notify: false }),
  dismissMpesaPending: (id) => request(`/api/mpesa/pending/${id}`, { method: 'DELETE', notify: false }),
  getMpesaRules: () => request('/api/mpesa/rules'),
  saveMpesaRule: (payload) => request('/api/mpesa/rules', { method: 'POST', body: payload, notify: false }),
  deleteMpesaRule: (id) => request(`/api/mpesa/rules/${id}`, { method: 'DELETE', notify: false }),
  getMpesaSettings: () => request('/api/mpesa/settings'),
  saveMpesaSettings: (payload) => request('/api/mpesa/settings', { method: 'PUT', body: payload, notify: false }),
  // Records inbox items that no longer need an answer and matches balances to M-Pesa.
  refreshMpesa: () => request('/api/mpesa/refresh', { method: 'POST', notify: false }),

  // ---- connected phones (background SMS sync) ----
  getDevices: () => request('/api/devices'),
  registerDevice: (payload) => request('/api/devices', { method: 'POST', body: payload, notify: false }),
  revokeDevice: (id) => request(`/api/devices/${id}`, { method: 'DELETE', notify: false }),

  // ---- fundraisers (harambee) ----
  getFundraisers: () => request('/api/fundraisers'),
  getFundraiser: (id) => request(`/api/fundraisers/${id}`),
  createFundraiser: (payload) => request('/api/fundraisers', { method: 'POST', body: payload, notify: false }),
  updateFundraiser: (id, payload) => request(`/api/fundraisers/${id}`, { method: 'PUT', body: payload, notify: false }),
  deleteFundraiser: (id) => request(`/api/fundraisers/${id}`, { method: 'DELETE', notify: false }),
  addFundMember: (id, payload) => request(`/api/fundraisers/${id}/members`, { method: 'POST', body: payload, notify: false }),
  removeFundMember: (id, userId) => request(`/api/fundraisers/${id}/members/${userId}`, { method: 'DELETE', notify: false }),
  addPledge: (id, payload) => request(`/api/fundraisers/${id}/pledges`, { method: 'POST', body: payload, notify: false }),
  updatePledge: (id, pid, payload) => request(`/api/fundraisers/${id}/pledges/${pid}`, { method: 'PUT', body: payload, notify: false }),
  deletePledge: (id, pid) => request(`/api/fundraisers/${id}/pledges/${pid}`, { method: 'DELETE', notify: false }),
  addContribution: (id, payload) => request(`/api/fundraisers/${id}/contributions`, { method: 'POST', body: payload, notify: false }),
  deleteContribution: (id, cid) => request(`/api/fundraisers/${id}/contributions/${cid}`, { method: 'DELETE', notify: false }),
  matchContribution: (id, cid, pledgeId) => request(`/api/fundraisers/${id}/contributions/${cid}/match`, { method: 'POST', body: { pledge_id: pledgeId || 0 }, notify: false }),
  addFundExpense: (id, payload) => request(`/api/fundraisers/${id}/expenses`, { method: 'POST', body: payload, notify: false }),
  deleteFundExpense: (id, eid) => request(`/api/fundraisers/${id}/expenses/${eid}`, { method: 'DELETE', notify: false }),
  moveToFundraiser: (id, transactionId) => request(`/api/fundraisers/${id}/move-transaction`, { method: 'POST', body: { transaction_id: transactionId }, notify: false }),

  getSummary: (month) => request(`/api/summary${month ? `?month=${month}` : ''}`),
}
