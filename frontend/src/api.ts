const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '/api'

export class ApiError extends Error {
  code: string
  status: number
  details: Record<string, unknown>
  constructor(status: number, code: string, message: string, details: Record<string, unknown> = {}) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method, headers: {} }
  if (body instanceof FormData) init.body = body
  else if (body !== undefined) {
    init.body = JSON.stringify(body)
    ;(init.headers as Record<string, string>)['Content-Type'] = 'application/json'
  }
  let res: Response
  try {
    res = await fetch(BASE + path, init)
  } catch {
    throw new ApiError(0, 'NETWORK', 'Server tak nahi pohanch sake. Is the backend running?')
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const e = data?.error
    throw new ApiError(res.status, e?.code ?? 'HTTP_' + res.status, e?.message ?? res.statusText, e?.details ?? {})
  }
  return data as T
}

export const api = {
  get: <T>(p: string) => request<T>('GET', p),
  post: <T>(p: string, b?: unknown) => request<T>('POST', p, b ?? {}),
  patch: <T>(p: string, b: unknown) => request<T>('PATCH', p, b),
}

export const newKey = () =>
  (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36))

// ---------- types (docs/04-api.md) ----------
export type TxnType = 'CREDIT' | 'PAYMENT' | 'ADJUSTMENT'

export interface Customer {
  id: string; name: string; phone: string | null; phone_last4: string; aliases: string[]
  notes: string | null; opening_balance: number; balance: number
  last_activity_at: string | null; last_payment_at: string | null; is_active: boolean; is_demo: boolean
  warnings?: string[]
}

export interface LedgerEntry {
  id: string; type: TxnType; direction: 'INCREASE' | 'DECREASE' | null; amount: number; signed_amount: number
  running_balance: number; note: string | null; reason: string | null; occurred_at: string
  approved_by: string; source: string; adjusts_txn_id: string | null; proposal_id: string | null
}

export interface Ledger {
  customer: { id: string; name: string; phone: string | null }
  opening_balance: number; entries: LedgerEntry[]; closing_balance: number
}

export interface Statement extends Ledger {
  shop: { name: string }; period: { from: string | null; to: string | null }
  totals: { credit: number; payments: number; adjustments: number; net_change: number }
  generated_at: string; label: string; footer: string
}

export interface Candidate { id: string; name: string; phone_last4: string; balance: number }
export interface Match {
  status: 'MATCHED' | 'AMBIGUOUS' | 'NOT_FOUND'
  customer_id?: string; name?: string; candidates?: Candidate[]; chosen_by_owner?: boolean
  why?: { method: string; confidence: 'high' | 'low' | 'none'; text: string; considered: { id: string; name: string; phone_last4: string; score?: number }[] }
}

export interface ProposalItem {
  index: number; type: TxnType | 'UNKNOWN'; direction: 'INCREASE' | 'DECREASE' | null; amount: number | null
  note: string | null; reason: string | null; customer_mention: string; match: Match; customer_id: string | null
  needs_clarification: boolean; clarification_reason: string | null; warnings: string[]; evidence: string
  correction: { from: number; to: number } | null; can_approve: boolean; dropped: boolean
  posted_transaction_id: string | null
  auto_posted?: boolean; undone?: boolean
}

export interface Proposal {
  proposal_id: string; status: string; source: string; source_text: string; audio_s3_key: string | null
  audio_url?: string | null; created_at: string; ledger_changed: boolean; items: ProposalItem[]; unparsed: string[]; provider?: 'bedrock' | 'groq' | null
}

export interface ApproveResult {
  proposal_id: string; status: string
  posted: { index: number; transaction_id: string; customer_id: string; customer_name: string; type: string; amount: number; new_balance: number }[]
}

export interface Dashboard {
  total_outstanding: number; payments_today: number; credit_today: number; active_customers: number
  pending_proposals: number
  daily: { date: string; credit: number; payments: number }[]
  top_balances: { customer_id: string; name: string; balance: number; last_payment_at: string | null }[]
  recent: { transaction_id: string; customer_id: string; customer: string; type: TxnType; direction: string | null; amount: number; occurred_at: string }[]
}

export interface ShopInfo {
  name: string; ai_enabled: boolean; s3_enabled: boolean; whatsapp_enabled: boolean; max_txn_amount: number
  stt_installed: boolean; aws_region: string
  bedrock_enabled: boolean; groq_enabled: boolean; ai_order: string[]
  bedrock_usage: { calls: number; input_tokens: number; output_tokens: number; total_latency_ms: number }
}

export interface AuditEvent {
  id: string; event_type: string; transaction_id: string | null; proposal_id: string | null
  customer_id: string | null; customer_name: string | null; old_value: Record<string, unknown> | null
  new_value: Record<string, unknown> | null; reason: string | null; actor: string; created_at: string
}

export interface ReminderDraft {
  reminder_id: string; balance: number; last_payment_at: string | null; days_since_payment: number | null
  draft_text: string; drafted_by: 'bedrock' | 'groq' | 'template'
}
