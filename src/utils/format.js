const currencyFormatter = new Intl.NumberFormat('en-KE', { style: 'currency', currency: 'KES' })

export function formatCurrency(amount) {
  return currencyFormatter.format(amount || 0)
}

// Takes a calendar date ("2026-07-01") or a full timestamp.
export function formatDate(dateStr) {
  const value = String(dateStr).includes('T') ? dateStr : `${dateStr}T00:00:00`
  return new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export function formatMonth(monthStr) {
  // monthStr like "2026-07"
  const [year, month] = monthStr.split('-')
  return new Date(Number(year), Number(month) - 1, 1).toLocaleDateString('en-US', { month: 'short' })
}
