import { Link } from 'react-router-dom'
import { api, type Dashboard as D, type ShopInfo } from '../api'
import { Avatar, Card, CountUp, ErrorBanner, Money, Skeleton, TypePill } from '../components/ui'
import { TrendChart } from '../components/TrendChart'
import { useAsync } from '../components/useAsync'
import { ago, when } from '../format'

function Kpi({ label, ur, value, accent, money = true }: { label: string; ur: string; value: number; accent: string; money?: boolean }) {
  return (
    <Card hover className="relative overflow-hidden">
      <div className={`absolute -right-6 -top-6 h-24 w-24 rounded-full blur-2xl ${accent}`} />
      <div className="eyebrow">{label}</div>
      <div className="text-xs text-white/40">{ur}</div>
      <CountUp value={value} money={money} className="mt-3 block text-2xl font-extrabold tracking-tight sm:text-3xl" />
    </Card>
  )
}

function Status({ on, label, detail }: { on: boolean; label: string; detail: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${on ? 'bg-emerald-400 shadow-[0_0_10px_2px_rgb(52_211_153/0.6)]' : 'bg-white/25'}`} />
      <div className="min-w-0">
        <div className="text-sm font-semibold">{label}</div>
        <div className="truncate text-xs text-white/45">{detail}</div>
      </div>
    </div>
  )
}

export function Dashboard() {
  const { data, error, reload } = useAsync(() => api.get<D>('/dashboard/summary'))
  const shop = useAsync(() => api.get<ShopInfo>('/shop'))
  const s = shop.data
  const maxBal = Math.max(1, ...(data?.top_balances.map((t) => t.balance) ?? [1]))
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="eyebrow">Shop dashboard</div>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">{s?.name ?? 'Rehman General Store'}</h1>
          <p className="mt-1 text-sm text-white/50">Fictional shop and customers. Every figure is computed from the ledger, never by the AI.</p>
        </div>
      </div>
      <ErrorBanner error={error} onRetry={reload} />

      <div className="grid auto-rows-auto grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4 [&>*]:min-w-0">
        {/* Hero tile */}
        <Card className="relative overflow-hidden col-span-2 md:row-span-2">
          <div className="absolute -left-16 -top-16 h-56 w-56 rounded-full bg-emerald-400/20 blur-3xl" />
          <div className="relative">
            <div className="eyebrow">Total outstanding · kul udhaar baqi</div>
            {data ? (
              <CountUp value={data.total_outstanding} className="mt-2 block text-5xl font-extrabold tracking-tight sm:text-6xl gradient-text" />
            ) : <Skeleton className="mt-3 h-14 w-64" />}
            <div className="mt-1 text-sm text-white/50">owed by {data?.active_customers ?? '…'} customers</div>
            <div className="mt-5">{data ? <TrendChart data={data.daily} /> : <Skeleton className="h-40" />}</div>
          </div>
        </Card>

        {/* Speak CTA */}
        <Link to="/entry" className="group relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-300 via-teal-300 to-cyan-400 p-5 text-emerald-950 shadow-[0_20px_60px_-20px_rgb(45_212_191/0.8)] transition hover:-translate-y-0.5 col-span-2">
          <div className="absolute -right-10 -bottom-12 h-44 w-44 rounded-full bg-white/30 blur-2xl transition group-hover:scale-125" />
          <div className="relative flex items-center gap-4">
            <span className="relative grid h-16 w-16 shrink-0 place-items-center rounded-full bg-emerald-950 text-emerald-300">
              <span className="absolute inset-0 animate-ping rounded-full bg-emerald-950/40" />
              <svg viewBox="0 0 24 24" className="relative h-7 w-7" fill="currentColor"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2Z" /></svg>
            </span>
            <div>
              <div className="text-2xl font-extrabold leading-tight">Bolo ya likho</div>
              <div className="text-sm font-medium text-emerald-950/75">“Ali ne 500 diye aur Ahmed ne 1500 ka saman liya” → approve → done</div>
            </div>
            <span className="ml-auto hidden text-3xl transition group-hover:translate-x-1 sm:block">→</span>
          </div>
        </Link>

        {data ? (
          <>
            <Kpi label="Payments today" ur="Aaj jama" value={data.payments_today} accent="bg-cyan-500/25" />
            <Kpi label="Credit today" ur="Aaj udhaar" value={data.credit_today} accent="bg-orange-500/25" />
          </>
        ) : (
          <><Skeleton className="h-32" /><Skeleton className="h-32" /></>
        )}

        {/* Top balances */}
        <Card className="col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-bold">Top balances <span className="font-normal text-white/40">· sab se zyada udhaar</span></h2>
            <Link to="/customers" className="text-xs font-semibold text-emerald-300">All →</Link>
          </div>
          <ul className="stagger space-y-1">
            {data?.top_balances.map((t) => {
              const overdue = !t.last_payment_at || Date.now() - new Date(t.last_payment_at).getTime() > 30 * 86400000
              return (
                <li key={t.customer_id}>
                  <Link to={`/customers/${t.customer_id}`} className="flex items-center gap-3 rounded-2xl p-2 transition hover:bg-white/5">
                    <Avatar name={t.name} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold">{t.name}</span>
                        <Money value={t.balance} className="font-bold" />
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/5">
                        <div className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-300" style={{ width: `${(t.balance / maxBal) * 100}%` }} />
                      </div>
                      <div className={`mt-1 text-[11px] ${overdue ? 'font-semibold text-amber-300' : 'text-white/40'}`}>
                        {overdue ? '⏰ ' : ''}Last payment {ago(t.last_payment_at)}
                      </div>
                    </div>
                  </Link>
                </li>
              )
            }) ?? [0, 1, 2].map((i) => <Skeleton key={i} className="h-14" />)}
          </ul>
        </Card>

        {/* Recent activity */}
        <Card className="col-span-2 md:row-span-2">
          <h2 className="mb-4 font-bold">Recent activity <span className="font-normal text-white/40">· taaza entries</span></h2>
          <ol className="stagger relative space-y-1 before:absolute before:bottom-3 before:left-[19px] before:top-3 before:w-px before:bg-white/10">
            {data?.recent.map((r) => (
              <li key={r.transaction_id}>
                <Link to={`/customers/${r.customer_id}`} className="relative flex items-center gap-3 rounded-2xl p-2 transition hover:bg-white/5">
                  <Avatar name={r.customer} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{r.customer}</div>
                    <div className="text-[11px] text-white/40">{when(r.occurred_at)}</div>
                  </div>
                  <TypePill type={r.type} direction={r.direction} />
                  <Money value={r.amount} className="w-20 text-right text-sm font-bold" />
                </Link>
              </li>
            ))}
          </ol>
        </Card>

        {/* Pending + system status */}
        <Card className="col-span-2 sm:col-span-1">
          <div className="eyebrow">Waiting for you</div>
          <div className="mt-2 text-4xl font-extrabold">{data?.pending_proposals ?? '–'}</div>
          <div className="text-sm text-white/50">proposal{data?.pending_proposals === 1 ? '' : 's'} to approve</div>
          {!!data?.pending_proposals && <Link to="/entry" className="mt-3 inline-block text-sm font-semibold text-emerald-300">Review →</Link>}
        </Card>
        <Card className="col-span-2 space-y-3 sm:col-span-1">
          <div className="eyebrow">AWS pipeline</div>
          <Status on={!!s?.bedrock_enabled} label="Amazon Bedrock" detail={s?.bedrock_enabled ? `primary AI · ${s.aws_region}` : 'not configured'} />
          <Status on={!!s?.groq_enabled} label="Groq" detail={s?.groq_enabled ? 'fallback AI if Bedrock fails' : 'fallback off (no key)'} />
          <Status on={!!s?.s3_enabled} label="Amazon S3" detail={s?.s3_enabled ? 'voice notes, private, 7-day expiry' : 'local storage (dev)'} />
          <Status on={!!s?.stt_installed} label="Whisper STT" detail={s?.stt_installed ? 'Urdu speech-to-text' : 'not installed'} />
        </Card>
      </div>
      {s && !s.ai_enabled && (
        <div className="rounded-2xl bg-amber-300/10 p-4 text-sm text-amber-100 ring-1 ring-amber-300/30">
          No AI provider is configured (<code className="font-mono">BEDROCK_MODEL_ID</code> or <code className="font-mono">GROQ_API_KEY</code>), so voice and text understanding are off. Manual entry on each customer still works.
        </div>
      )}
    </div>
  )
}
