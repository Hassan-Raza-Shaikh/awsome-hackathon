import { Link } from 'react-router-dom'
import { api, type Dashboard as D, type ShopInfo } from '../api'
import { Card, ErrorBanner, Money, Spinner, TypePill } from '../components/ui'
import { useAsync } from '../components/useAsync'
import { ago, when } from '../format'

function Tile({ label, ur, value, tone }: { label: string; ur: string; value: React.ReactNode; tone: string }) {
  return (
    <Card>
      <div className="text-xs font-semibold uppercase tracking-wide text-stone-500">{label}</div>
      <div className="text-xs text-stone-400">{ur}</div>
      <div className={`mt-1 text-2xl font-extrabold tabular-nums ${tone}`}>{value}</div>
    </Card>
  )
}

export function Dashboard() {
  const { data, error, loading, reload } = useAsync(() => api.get<D>('/dashboard/summary'))
  const shop = useAsync(() => api.get<ShopInfo>('/shop'))
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">{shop.data?.name ?? 'Dashboard'}</h1>
          <p className="text-sm text-stone-500">Fictional shop, fictional customers. Every figure below is computed from the ledger.</p>
        </div>
        <Link to="/entry" className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-emerald-700 px-5 text-base font-bold text-white shadow hover:bg-emerald-800">
          🎙️ Bolo / Likho · New entry
        </Link>
      </div>
      {shop.data && !shop.data.ai_enabled && (
        <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
          Amazon Bedrock is not configured (<code>BEDROCK_MODEL_ID</code>). Voice and text understanding are off; manual entry on each customer still works.
        </div>
      )}
      <ErrorBanner error={error} onRetry={reload} />
      {loading && !data && <Spinner label="Loading…" />}
      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Tile label="Total outstanding" ur="Kul udhaar baqi" value={<Money value={data.total_outstanding} />} tone="text-rose-700" />
            <Tile label="Payments today" ur="Aaj jama" value={<Money value={data.payments_today} />} tone="text-emerald-700" />
            <Tile label="Credit today" ur="Aaj udhaar" value={<Money value={data.credit_today} />} tone="text-amber-700" />
            <Tile label="Customers owing" ur="Gahak jin par udhaar hai" value={data.active_customers} tone="text-stone-800" />
          </div>
          {data.pending_proposals > 0 && (
            <Link to="/entry" className="block rounded-xl bg-sky-50 p-3 text-sm font-medium text-sky-900 ring-1 ring-sky-200">
              {data.pending_proposals} entr{data.pending_proposals === 1 ? 'y is' : 'ies are'} waiting for your approval →
            </Link>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <h2 className="mb-3 font-bold">Top balances · Sab se zyada udhaar</h2>
              <ul className="divide-y divide-stone-100">
                {data.top_balances.map((t) => (
                  <li key={t.customer_id}>
                    <Link to={`/customers/${t.customer_id}`} className="flex items-center justify-between py-2.5 hover:bg-stone-50">
                      <div>
                        <div className="font-semibold">{t.name}</div>
                        <div className={`text-xs ${t.last_payment_at && Date.now() - new Date(t.last_payment_at).getTime() > 30 * 86400000 ? 'font-semibold text-rose-700' : 'text-stone-500'}`}>
                          Last payment {ago(t.last_payment_at)}
                        </div>
                      </div>
                      <Money value={t.balance} className="font-bold text-rose-700" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
            <Card>
              <h2 className="mb-3 font-bold">Recent activity · Taaza entries</h2>
              <ul className="divide-y divide-stone-100">
                {data.recent.map((r) => (
                  <li key={r.transaction_id}>
                    <Link to={`/customers/${r.customer_id}`} className="flex items-center justify-between gap-2 py-2.5 hover:bg-stone-50">
                      <div className="min-w-0">
                        <div className="truncate font-semibold">{r.customer}</div>
                        <div className="text-xs text-stone-500">{when(r.occurred_at)}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <TypePill type={r.type} direction={r.direction} />
                        <Money value={r.amount} className="font-semibold" />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
