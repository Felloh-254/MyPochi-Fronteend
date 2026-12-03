// Bank statements of any format, after they have been read into a table
// ({ headers, rows } — see statementTable.js). Columns are recognised by
// their header text, so a bank's PDF and its Excel export map the same way
// ("Narration" or "Transaction Details", "Money Out" or "Debit"...). When a
// header isn't recognised the user maps the columns once and it is
// remembered for that layout.

import { msisdn } from './csvImport'

export const ROLE_LABELS = {
  date: 'Date',
  details: 'Description',
  ref: 'Reference',
  debit: 'Money out',
  credit: 'Money in',
  amount: 'Amount (+/−)',
  balance: 'Balance',
}

// Mirrors headerRole in the backend (internal/statement/table.go).
export function headerRole(header) {
  const v = String(header ?? '').trim().toLowerCase()
  const has = (...words) => words.some((w) => v.includes(w))
  if (!v) return null
  if (has('balance')) return 'balance'
  if (has('date')) return 'date'
  if (has('debit', 'withdraw', 'money out', 'paid out', 'payments') || v === 'dr' || v === 'out') return 'debit'
  if (has('credit', 'deposit', 'money in', 'paid in', 'receipts', 'lodgement') || v === 'cr' || v === 'in') return 'credit'
  if (has('amount')) return 'amount'
  if (has('ref', 'cheque', 'receipt', 'serial')) return 'ref'
  if (has('detail', 'description', 'narration', 'narrative', 'particular', 'transaction', 'remarks')) return 'details'
  return null
}

// A row is a table header when it names a date, a money column and either a
// balance or a description (and holds no actual dates or amounts).
export function isHeaderRow(cells) {
  const filled = cells.map((c) => String(c ?? '').trim()).filter(Boolean)
  if (filled.length < 3) return false
  if (filled.some((c) => DATE_START_RE.test(c) || AMOUNT_RE.test(c))) return false
  const roles = new Set(filled.map(headerRole))
  const money = roles.has('debit') || roles.has('credit') || roles.has('amount')
  return roles.has('date') && money && (roles.has('balance') || roles.has('details'))
}

// { date, details: [i...], ref, debit, credit, amount, balance } as column
// indexes (null when absent).
export function autoMapping(headers, institution) {
  const m = { date: null, details: [], ref: null, debit: null, credit: null, amount: null, balance: null }
  const dates = []
  headers.forEach((h, i) => {
    const role = headerRole(h)
    if (role === 'date') dates.push(i)
    else if (role === 'details') m.details.push(i)
    else if (role && m[role] === null) m[role] = i
  })
  if (dates.length) {
    const lower = (i) => String(headers[i]).toLowerCase()
    // Equity's Excel export is keyed on Value Date; use it for the PDF too
    // so both formats produce the same transactions.
    const value = dates.find((i) => lower(i).includes('value'))
    const posted = dates.find((i) => /trans|txn|posting|post|book/.test(lower(i)))
    m.date = institution === 'equity' ? value ?? dates[0] : posted ?? dates[0]
  }
  return m
}

export function mappingComplete(m) {
  return m && m.date !== null && (m.debit !== null || m.credit !== null || m.amount !== null)
}

const MAPPING_KEY = 'mypochi_statement_mapping:'
const signature = (headers) => headers.map((h) => String(h).trim().toLowerCase()).join('|')

export function savedMapping(headers) {
  try {
    const raw = localStorage.getItem(MAPPING_KEY + signature(headers))
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function saveMapping(headers, mapping) {
  try {
    localStorage.setItem(MAPPING_KEY + signature(headers), JSON.stringify(mapping))
  } catch {
    // Storage may be unavailable (private window); the mapping just isn't remembered.
  }
}

// ---- values ----

const DATE_START_RE = /^\s*(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4}|\d{1,2}[\s\-/]*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s\-/,]*\d{2,4})/i
const AMOUNT_RE = /^\(?-?[\d,]+\.\d{2}\)?(?:\s*(?:CR|DR))?$/i
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 }

export function looksLikeDate(value) {
  return DATE_START_RE.test(String(value ?? ''))
}

// Signed amount: "1,234.50", "(1,234.50)", "-1234.5", "1,234.50 DR",
// "KES 1,234.50". Returns null for an empty cell.
export function parseMoney(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  let s = String(value ?? '').trim()
  if (!s || s === '-' || s === '—') return null
  let sign = 1
  if (/\bdr\.?$/i.test(s)) sign = -1
  s = s.replace(/\b(?:dr|cr)\.?$/i, '')
  if (/^\(.*\)$/.test(s.trim())) sign = -1
  s = s.replace(/[()]/g, '').replace(/[a-z\s,]/gi, '')
  if (s.startsWith('-')) {
    sign = -sign
    s = s.slice(1)
  }
  const n = Number(s)
  return s && Number.isFinite(n) ? sign * n : null
}

