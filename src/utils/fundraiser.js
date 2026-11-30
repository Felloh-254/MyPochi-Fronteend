// Display helpers shared by the fundraiser views.

// 254712345678 -> 0712 345 678 ; masked numbers keep their stars.
export function formatPhone(p) {
  const s = String(p || '')
  if (/^254\d{9}$/.test(s)) return `0${s.slice(3, 6)} ${s.slice(6, 9)} ${s.slice(9)}`
  if (/^254[\d*]+$/.test(s)) return `0${s.slice(3)}`
  if (/^0\d{9}$/.test(s)) return `${s.slice(0, 4)} ${s.slice(4, 7)} ${s.slice(7)}`
  return s
}

export const METHOD_LABELS = { mpesa: 'M-Pesa', cash: 'Cash', bank: 'Bank', other: 'Other' }

export const COLLECTION_METHODS = [
  { value: 'personal', label: 'My M-Pesa number', numberLabel: 'Phone number' },
  { value: 'pochi', label: 'Pochi la Biashara', numberLabel: 'Phone number' },
  { value: 'till', label: 'Buy Goods Till', numberLabel: 'Till number' },
  { value: 'paybill', label: 'Paybill', numberLabel: 'Paybill number' },
  { value: 'bank', label: 'Bank account', numberLabel: 'Account details' },
  { value: 'cash', label: 'Cash only', numberLabel: '' },
]

// One line contributors can follow, e.g. "Paybill 522522 · Account U36BX".
export function howToGive(f) {
  if (!f) return ''
  const m = COLLECTION_METHODS.find((x) => x.value === f.collection_method)
  if (f.collection_method === 'cash') return 'Cash to the organizer'
  if (f.collection_method === 'paybill') {
    return `Paybill ${f.collection_number || '—'} · Account ${f.collection_account || f.code}`
  }
  if (f.collection_method === 'till') return `Till ${f.collection_number || '—'}`
  return `${m?.label || 'M-Pesa'}: ${f.collection_number || '—'}`
}

export const PLEDGE_STATUS = {
  paid: { label: 'Paid', tone: 'ok' },
  partial: { label: 'Partly paid', tone: 'warn' },
  unpaid: { label: 'Not yet', tone: 'muted' },
}
