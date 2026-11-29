import Papa from 'papaparse'

// M-Pesa statement exports use these column names (Safaricom's standard
// "Statement" CSV/Excel export). We detect it by header match and map it
// into the same shape as a generic import row.
const MPESA_HEADERS = ['Receipt No.', 'Completion Time', 'Details', 'Paid In', 'Withdrawn']

function looksLikeMpesa(fields) {
  return MPESA_HEADERS.every((h) => fields.includes(h))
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

// Returns { rows: [{ title, amount, transaction_cost, type, category, date, note, code, include }],
//           format: 'mpesa' | 'generic' }
export function parseTransactionsCsv(fileText) {
  const parsed = Papa.parse(fileText, { header: true, skipEmptyLines: true })
  const fields = parsed.meta.fields || []

  if (looksLikeMpesa(fields)) {
    return { format: 'mpesa', rows: mergeMpesaCharges(parsed.data.map(mapMpesaRow).filter(Boolean)) }
  }
  return { format: 'generic', rows: parsed.data.map(mapGenericRow).filter(Boolean) }
}

function mapMpesaRow(row) {
  const paidIn = parseAmount(row['Paid In'])
  const withdrawn = Math.abs(parseAmount(row['Withdrawn'])) // some exports sign withdrawals
  if (!paidIn && !withdrawn) return null

  const completion = (row['Completion Time'] || '').trim() // "2026-07-14 10:32:11"
  const details = row['Details']?.trim() || 'M-Pesa transaction'
  const code = (row['Receipt No.'] || '').trim().toUpperCase()
  return {
    title: details,
    amount: paidIn || withdrawn,
    transaction_cost: 0,
    type: paidIn ? 'income' : 'expense',
    category: 'M-Pesa',
    date: normalizeDate(completion.split(' ')[0]),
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

function mapGenericRow(row) {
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

  return {
    title: title.trim(),
    amount: Math.abs(amount),
    type,
    category: get('category') || 'Uncategorized',
    date: normalizeDate(get('date')),
    note: get('note', 'memo') || '',
    include: true,
  }
}

function normalizeDate(value) {
  if (!value) return new Date().toISOString().slice(0, 10)
  const d = new Date(value)
  if (isNaN(d)) return new Date().toISOString().slice(0, 10)
  return d.toISOString().slice(0, 10)
}
