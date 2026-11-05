const BASE_URL = import.meta.env.VITE_API_URL

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function request(path, { method = 'GET', body, auth = true, idempotencyKey } = {}) {
  const headers = { 'Content-Type': 'application/json' }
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
      body: body !== undefined ? JSON.stringify(body) : undefined,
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
  if (method !== "GET" && !path.startsWith("/api/auth/")) {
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
  // getBudgetHistory: (months = 6) => request(`/api/budgets/history?months=${months}`),
  copyBudgets: (month) => request('/api/budgets/copy', {
    method: 'POST',
    body: { month }
  }),

  getAccounts: () => request('/api/accounts'),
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
  createIncome: ({ idempotency_key, ...body } = {}) => request('/api/transactions/income', {
    method: 'POST',
    body,
    idempotencyKey: idempotency_key,
  }),
  createExpense: ({ idempotency_key, ...body } = {}) => request('/api/transactions/expense', {
    method: 'POST',
    body,
    idempotencyKey: idempotency_key,
  }),
  createTransfer: ({ idempotency_key, ...body } = {}) => request('/api/transactions/transfer', {
    method: 'POST',
    body,
    idempotencyKey: idempotency_key,
  }),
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

  getSummary: () => request('/api/summary'),
}