// Whether dd/mm (true) or mm/dd (false): any first part above 12 settles
// it, otherwise day-first as Kenyan banks print it.
export function detectDayFirst(values) {
  for (const v of values) {
    const m = String(v ?? '').trim().match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-]\d{2,4}/)
    if (!m) continue
    if (Number(m[1]) > 12) return true
    if (Number(m[2]) > 12) return false
  }
  return true
}

const pad = (n) => String(n).padStart(2, '0')
const fullYear = (y) => (y.length === 2 ? 2000 + Number(y) : Number(y))

// -> 'YYYY-MM-DD' or null.
export function parseStatementDate(value, dayFirst = true) {
  const s = String(value ?? '').trim()
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return valid(Number(m[1]), Number(m[2]), Number(m[3]))
  m = s.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})\b/)
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])]
    return dayFirst ? valid(fullYear(m[3]), b, a) : valid(fullYear(m[3]), a, b)
  }
  m = s.match(/^(\d{1,2})[\s\-/]*([a-z]{3})[a-z]*[\s\-/,]*(\d{2,4})\b/i)
  if (m && MONTHS[m[2].toLowerCase()]) return valid(fullYear(m[3]), MONTHS[m[2].toLowerCase()], Number(m[1]))
  m = s.match(/^([a-z]{3})[a-z]*[\s\-/]+(\d{1,2}),?[\s\-/]+(\d{2,4})\b/i)
  if (m && MONTHS[m[1].toLowerCase()]) return valid(fullYear(m[3]), MONTHS[m[1].toLowerCase()], Number(m[2]))
  return null
}

function valid(y, mo, d) {
  if (y < 1990 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null
  return `${y}-${pad(mo)}-${pad(d)}`
}

const round = (v) => Math.round(v * 100) / 100

function titleCase(s) {
  return String(s || '').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\s+/g, ' ').trim()
}

// ---- table -> transactions ----

// Turns mapped table rows into the import preview rows.
// options: institution ('equity', 'kcb'...), label ('KCB'), own (the
// user's M-Pesa numbers), from ('YYYY-MM-DD': earlier rows are left
// unticked and the opening balance is taken just before it).
export function parseBankTable(table, mapping, { institution = '', label = 'Bank', own = [], from = null } = {}) {
  const cell = (row, i) => (i === null || i === undefined ? '' : String(row[i] ?? '').trim())
  const dayFirst = detectDayFirst(table.rows.map((r) => cell(r, mapping.date)))
  const ownNumbers = new Set(own.map(msisdn).filter(Boolean))

  let records = []
  let broughtForward = null
  for (const row of table.rows) {
    const details = mapping.details.map((i) => cell(row, i)).filter(Boolean).join(' ').replace(/\s+/g, ' ')
    const balanceValue = parseMoney(cell(row, mapping.balance))
    let debit = Math.abs(parseMoney(cell(row, mapping.debit)) || 0)
    let credit = Math.abs(parseMoney(cell(row, mapping.credit)) || 0)
    if (!debit && !credit && mapping.amount !== null) {
      const amount = parseMoney(cell(row, mapping.amount)) || 0
      if (amount < 0) debit = -amount
      else credit = amount
    }
    const date = parseStatementDate(cell(row, mapping.date), dayFirst)
    if (/^(?:grand\s+)?totals?\b/i.test(details)) continue
    if (!debit && !credit) {
      // "Balance B/F" / "Opening balance" lines carry the starting balance.
      if (balanceValue !== null && /b\/f|brought\s+forward|opening|balance\s+forward/i.test(details) && broughtForward === null) {
        broughtForward = balanceValue
      }
      continue
    }
    if (!date) continue
    records.push({
      details,
      ref: cell(row, mapping.ref),
      date,
      credit: round(credit),
      debit: round(debit),
      balance: balanceValue,
      isCharge: !!debit && /\b(?:charges?|fees?|commission|excise|levy)\b/i.test(details),
    })
  }

  // Statements are oldest first or newest first; work oldest first.
  if (records.length > 1 && records[0].date > records[records.length - 1].date) records = records.reverse()
  records.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)) // stable within a day

  const firstIncluded = records.find((r) => !from || r.date >= from)
  let opening = null
  if (firstIncluded && firstIncluded.balance !== null) {
    opening = round(firstIncluded.balance - firstIncluded.credit + firstIncluded.debit)
  } else if (!from && broughtForward !== null) {
    opening = broughtForward
  }
  const last = records[records.length - 1]

  const makeRow = rowMaker(institution, label)
  const classify = institution === 'equity' ? classifyEquity : classifyGeneric
  const out = []
  const mainByRef = new Map()
  for (const r of records) {
    if (r.isCharge && r.ref) {
      const main = mainByRef.get(r.ref)
      if (main && !main.ownTransfer) {
        main.transaction_cost = round(main.transaction_cost + r.debit)
        continue
      }
      out.push(makeRow(r, { title: main?.ownTransfer ? 'Bank charge: transfer to M-Pesa' : titleCase(r.details), category: 'Fees' }))
      continue
    }
    const row = classify(r, ownNumbers, makeRow)
    out.push(row)
    if (r.ref && row.type === 'expense') mainByRef.set(r.ref, row)
  }
  if (from) {
    for (const row of out) {
      if (row.date < from) {
        row.include = false
        row.beforeStart = true
        row.hint = 'Before the import start date'
      }
    }
  }
  return {
    format: 'bank',
    opening,
    closing: last?.balance ?? null,
    closingDate: last?.date ?? null,
    rows: out,
  }
}

