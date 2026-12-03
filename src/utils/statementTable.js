// Reads a statement file of any supported type into one shape:
//   { kind: 'pdf' | 'csv', headers: [...], rows: [[...]], preamble: [...] }
// PDFs are read by the server (it has the PDF text extractor); CSV files
// never leave the device.

import Papa from 'papaparse'
import { api } from '../services/api'
import { isHeaderRow, headerRole, looksLikeDate } from './bankStatement'

export const STATEMENT_ACCEPT = '.pdf,.csv,application/pdf,text/csv'
export const MAX_STATEMENT_BYTES = 25 * 1024 * 1024

export function statementKind(file) {
  const name = String(file?.name || '').toLowerCase()
  if (name.endsWith('.pdf')) return 'pdf'
  if (name.endsWith('.csv')) return 'csv'
  return null
}

const MPESA_HEADERS = ['receipt no.', 'completion time', 'details', 'paid in', 'withdrawn']

export function isMpesaHeaders(cells) {
  const set = new Set(cells.map((c) => String(c ?? '').trim().toLowerCase()))
  return MPESA_HEADERS.every((h) => set.has(h))
}

// Header row -> objects keyed by header text (for the M-Pesa and generic
// CSV mappers, which look columns up by name).
export function tableRecords(table) {
  return table.rows.map((row) => Object.fromEntries(table.headers.map((h, i) => [String(h).trim(), row[i] ?? ''])))
}

export async function readStatementFile(file, { password = '' } = {}) {
  const kind = statementKind(file)
  if (!kind) throw new Error('Choose a PDF or CSV statement.')
  if (file.size > MAX_STATEMENT_BYTES) throw new Error('The statement must be 25 MB or smaller.')

  if (kind === 'pdf') {
    const table = await api.extractStatement(file, password)
    return { kind, headers: table.headers || [], rows: table.rows || [], preamble: table.preamble || [] }
  }
  const cells = readCsv(await file.text())
  return { kind, ...locateTable(cells) }
}

function readCsv(text) {
  const parsed = Papa.parse(text, { skipEmptyLines: 'greedy' })
  return parsed.data.map((row) => row.map((c) => String(c ?? '').trim()))
}

function findHeader(cells) {
  const limit = Math.min(cells.length, 60)
  for (let i = 0; i < limit; i++) {
    if (isHeaderRow(cells[i]) || isMpesaHeaders(cells[i])) return i
  }
  return -1
}

// Finds the header row below any title/account block, drops repeated
// headers and folds wrapped lines (no date, no amounts) into the row above.
export function locateTable(cells) {
  const at = findHeader(cells)
  if (at < 0) {
    // No recognisable header: treat the first row as headers (generic CSV);
    // the user can still map the columns by hand.
    const [headers = [], ...rows] = cells
    return { headers, rows, preamble: [] }
  }
  const headers = cells[at]
  const dateCol = headers.findIndex((h) => headerRole(h) === 'date')
  const moneyCols = headers.map((h, i) => (['debit', 'credit', 'amount', 'balance'].includes(headerRole(h)) ? i : -1)).filter((i) => i >= 0)
  const rows = []
  for (const row of cells.slice(at + 1)) {
    if (isHeaderRow(row) || isMpesaHeaders(row)) continue
    const padded = headers.map((_, i) => String(row[i] ?? '').trim())
    const prev = rows[rows.length - 1]
    const hasDate = dateCol < 0 || looksLikeDate(padded[dateCol])
    const hasMoney = moneyCols.some((i) => padded[i] !== '')
    if (!hasDate && !hasMoney && prev) {
      padded.forEach((v, i) => {
        if (v) prev[i] = prev[i] ? `${prev[i]} ${v}` : v
      })
      continue
    }
    rows.push(padded)
  }
  return {
    headers: headers.map((h) => String(h ?? '').trim()),
    rows,
    preamble: cells.slice(0, at).map((r) => r.filter(Boolean).join('  ')),
  }
}
