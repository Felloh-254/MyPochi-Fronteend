# MyPochi — frontend

A Vue 3 SPA for MyPochi, a personal finance app: accounts, budgets (by
month), recurring transactions, savings goals, insights, reports, and CSV
import — wired to a Go/Postgres API (see the companion `budgetapp`
backend project). Currency is KES throughout.

## Stack

- **Vue 3** — `<script setup>` SFCs throughout
- **Vue Router 4** — route-based views with an auth guard
- **Pinia** — one store per domain
- **Chart.js** + **vue-chartjs** — line, doughnut, and bar charts
- **PapaParse** — CSV parsing for the Import view (generic + M-Pesa statement format)
- **Vite** — dev server + build

## Features

- **Accounts** — M-Pesa, bank, cash, savings wallets; balance derived from starting balance + linked transactions
- **Budgets** — assigned per month, with a period switcher, "copy last month" action, and a budgeted-vs-spent comparison chart
- **Recurring transactions** — daily/weekly/monthly schedules (rent, salary, subscriptions), with a "post now" action that creates a real transaction and rolls the next run date forward
- **Goals** — target amount + deadline, progress ring, contributions that optionally post as a real transaction
- **Transactions** — quick-entry ledger with type filters, search, and account links
- **Insights** — savings rate, month-over-month spend, highest categories, spending by weekday — all derived client-side from existing data, no extra endpoints needed
- **Reports** — date-range CSV export, and a print-friendly report view (Print → Save as PDF)
- **Notifications** — budget-limit, upcoming-bill, and goal-deadline alerts, derived from the same stores (bell icon in the topbar)
- **M-Pesa inbox** — M-Pesa messages (pasted here for now; sent automatically by the Android app later) are recorded by the backend. Unclear ones wait for a one-tap category, and "Remember" teaches the app a payee. Accounts show whether their balance matches the latest M-Pesa SMS, with a one-tap fix.
- **Loans** — Fuliza and lenders such as Tala, Branch and Hustler Fund are loan accounts showing what you owe. Borrowing is not counted as income.
- **Fundraisers (harambee)** — create a fundraiser, add pledges, record contributions (cash, bank or M-Pesa) and expenses with receipt links, and see who has paid in full, partly or not at all. Payments from pledgers' phones are recorded automatically by phone sync, and personal M-Pesa transactions can be moved in. Treasurers can help record. Fundraiser money never shows up in your personal totals.
- **Import** — upload a CSV; auto-detects a generic format or an M-Pesa statement export, lets you review/edit rows before bulk-importing

## Project layout

```
src/
  main.js               app entrypoint
  App.vue                 layout shell (sidebar + topbar + router-view) + global modal
  router/index.js          routes + auth guard
  stores/
    auth.js, accounts.js, budgets.js, transactions.js, recurring.js,
    goals.js, summary.js, notifications.js, ui.js
  services/
    api.js                 fetch wrapper — the only place that knows API routes
    chartSetup.js             Chart.js component registration
  components/              cards, rows, modals, Icon set, charts/
  views/                   Dashboard, Accounts, Budgets, Recurring, Goals,
                            Transactions, Insights, Reports, Import, Settings, Login
  utils/                   format, budget, period, recurring, goals, csvExport, csvImport
  styles/
    tokens.css               design tokens + shared primitives + print rules
```

## Setup

```bash
npm install
# Set VITE_API_URL and VITE_GOOGLE_CLIENT_ID in .env
npm run dev
```

The app does not include or generate sample account, transaction, budget,
recurring, or goal records. It loads those records from the configured API.
When a data request fails, the affected store is cleared and the error is
shown; the app does not switch to dummy data. Login and registration also
require the API.

## Android app

The same app runs on Android through Capacitor, with a native plugin that records M-Pesa SMS automatically. The APK is built in GitHub Actions, so no Android SDK is needed locally. See **[ANDROID.md](./ANDROID.md)** for setup, installing on your phone, and Play Store notes.

## Build

```bash
npm run build     # outputs to dist/
npm run preview    # serve the production build locally
```

## Backend routes this frontend uses

All routes live in `src/services/api.js`, which mirrors the backend router.

```
POST       /api/auth/register | /api/auth/login | /api/auth/google { credential }
GET        /api/me

GET/POST   /api/accounts           PUT/DELETE /api/accounts/:id
GET        /api/budgets?month=YYYY-MM
POST       /api/budgets            PUT/DELETE /api/budgets/:id
POST       /api/budgets/copy       { month }
GET        /api/transactions?limit=…
POST       /api/transactions/income | /expense | /transfer   (Idempotency-Key header)
DELETE     /api/transactions/:id
GET/POST   /api/recurring          PUT/DELETE /api/recurring/:id
POST       /api/recurring/:id/pause | /api/recurring/:id/resume | /api/recurring/run
GET/POST   /api/goals              PUT/DELETE /api/goals/:id
POST       /api/goals/:id/contribute   { amount }
GET        /api/summary?month=YYYY-MM
POST       /api/mpesa/messages        { account_id?, messages: [{ sender, body, received_at }] }
GET        /api/mpesa/pending         POST /api/mpesa/pending/:id/approve   DELETE /api/mpesa/pending/:id
GET/POST   /api/mpesa/rules           DELETE /api/mpesa/rules/:id
GET/PUT    /api/mpesa/settings        POST /api/mpesa/accounts/:id/adjust
GET/POST   /api/devices               DELETE /api/devices/:id      (connected phones)
GET/POST   /api/fundraisers           GET/PUT/DELETE /api/fundraisers/:id
POST       /api/fundraisers/:id/{members,pledges,contributions,expenses,move-transaction}
PUT/DELETE /api/fundraisers/:id/pledges/:pid   DELETE …/contributions/:cid   POST …/contributions/:cid/match
```

M-Pesa transactions are keyed as `mpesa:<RECEIPT CODE>` (see `mpesaIdempotencyKey` in
`src/utils/csvImport.js`), so CSV imports, SMS capture and Daraja callbacks never record
the same transaction twice. `VITE_GOOGLE_CLIENT_ID` must match the backend's `GOOGLE_CLIENT_ID`.

Transactions now also accept an `account_id` field. The quick-entry modal asks only for the transaction type, amount, account, date, and—when relevant—an optional fee (or source/destination accounts for transfers). Description and notes remain optional under **Add a note or details**. The API supplies safe defaults when optional fields are omitted.

See [TRANSACTION_UX.md](./TRANSACTION_UX.md) for the interaction decisions and the backend compatibility note behind the simplified transaction flow.
