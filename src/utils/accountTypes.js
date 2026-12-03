export const ACCOUNT_TYPES = [
  { value: 'bank', label: 'Bank', icon: 'bank' },
  { value: 'cash', label: 'Cash', icon: 'cash' },
  { value: 'mobile_money', label: 'Mobile money', icon: 'mobile' },
  { value: 'investment', label: 'Savings / investment', icon: 'wallet' },
  { value: 'loan', label: 'Loan / credit', icon: 'bank' },
]

// Mirrors KnownLenders in the backend (internal/mpesa/lenders.go). M-Pesa
// messages from these lenders are recorded as borrowing/repayment, not income.
// Fuliza is listed so existing Fuliza records get a label, but it is never
// offered as a new account: it lives inside an M-Pesa line.
export const LENDERS = [
  { value: 'fuliza', label: 'Fuliza' },
  { value: 'mshwari_loan', label: 'M-Shwari Loan' },
  { value: 'kcb_mpesa', label: 'KCB M-Pesa' },
  { value: 'hustler_fund', label: 'Hustler Fund' },
  { value: 'tala', label: 'Tala' },
  { value: 'branch', label: 'Branch' },
  { value: 'zenka', label: 'Zenka' },
  { value: 'okash', label: 'OKash' },
  { value: 'timiza', label: 'Timiza' },
  { value: 'eazzy_loan', label: 'Equity Eazzy Loan' },
  { value: 'other', label: 'Other lender' },
]

export function lenderLabel(value) {
  return LENDERS.find((l) => l.value === value)?.label || ''
}

export const MOBILE_MONEY_PROVIDERS = [
  { value: 'mpesa', label: 'M-Pesa' },
  { value: 'airtel_money', label: 'Airtel Money' },
]

export function accountTypeMeta(type, provider = '') {
  if (type === 'mpesa') return { value: 'mobile_money', label: 'M-Pesa', icon: 'mobile' }
  if (type === 'mobile_money') {
    const selected = MOBILE_MONEY_PROVIDERS.find((item) => item.value === provider)
    return { value: type, label: selected?.label || 'Mobile money', icon: 'mobile' }
  }
  if (type === 'loan') return { value: 'loan', label: 'Loan', icon: 'bank' }
  if (type === 'savings') return { value: 'investment', label: 'Savings / investment', icon: 'wallet' }
  return ACCOUNT_TYPES.find((t) => t.value === type) || { value: 'other', label: 'Account', icon: 'wallet' }
}
