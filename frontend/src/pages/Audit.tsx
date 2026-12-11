import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, type AuditEvent } from '../api'
import { Card, ErrorBanner, inputCls, Spinner } from '../components/ui'
import { useAsync } from '../components/useAsync'
import { rs, when } from '../format'

const TYPES = ['', 'TXN_POSTED', 'TXN_ADJUSTED', 'PROPOSAL_CREATED', 'PROPOSAL_EDITED', 'PROPOSAL_REJECTED',
  'CUSTOMER_CREATED', 'CUSTOMER_UPDATED', 'REMINDER_DRAFTED', 'REMINDER_OPENED', 'REMINDER_SENT']

const ICON: Record<string, string> = {
  TXN_POSTED: '✅', TXN_ADJUSTED: '✏️', PROPOSAL_CREATED: '🧠', PROPOSAL_EDITED: '📝', PROPOSAL_REJECTED: '❌',
  CUSTOMER_CREATED: '👤', CUSTOMER_UPDATED: '👤', REMINDER_DRAFTED: '📝', REMINDER_OPENED: '📲', REMINDER_SENT: '📤',
}

function describe(e: AuditEvent): string {
  const v = (e.new_value ?? {}) as Record<string, unknown>
  switch (e.event_type) {
    case 'TXN_POSTED': {
      const why = v.why as { text?: string } | undefined
      return `${v.type} ${rs(v.amount as number)}${v.note ? ` · ${v.note}` : ''}${v.auto ? ' · saved automatically' : ''}${why?.text ? ` · ${why.text}` : ''}`
    }
    case 'CUSTOMER_UPDATED': return v.learned_from ? `Learned: “${v.learned_from}” means this customer` : v.unlearned ? `No longer “${v.unlearned}”` : 'Details updated'
    case 'TXN_ADJUSTED': return `${v.direction === 'INCREASE' ? '+' : '−'}${rs(v.amount as number)} · ${e.reason ?? ''}`
    case 'PROPOSAL_CREATED': return `“${v.text}” → ${v.items} proposed (${String(v.source).toLowerCase()}${v.provider ? `, ${v.provider === 'groq' ? 'Groq fallback' : 'Bedrock'}` : ''})`
    case 'PROPOSAL_EDITED': return `Changed item ${(v.index as number) + 1}`
    case 'PROPOSAL_REJECTED': return e.reason ?? 'Rejected'
    case 'REMINDER_DRAFTED': return `Draft for ${rs(v.balance as number)} (${v.provider ?? (v.ai ? 'bedrock' : 'template')})`
    case 'REMINDER_OPENED': return 'Opened in owner’s WhatsApp'
    default: return ''
  }
}

export function Audit() {
  const [type, setType] = useState('')
  const { data, error, loading } = useAsync(
    () => api.get<AuditEvent[]>(`/audit?limit=150${type ? `&event_type=${type}` : ''}`), [type])
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold">Audit log · Har cheez ka record</h1>
        <select className={`${inputCls} w-auto`} value={type} onChange={(e) => setType(e.target.value)}>
          {TYPES.map((t) => <option key={t} value={t}>{t || 'All events'}</option>)}
        </select>
      </div>
      <ErrorBanner error={error} />
      {loading && <Spinner />}
      <Card className="p-0">
        <ul className="divide-y divide-white/5">
          {data?.map((e) => (
            <li key={e.id} className="flex gap-3 px-4 py-3">
              <span className="text-xl">{ICON[e.event_type] ?? '•'}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 text-sm">
                  <span className="font-mono text-xs font-semibold text-white/50">{e.event_type}</span>
                  {e.customer_id && <Link to={`/customers/${e.customer_id}`} className="font-semibold text-emerald-300">{e.customer_name}</Link>}
                </div>
                <div className="truncate text-sm" dir="auto">{describe(e)}</div>
                {e.proposal_id && e.event_type.startsWith('PROPOSAL') && <Link to={`/p/${e.proposal_id}`} className="text-xs text-white/50 underline">view proposal</Link>}
              </div>
              <div className="shrink-0 text-right text-xs text-white/50">{when(e.created_at)}<div>{e.actor}</div></div>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
