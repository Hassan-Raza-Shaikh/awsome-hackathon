const TZ = 'Asia/Karachi'

export const rs = (n: number | null | undefined) =>
  n === null || n === undefined ? 'Rs ?' : `Rs ${Math.round(n).toLocaleString('en-US')}`

export const when = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleString('en-PK', { timeZone: TZ, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
    : '–'

export const day = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString('en-PK', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' }) : '–'

export const ago = (iso: string | null | undefined) => {
  if (!iso) return 'never'
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000)
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`
}

export const TYPE_LABEL: Record<string, { en: string; ur: string; cls: string }> = {
  CREDIT: { en: 'Credit', ur: 'Udhaar', cls: 'bg-rose-100 text-rose-800' },
  PAYMENT: { en: 'Payment', ur: 'Jama', cls: 'bg-emerald-100 text-emerald-800' },
  ADJUSTMENT: { en: 'Adjustment', ur: 'Durusti', cls: 'bg-amber-100 text-amber-800' },
  UNKNOWN: { en: 'Unclear', ur: 'Wazeh nahi', cls: 'bg-stone-200 text-stone-700' },
}

export const WARNING_TEXT: Record<string, string> = {
  CUSTOMER_AMBIGUOUS: 'More than one customer has this name. Pick the right one.',
  CUSTOMER_NOT_FOUND: 'No customer with this name. Pick one or create a new customer.',
  AMOUNT_MISSING: 'No amount was said. Enter the amount.',
  AMOUNT_INVALID: 'Amount must be a whole number of rupees within the limit.',
  AMOUNT_NOT_IN_TEXT: 'This amount is not in what was said. Check it.',
  TYPE_UNKNOWN: 'Is this udhaar (credit) or jama (payment)? Choose one.',
  DIRECTION_UNCLEAR: '"ko diye" can mean cash or goods. Choose credit or payment.',
  BALANCE_STATEMENT_NOT_TXN: 'This sounds like an existing balance, not a new entry. Nothing will post unless you change the type.',
  CORRECTION_OF_PAST_ENTRY: 'This corrects an older entry. Use Adjust on the customer ledger with a reason.',
  ADJUSTMENT_NEEDS_DIRECTION_AND_REASON: 'An adjustment needs a direction and a reason.',
  SELF_CORRECTION_APPLIED: 'Self-correction applied.',
  SELF_CORRECTION_UNVERIFIED: 'The correction could not be checked against the text. Check the amount.',
  FUZZY_MATCH: 'Name matched approximately. Check the customer.',
  NEEDS_CLARIFICATION: 'The AI was unsure. Check the details.',
  EVIDENCE_NOT_IN_TEXT: 'The AI quoted text that is not in the message.',
}
