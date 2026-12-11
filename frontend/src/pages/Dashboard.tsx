import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, type Customer, type Dashboard as D, type ShopInfo } from '../api'
import { Avatar, ErrorBanner, Money, Skeleton } from '../components/ui'
import { useAsync } from '../components/useAsync'
import { ago, rs, when } from '../format'

const MIC = 'M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2Z'
const DAY = 86400000
export const isOverdue = (c: { balance: number; last_payment_at: string | null }) =>
  c.balance > 0 && (!c.last_payment_at || Date.now() - new Date(c.last_payment_at).getTime() > 30 * DAY)

function Stat({ label, value, sub, tone = '' }: { label: string; value: string | null; sub?: string; tone?: string }) {
  return (
    <div className="glass p-4">
      <div className="eyebrow">{label}</div>
      {value === null ? <Skeleton className="mt-2 h-8 w-28" /> : <div className={`tnum mt-1.5 text-2xl font-semibold tracking-tight ${tone}`}>{value}</div>}
      {sub && <div className="mt-1 text-xs text-muted">{sub}</div>}
    </div>
  )
}

/** Last 14 days: payments (teal) and udhaar (orange) as paired bars, one shared axis. */
function Bars({ data }: { data: D['daily'] }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(1, ...data.flatMap((d) => [d.credit, d.payments]))
  const cur = hover !== null ? data[hover] : null
  return (
    <div className="flex h-full flex-col">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-[#0891b2]" />Jama (paid)</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-[#ea580c]" />Udhaar (credit)</span>
        </div>
        <span className="tnum text-white/80">
          {cur ? `${new Date(cur.date).toLocaleDateString('en-PK', { day: 'numeric', month: 'short' })} · jama ${rs(cur.payments)} · udhaar ${rs(cur.credit)}` : 'Last 14 days'}
        </span>
      </div>
      <div className="relative flex min-h-36 flex-1 items-end gap-1.5 border-b border-line" onMouseLeave={() => setHover(null)}>
        <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-line" />
        {data.map((d, i) => (
          <div key={d.date} className={`relative flex h-full flex-1 items-end justify-center gap-[2px] rounded-t ${hover === i ? 'bg-white/[0.04]' : ''}`}
            onMouseEnter={() => setHover(i)} onClick={() => setHover(i)}>
            <span className="w-full max-w-2.5 rounded-t-[3px] bg-[#0891b2]" style={{ height: d.payments ? `max(2px, ${(d.payments / max) * 94}%)` : 0 }} />
            <span className="w-full max-w-2.5 rounded-t-[3px] bg-[#ea580c]" style={{ height: d.credit ? `max(2px, ${(d.credit / max) * 94}%)` : 0 }} />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-muted">
        <span>{data[0] && new Date(data[0].date).toLocaleDateString('en-PK', { day: 'numeric', month: 'short' })}</span>
        <span>Today</span>
      </div>
    </div>
  )
}

export function Dashboard() {
  const { data, error, reload } = useAsync(() => api.get<D>('/dashboard/summary'))
  const custs = useAsync(() => api.get<Customer[]>('/customers'))
  const shop = useAsync(() => api.get<ShopInfo>('/shop'))
  const nav = useNavigate()
  const s = shop.data
  const owing = (custs.data ?? []).filter((c) => c.balance > 0).sort((a, b) => b.balance - a.balance)
  const overdue = owing.filter(isOverdue)
  const week = data?.daily.slice(-7).reduce((a, d) => a + d.payments, 0) ?? null

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
          <p className="mt-1 text-sm text-muted">Who owes you, what came in, and what needs you.</p>
        </div>
      </div>
      <ErrorBanner error={error} onRetry={reload} />

      {/* Speak: the main action */}
      <Link to="/entry" className="glass group flex items-center gap-4 p-4 transition hover:border-line-strong hover:bg-white/[0.03]">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#ededed] text-black transition group-hover:bg-white">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor"><path d={MIC} /></svg>
        </span>
        <div className="min-w-0 flex-1">
          <div className="font-semibold">Bolo · record an entry</div>
          <div className="truncate text-sm text-muted">“Ali ne 500 diye, Ahmed ne 1500 ka saman liya” — clear entries save by themselves</div>
        </div>
        <span className="hidden text-muted transition group-hover:translate-x-0.5 group-hover:text-white sm:block">→</span>
      </Link>

      {!!data?.pending_proposals && (
        <Link to="/entry" className="flex items-center justify-between rounded-xl border border-amber-400/30 bg-amber-400/[0.06] px-4 py-3 text-sm">
          <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-amber-400" />{data.pending_proposals} entr{data.pending_proposals === 1 ? 'y needs' : 'ies need'} your check</span>
          <span className="font-medium">Review →</span>
        </Link>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total owed to you" value={data ? rs(data.total_outstanding) : null} sub={data ? `${data.active_customers} customers` : undefined} />
        <Stat label="Collected this week" value={week === null ? null : rs(week)} tone="text-[#22d3ee]" sub={data ? `${rs(data.payments_today)} today` : undefined} />
        <Stat label="Udhaar given today" value={data ? rs(data.credit_today) : null} tone="text-[#fb923c]" />
        <Stat label="Overdue (30+ days)" value={custs.data ? String(overdue.length) : null} tone={overdue.length ? 'text-amber-300' : ''}
          sub={custs.data ? rs(overdue.reduce((a, c) => a + c.balance, 0)) + ' pending' : undefined} />
      </div>

      <div className="grid gap-4 lg:grid-cols-5 [&>*]:min-w-0">
        <section className="glass flex flex-col p-4 lg:col-span-3">
          <h2 className="mb-4 text-sm font-medium">Money in and out</h2>
          <div className="flex-1">{data ? <Bars data={data.daily} /> : <Skeleton className="h-36" />}</div>
        </section>
        <section className="glass lg:col-span-2">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="text-sm font-medium">Recent activity</h2>
            <Link to="/audit" className="text-xs text-muted hover:text-white">View log →</Link>
          </div>
          <ul className="divide-y divide-line">
            {data?.recent.slice(0, 6).map((r) => (
              <li key={r.transaction_id}>
                <Link to={`/customers/${r.customer_id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-white/[0.03]">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{r.customer}</div>
                    <div className="text-xs text-muted">{when(r.occurred_at)}</div>
                  </div>
                  <EntryAmount type={r.type} direction={r.direction} amount={r.amount} />
                </Link>
              </li>
            )) ?? [0, 1, 2, 3].map((i) => <li key={i} className="px-4 py-2"><Skeleton className="h-9" /></li>)}
          </ul>
        </section>
      </div>

      <section className="glass overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="text-sm font-medium">Who owes the most</h2>
          <Link to="/customers" className="text-xs text-muted hover:text-white">All customers →</Link>
        </div>
        <table className="w-full text-sm">
          <thead className="hidden border-b border-line sm:table-header-group">
            <tr><th className="th">Customer</th><th className="th">Last payment</th><th className="th">Status</th><th className="th text-right">Balance</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {owing.slice(0, 6).map((c) => (
              <tr key={c.id} className="cursor-pointer hover:bg-white/[0.03]" onClick={() => nav(`/customers/${c.id}`)}>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={c.name} size="sm" />
                    <div className="min-w-0"><div className="truncate font-medium">{c.name}</div><div className="text-xs text-muted sm:hidden">Last payment {ago(c.last_payment_at)}</div></div>
                  </div>
                </td>
                <td className="hidden px-4 py-3 text-muted sm:table-cell">{ago(c.last_payment_at)}</td>
                <td className="hidden px-4 py-3 sm:table-cell"><StatusBadge c={c} /></td>
                <td className="tnum px-4 py-3 text-right font-medium"><Money value={c.balance} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!custs.data && <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-9" />)}</div>}
      </section>

      {s && !s.ai_enabled && (
        <div className="rounded-xl border border-amber-400/30 bg-amber-400/[0.06] p-4 text-sm text-amber-100">
          Voice understanding is off (no AI configured). You can still add udhaar and jama by hand from each customer's page.
        </div>
      )}
      {s && (
        <div className="flex flex-wrap gap-2 text-xs text-muted">
          <ServiceBadge on={s.bedrock_enabled} label="Amazon Bedrock" />
          <ServiceBadge on={s.groq_enabled} label="Groq backup" />
          <ServiceBadge on={s.s3_enabled} label="Amazon S3" />
          <ServiceBadge on={s.stt_installed} label="Whisper" />
          <Link to="/export" className="badge border-line text-muted hover:text-white md:hidden">Export data →</Link>
          <Link to="/audit" className="badge border-line text-muted hover:text-white md:hidden">Activity log →</Link>
        </div>
      )}
    </div>
  )
}

function ServiceBadge({ on, label }: { on: boolean; label: string }) {
  return (
    <span className="badge border-line text-muted">
      <span className={`h-1.5 w-1.5 rounded-full ${on ? 'bg-emerald-400' : 'bg-white/25'}`} />{label}{on ? '' : ' off'}
    </span>
  )
}

export function StatusBadge({ c }: { c: { balance: number; last_payment_at: string | null } }) {
  if (c.balance <= 0) return <span className="badge border-line text-muted">Settled</span>
  if (isOverdue(c)) return <span className="badge border-amber-400/30 bg-amber-400/10 text-amber-300"><span className="h-1.5 w-1.5 rounded-full bg-amber-400" />Overdue</span>
  return <span className="badge border-emerald-400/25 bg-emerald-400/10 text-emerald-300"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />Active</span>
}

/** "+ Rs 500 udhaar" in orange, "− Rs 500 jama" in teal: what the entry did to the balance. */
export function EntryAmount({ type, direction, amount }: { type: string; direction?: string | null; amount: number }) {
  const up = type === 'CREDIT' || (type === 'ADJUSTMENT' && direction === 'INCREASE')
  const label = type === 'CREDIT' ? 'udhaar' : type === 'PAYMENT' ? 'jama' : 'durusti'
  return (
    <div className={`shrink-0 text-right ${up ? 'text-[#fb923c]' : 'text-[#22d3ee]'}`}>
      <div className="tnum text-sm font-medium">{up ? '+' : '−'} {rs(amount)}</div>
      <div className="text-[11px] opacity-80">{label}</div>
    </div>
  )
}
