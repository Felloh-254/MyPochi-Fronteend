import { lenderLabel } from './accountTypes'
import { institutionFor } from './institutions'

const FALLBACK_THEMES = {
  bank: { label: 'Bank', colors: ['#243b72', '#5869b8'], ink: '#fff' },
  investment: { label: 'Savings', colors: ['#5b4fd1', '#8d82f5'], ink: '#fff' },
  mobile_money: { label: 'Mobile money', colors: ['#00a651', '#008c95'], ink: '#fff' },
  cash: { label: 'Cash', colors: ['#d98324', '#f5b544'], ink: '#fff' },
  loan: { label: 'Loan', colors: ['#3d3a4f', '#8c4a5e'], ink: '#fff' },
  other: { label: 'Account', colors: ['#4c5475', '#8189a7'], ink: '#fff' },
}

// Card colours and issuer label: from the account's institution when known,
// otherwise from its type.
export function accountTheme(account) {
  const inst = institutionFor(account)
  if (inst && !inst.key.startsWith('other_')) {
    return { label: inst.label, colors: inst.colors, ink: '#fff' }
  }
  if (account.type === 'loan') return { ...FALLBACK_THEMES.loan, label: lenderLabel(account.lender) || 'Loan' }
  return FALLBACK_THEMES[account.type] || FALLBACK_THEMES.other
}
