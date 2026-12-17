// Titles the server gives automatically recorded M-Pesa transactions name the
// other party: "From NAME", "To NAME", "NAME (ACCOUNT)" for a Paybill, or just
// "NAME". Returns the rule lookup for that party, or null when there is none.
const NO_PAYEE = /^(?:airtime|cash (?:withdrawal|deposit)|m-pesa charges|balance adjustment|fuliza\b.*|interest from .*)$/i

export function payeeRule(transaction) {
  const title = String(transaction?.title || '').trim()
  if (transaction?.source !== 'sms' || transaction.type === 'transfer' || !title || NO_PAYEE.test(title)) return null
  const person = title.match(/^(?:From|To) (.+)$/)
  if (person) return { name: person[1], match_kind: 'counterparty', match_value: person[1] }
  const paybill = title.match(/^(.+) \(([^()]+)\)$/)
  if (paybill) return { name: paybill[1], match_kind: 'paybill_account', match_value: `${paybill[1]}|${paybill[2]}` }
  return { name: title, match_kind: 'counterparty', match_value: title }
}