function rowMaker(institution, label) {
  const prefix = institution || 'bank'
  return (r, fields) => {
    const amount = r.credit || r.debit
    const dir = r.credit ? 'cr' : 'dr'
    // Stable key: re-importing the same statement (PDF, Excel or CSV)
    // never duplicates a row. Without a reference the running balance
    // tells same-day, same-amount rows apart.
    // Equity keeps the key its earlier CSV import used.
    const key = r.ref || institution === 'equity'
      ? `${prefix}:${r.ref}:${r.date}:${dir}:${amount.toFixed(2)}`
      : `${prefix}:${r.date}:${dir}:${amount.toFixed(2)}:${r.balance ?? ''}:${r.details.slice(0, 40)}`
    return {
      title: r.details,
      amount,
      transaction_cost: 0,
      type: r.credit ? 'income' : 'expense',
      category: 'Uncategorized',
      date: r.date,
      note: r.ref ? `${label} ${r.ref}` : '',
      key,
      include: true,
      ...fields,
    }
  }
}

function ownTransfer(row, direction) {
  return {
    ...row,
    title: direction === 'out' ? 'Transfer to M-Pesa' : 'Transfer from M-Pesa',
    category: 'Transfer',
    type: 'transfer',
    movement: direction,
    ownTransfer: true,
    include: true,
    hint: 'Recorded on this bank account only; import M-Pesa separately',
  }
}

// Equity Bank narrations.
function classifyEquity(r, own, makeRow) {
  const d = r.details
  // APP/MPESA/<number>/<ref>/<name>: bank -> someone's M-Pesa.
  const app = d.match(/^APP\/MPESA\/(\d{12})\/[^/]*\/\s*(.*)$/i)
  if (app && r.debit) {
    if (own.has(app[1])) return ownTransfer(makeRow(r, {}), 'out')
    const name = app[2].replace(/^\d+\/?/, '').trim()
    return makeRow(r, { title: `To ${titleCase(name) || app[1]}`, category: 'Send money' })
  }
  // "<number> <M-Pesa code> <name> ...": someone's M-Pesa -> this bank.
  const fromMpesa = d.match(/^(\d{12})\s+([A-Z0-9]{10})\s+(.*)$/i)
  if (fromMpesa && r.credit) {
    if (own.has(fromMpesa[1])) return ownTransfer(makeRow(r, {}), 'in')
    const name = fromMpesa[3].replace(/\bnull\b/gi, ' ').replace(/\s+\d+$/, '')
    return makeRow(r, { title: `From ${titleCase(name)}`, category: 'Money received', note: `M-Pesa ${fromMpesa[2].toUpperCase()}` })
  }
  return classifyCommon(r, makeRow)
}

// Any other bank: recognise transfers to/from the user's own M-Pesa by the
// phone number in the narration, plus the usual Pesalink/airtime/fees.
function classifyGeneric(r, own, makeRow) {
  const phones = (r.details.match(/(?:\+?254|0)7\d{8}|(?:\+?254|0)1\d{8}/g) || []).map(msisdn).filter(Boolean)
  const mentionsMpesa = /m-?pesa|mobile\s+money|b2c|c2b/i.test(r.details)
  if (phones.some((p) => own.has(p)) && (mentionsMpesa || phones.length)) {
    return ownTransfer(makeRow(r, {}), r.debit ? 'out' : 'in')
  }
  return classifyCommon(r, makeRow)
}

function classifyCommon(r, makeRow) {
  const d = r.details
  if (/pesalink/i.test(d)) {
    const bank = (d.match(/\b([A-Z]{2,})\s+Pesalink/i) || [])[1]
    return makeRow(r, { title: bank ? `Pesalink ${r.credit ? 'from' : 'to'} ${bank.toUpperCase()}` : 'Pesalink transfer', category: r.credit ? 'Money received' : 'Send money' })
  }
  if (/airtime/i.test(d)) return makeRow(r, { title: 'Airtime', category: 'Airtime' })
  if (/\b(?:fees?|charges?|commission|excise|levy)\b/i.test(d)) return makeRow(r, { title: titleCase(d), category: 'Fees' })
  if (r.credit && /salary|payroll/i.test(d)) return makeRow(r, { title: titleCase(d), category: 'Salary' })
  if (/\batm\b|cash\s*withdraw/i.test(d) && r.debit) return makeRow(r, { title: 'ATM withdrawal', category: 'Cash' })
  return makeRow(r, { title: titleCase(d) })
}
