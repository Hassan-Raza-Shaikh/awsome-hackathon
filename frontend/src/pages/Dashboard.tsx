import { Link } from 'react-router-dom'
import { api, type Dashboard as D, type ShopInfo } from '../api'
import { Avatar, Card, ErrorBanner, Money, Skeleton } from '../components/ui'
import { useAsync } from '../components/useAsync'
import { ago, rs, when } from '../format'

const MIC = 'M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2Z'

export function Dashboard() {
  const { data, error, reload } = useAsync(() => api.get<D>('/dashboard/summary'))
  const shop = useAsync(() => api.get<ShopInfo>('/shop'))
  const s = shop.data
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-white/80">{s?.name ?? 'Rehman General Store'}</h1>
      <ErrorBanner error={error} onRetry={reload} />

      {/* The one thing the shopkeeper does most */}
      <Link to="/entry" className="flex items-center gap-4 rounded-2xl bg-emerald-400 p-4 text-emerald-950 hover:bg-emerald-300">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-emerald-950 text-emerald-300">
          <svg viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor"><path d={MIC} /></svg>
        </span>
        <span>
          <span className="block text-2xl font-extrabold">Bolo · New entry</span>
          <span className="block text-sm font-medium opacity-80">“Ali ne 500 diye, Ahmed ne 1500 ka saman liya”</span>
        </span>
      </Link>

      {!!data?.pending_proposals && (
        <Link to="/entry" className="flex items-center justify-between rounded-2xl bg-amber-300/10 px-4 py-3 font-semibold text-amber-100 ring-1 ring-amber-300/40">
          <span>{data.pending_proposals} entr{data.pending_proposals === 1 ? 'y' : 'ies'} waiting for your approval</span>
          <span>Review →</span>
        </Link>
      )}

      <Card>
        <div className="eyebrow">Total udhaar baqi · total owed to you</div>
        {data ? <Money value={data.total_outstanding} className="mt-1 block text-4xl font-extrabold" /> : <Skeleton className="mt-2 h-10 w-48" />}
        <div className="mt-1 text-sm text-white/55">by {data?.active_customers ?? '…'} customers</div>
        <div className="mt-3 flex gap-6 border-t border-white/10 pt-3 text-sm">
          <div><div className="text-white/55">Aaj jama (paid today)</div><div className="font-bold text-emerald-300">{data ? rs(data.payments_today) : '…'}</div></div>
          <div><div className="text-white/55">Aaj udhaar (credit today)</div><div className="font-bold text-orange-300">{data ? rs(data.credit_today) : '…'}</div></div>
        </div>
      </Card>

      <Card className="p-0">
        <div className="flex items-center justify-between px-4 pt-4">
          <h2 className="font-bold">Sab se zyada udhaar · owes most</h2>
          <Link to="/customers" className="text-sm font-semibold text-emerald-300">All customers →</Link>
        </div>
        <ul className="mt-2 divide-y divide-white/5">
          {data?.top_balances.map((t) => {
            const overdue = !t.last_payment_at || Date.now() - new Date(t.last_payment_at).getTime() > 30 * 86400000
            return (
              <li key={t.customer_id}>
                <Link to={`/customers/${t.customer_id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-white/5">
                  <Avatar name={t.name} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{t.name}</div>
                    <div className={`text-xs ${overdue ? 'font-semibold text-amber-300' : 'text-white/50'}`}>Last payment {ago(t.last_payment_at)}</div>
                  </div>
                  <Money value={t.balance} className="font-bold text-orange-300" />
                </Link>
              </li>
            )
          }) ?? [0, 1, 2].map((i) => <li key={i} className="px-4 py-2"><Skeleton className="h-10" /></li>)}
        </ul>
      </Card>

      {!!data?.recent.length && (
        <Card className="p-0">
          <h2 className="px-4 pt-4 font-bold">Taaza entries · recent</h2>
          <ul className="mt-2 divide-y divide-white/5">
            {data.recent.slice(0, 6).map((r) => (
              <li key={r.transaction_id}>
                <Link to={`/customers/${r.customer_id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-white/5">
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{r.customer}</div>
                    <div className="text-xs text-white/50">{when(r.occurred_at)}</div>
                  </div>
                  <EntryAmount type={r.type} direction={r.direction} amount={r.amount} />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {s && !s.ai_enabled && (
        <div className="rounded-2xl bg-amber-300/10 p-4 text-sm text-amber-100 ring-1 ring-amber-300/30">
          Voice understanding is off (no AI configured). You can still add udhaar and jama by hand from each customer's page.
        </div>
      )}
      {s && (
        <p className="text-xs text-white/40">
          AI: {s.bedrock_enabled ? 'Amazon Bedrock' : 'Bedrock off'}{s.groq_enabled ? ', Groq as backup' : ''} · Voice notes: {s.s3_enabled ? 'Amazon S3' : 'local'} · Speech-to-text: {s.stt_installed ? 'Whisper' : 'browser'}
        </p>
      )}
    </div>
  )
}

/** "+ Rs 500 udhaar" in orange, "− Rs 500 jama" in green: what the entry did to the balance. */
export function EntryAmount({ type, direction, amount }: { type: string; direction?: string | null; amount: number }) {
  const up = type === 'CREDIT' || (type === 'ADJUSTMENT' && direction === 'INCREASE')
  const label = type === 'CREDIT' ? 'udhaar' : type === 'PAYMENT' ? 'jama' : 'durusti'
  return (
    <div className={`shrink-0 text-right ${up ? 'text-orange-300' : 'text-emerald-300'}`}>
      <div className="font-bold tabular-nums">{up ? '+' : '−'} {rs(amount)}</div>
      <div className="text-xs opacity-80">{label}</div>
    </div>
  )
}
