// Everything the "Add account" flow offers. Picking one sets the account's
// type, provider/lender and look, so the form only asks for what differs
// between accounts (the number and the current balance).
//
// Fuliza is not listed: it is not an account, it lives inside an M-Pesa
// line and is created automatically from that line's messages/statements.

const BANK = { type: 'bank', numberLabel: 'Account number', numberPlaceholder: 'e.g. 1234567890', imports: 'PDF or CSV statement' }
const LOAN = { type: 'loan', numberLabel: 'Loan / phone number', numberPlaceholder: 'Optional' }

export const INSTITUTION_GROUPS = [
  { key: 'mobile', label: 'Mobile money' },
  { key: 'bank', label: 'Banks' },
  { key: 'savings', label: 'Cash & savings' },
  { key: 'loan', label: 'Loans' },
]

export const INSTITUTIONS = [
  { key: 'mpesa', label: 'M-Pesa', short: 'M', group: 'mobile', type: 'mobile_money', provider: 'mpesa', colors: ['#00a651', '#008c95'],
    numberLabel: 'Phone number', numberPlaceholder: '07XX XXX XXX', numberRequired: true, imports: 'M-Pesa statement PDF',
    hint: 'Fuliza is tracked inside this account automatically.' },
  { key: 'airtel_money', label: 'Airtel Money', short: 'A', group: 'mobile', type: 'mobile_money', provider: 'airtel_money', colors: ['#d9232e', '#ed6a70'],
    numberLabel: 'Phone number', numberPlaceholder: '07XX XXX XXX', numberRequired: true },

  { key: 'kcb', label: 'KCB', short: 'KCB', group: 'bank', colors: ['#0066b3', '#00a9e0'], matches: ['kcb', 'kenya commercial'], ...BANK,
    numberLabel: 'Account or phone number' },
  { key: 'equity', label: 'Equity Bank', short: 'EQ', group: 'bank', colors: ['#7b1e3b', '#c63d5a'], matches: ['equity'], ...BANK },
  { key: 'coop', label: 'Co-op Bank', short: 'CO', group: 'bank', colors: ['#007a53', '#72be44'], matches: ['co-op', 'coop', 'co-operative', 'cooperative'], ...BANK },
  { key: 'absa', label: 'Absa', short: 'AB', group: 'bank', colors: ['#b7222b', '#e5534b'], matches: ['absa'], ...BANK },
  { key: 'ncba', label: 'NCBA', short: 'NC', group: 'bank', colors: ['#e86f24', '#f7b733'], matches: ['ncba'], ...BANK },
  { key: 'stanbic', label: 'Stanbic', short: 'SB', group: 'bank', colors: ['#003b70', '#00a9ce'], matches: ['stanbic'], ...BANK },
  { key: 'dtb', label: 'DTB', short: 'DTB', group: 'bank', colors: ['#702283', '#b64bbd'], matches: ['dtb', 'diamond trust'], ...BANK },
  { key: 'family', label: 'Family Bank', short: 'FB', group: 'bank', colors: ['#008b8b', '#43c6ac'], matches: ['family bank'], ...BANK },
  { key: 'im', label: 'I&M Bank', short: 'I&M', group: 'bank', colors: ['#006b54', '#49a942'], matches: ['i&m', 'i and m'], ...BANK },
  { key: 'other_bank', label: 'Other bank', short: '+', group: 'bank', colors: ['#243b72', '#5869b8'], ...BANK, askName: true },

  { key: 'cash', label: 'Cash', short: 'KSh', group: 'savings', type: 'cash', colors: ['#d98324', '#f5b544'], noNumber: true },
  { key: 'sacco', label: 'Sacco', short: 'SA', group: 'savings', type: 'investment', colors: ['#5b4fd1', '#8d82f5'],
    numberLabel: 'Member number', numberPlaceholder: 'Optional', askName: true },
  { key: 'mmf', label: 'Money market fund', short: 'MMF', group: 'savings', type: 'investment', colors: ['#3f51b5', '#7986cb'],
    numberLabel: 'Account number', numberPlaceholder: 'Optional', askName: true },
  { key: 'other_savings', label: 'Other savings', short: '+', group: 'savings', type: 'investment', colors: ['#5b4fd1', '#8d82f5'],
    numberLabel: 'Account number', numberPlaceholder: 'Optional', askName: true },

  { key: 'hustler_fund', label: 'Hustler Fund', short: 'HF', group: 'loan', lender: 'hustler_fund', colors: ['#3d3a4f', '#8c4a5e'], ...LOAN },
  { key: 'kcb_mpesa', label: 'KCB M-Pesa', short: 'KM', group: 'loan', lender: 'kcb_mpesa', colors: ['#0066b3', '#3d3a4f'], ...LOAN },
  { key: 'mshwari_loan', label: 'M-Shwari Loan', short: 'MS', group: 'loan', lender: 'mshwari_loan', colors: ['#00a651', '#3d3a4f'], ...LOAN },
  { key: 'tala', label: 'Tala', short: 'TA', group: 'loan', lender: 'tala', colors: ['#3d3a4f', '#8c4a5e'], ...LOAN },
  { key: 'branch', label: 'Branch', short: 'BR', group: 'loan', lender: 'branch', colors: ['#3d3a4f', '#8c4a5e'], ...LOAN },
  { key: 'eazzy_loan', label: 'Equity Eazzy Loan', short: 'EZ', group: 'loan', lender: 'eazzy_loan', colors: ['#7b1e3b', '#3d3a4f'], ...LOAN },
  { key: 'other_loan', label: 'Other loan', short: '+', group: 'loan', lender: 'other', colors: ['#3d3a4f', '#8c4a5e'], ...LOAN, askName: true },
]

const BY_KEY = new Map(INSTITUTIONS.map((i) => [i.key, i]))

export function institutionByKey(key) {
  return BY_KEY.get(key) || null
}

// The institution an existing account belongs to, including accounts made
// before institutions were recorded (matched by provider, lender or name).
export function institutionFor(account) {
  if (!account) return null
  if (account.institution && BY_KEY.has(account.institution)) return BY_KEY.get(account.institution)
  if (account.provider && BY_KEY.has(account.provider)) return BY_KEY.get(account.provider)
  if (account.type === 'loan') return INSTITUTIONS.find((i) => i.lender === account.lender) || BY_KEY.get('other_loan')
  if (account.type === 'cash') return BY_KEY.get('cash')
  const text = String(account.name || '').toLowerCase()
  return INSTITUTIONS.find((i) => i.matches?.some((m) => text.includes(m))) || null
}

// Which institution a statement comes from, judged by its text (bank name
// in the header area, file name).
export function detectInstitution(text) {
  const t = String(text || '').toLowerCase()
  if (/m-?pesa statement|safaricom/.test(t)) return BY_KEY.get('mpesa')
  return INSTITUTIONS.find((i) => i.group === 'bank' && i.matches?.some((m) => t.includes(m))) || null
}

// "M-Pesa 0797 890 877", "KCB ·· 7092": a readable default name.
export function defaultAccountName(inst, number) {
  if (!inst) return ''
  const digits = String(number || '').replace(/[\s-]/g, '')
  if (!digits) return inst.label
  if (inst.group === 'mobile' && /^0\d{9}$/.test(digits)) {
    return `${inst.label} ${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`
  }
  return `${inst.label} ·· ${digits.slice(-4)}`
}
