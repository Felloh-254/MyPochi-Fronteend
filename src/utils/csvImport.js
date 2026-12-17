// Mappers for M-Pesa statement exports (Safaricom's CSV/Excel "Statement",
// columns Receipt No., Completion Time, Details, Paid In, Withdrawn) and
// generic CSV files. Bank statements are in bankStatement.js.

import { detectDayFirst, parseStatementDate } from './bankStatement'

// "0797890877" / "+254797890877" / "254797890877" -> "254797890877".
export function msisdn(value) {
  const digits = String(value || '').replace(/\D/g, '')
  if (/^0[17]\d{8}$/.test(digits)) return '254' + digits.slice(1)
  if (/^254[17]\d{8}$/.test(digits)) return digits
  return null
}

function parseAmount(value) {
  if (!value) return 0
  return Number(String(value).replace(/,/g, '').trim()) || 0
}

// The idempotency key every capture path (SMS, CSV, Daraja) uses for an
// M-Pesa transaction, so the same transaction is only ever recorded once.
export function mpesaIdempotencyKey(code) {
  const c = String(code || '').trim().toUpperCase()
  return c ? `mpesa:${c}` : null
}

// M-Pesa statement export rows (objects keyed by the export's headers),
// oldest first, with each "... Charge" row folded into its payment.
export function mpesaRowsFromRecords(records) {
  return mergeMpesaCharges(records.map(mapMpesaRow).filter(Boolean))
}

// Generic CSV rows: title, amount, type, category, date, note.
export function genericRowsFromRecords(records) {
  const dateOf = (row) => row[Object.keys(row).find((k) => k.trim().toLowerCase() === 'date')]
  const dayFirst = detectDayFirst(records.map(dateOf))
  return records.map((row) => mapGenericRow(row, dayFirst)).filter(Boolean)
}

export function looksLikeGeneric(headers) {
  const set = new Set(headers.map((h) => String(h).trim().toLowerCase()))
  return ['title', 'description', 'name'].some((h) => set.has(h)) && ['amount', 'value'].some((h) => set.has(h))
}

function mapMpesaRow(row) {
  const paidIn = parseAmount(row['Paid In'])
  const withdrawn = Math.abs(parseAmount(row['Withdrawn'])) // some exports sign withdrawals
  if (!paidIn && !withdrawn) return null
  const status = String(row['Transaction Status'] || row['Status'] || '').trim().toLowerCase()
  if (status && !/^(?:completed?|success)/.test(status)) return null // failed or cancelled

  const completion = (row['Completion Time'] || '').trim() // "2026-07-14 10:32:11"
  const details = row['Details']?.trim() || 'M-Pesa transaction'
  const code = (row['Receipt No.'] || '').trim().toUpperCase()
  return {
    title: details,
    amount: paidIn || withdrawn,
    transaction_cost: 0,
    type: paidIn ? 'income' : 'expense',
    category: 'M-Pesa',
    date: parseStatementDate(completion) || normalizeDate(completion.split(' ')[0]),
    sortKey: completion,
    note: code ? `M-Pesa ${code}` : '',
    code,
    isCharge: !paidIn && /\bcharge\b/i.test(details),
    include: true,
  }
}

// Statements list the fee as its own "... Charge" row sharing the receipt
// number of the payment. Fold it into that payment's transaction_cost so the
// result matches what the SMS parser produces for the same transaction.
// Rows come back oldest first, so balances build up in the order they happened.
function mergeMpesaCharges(rows) {
  const mainByCode = new Map()
  for (const r of rows) {
    if (!r.isCharge && r.type === 'expense' && r.code && !mainByCode.has(r.code)) mainByCode.set(r.code, r)
  }
  const out = []
  for (const r of rows) {
    const main = r.isCharge && mainByCode.get(r.code)
    if (main) {
      main.transaction_cost += r.amount
      continue
    }
    if (r.isCharge) r.category = 'Fees'
    out.push(r)
  }
  return out
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
    .map(({ sortKey, isCharge, ...row }) => row)
}

function mapGenericRow(row, dayFirst) {
  // Accepts common header variants case-insensitively.
  const get = (...keys) => {
    for (const k of Object.keys(row)) {
      if (keys.includes(k.trim().toLowerCase())) return row[k]
    }
    return ''
  }

  const title = get('title', 'description', 'name')
  const amountRaw = get('amount', 'value')
  if (!title || !amountRaw) return null

  const amount = parseAmount(amountRaw)
  const explicitType = get('type')?.toLowerCase()
  const type = explicitType === 'income' || explicitType === 'expense' ? explicitType : amount < 0 ? 'expense' : 'income'

  const date = parseStatementDate(get('date'), dayFirst)
  return {
    title: title.trim(),
    amount: Math.abs(amount),
    type,
    category: get('category') || 'Uncategorized',
    date: date || new Date().toISOString().slice(0, 10),
    note: get('note', 'memo') || '',
    // Never import under a guessed date without the user agreeing to it.
    include: Boolean(date),
    ...(date ? {} : { hint: 'No readable date; today’s date would be used' }),
  }
}

function normalizeDate(value) {
  if (!value) return new Date().toISOString().slice(0, 10)
  const d = new Date(value)
  if (isNaN(d)) return new Date().toISOString().slice(0, 10)
  return d.toISOString().slice(0, 10)
}
