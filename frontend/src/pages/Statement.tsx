import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, type Statement } from '../api'
import { Button, DemoBadge, ErrorBanner, inputCls, Spinner } from '../components/ui'
import { useAsync } from '../components/useAsync'
import { day, rs } from '../format'

const iso = (d: Date) => d.toISOString().slice(0, 10)

export function StatementPage() {
  const { id = '' } = useParams()
  const [from, setFrom] = useState(iso(new Date(Date.now() - 30 * 86400000)))
  const [to, setTo] = useState(iso(new Date()))
  const st = useAsync(() => api.get<Statement>(`/customers/${id}/statement?from=${from}&to=${to}`), [id, from, to])
  const s = st.data
  return (
    <div className="mx-auto max-w-3xl bg-white p-6 print:p-0">
      <div className="no-print mb-4 flex flex-wrap items-end gap-2">
        <Link to={`/customers/${id}`} className="mr-auto text-sm text-emerald-800">← Back to ledger</Link>
        <label className="text-xs">From<input type="date" className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="text-xs">To<input type="date" className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <Button onClick={() => window.print()}>🖨️ Print</Button>
      </div>
      <ErrorBanner error={st.error} />
      {!s && <Spinner />}
      {s && (
        <div className="space-y-4 text-sm">
          <div className="flex items-start justify-between border-b pb-3">
            <div>
              <div className="text-xl font-extrabold">{s.shop.name}</div>
              <div className="text-stone-500">Customer statement · Hisaab</div>
            </div>
            <DemoBadge />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><div className="text-stone-500">Customer</div><div className="font-semibold">{s.customer.name}</div><div>{s.customer.phone}</div></div>
            <div className="text-right"><div className="text-stone-500">Period</div><div className="font-semibold">{day(from)} – {day(to)}</div></div>
          </div>
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b text-left text-stone-500">
                <th className="py-1">Date</th><th>Entry</th><th className="text-right">Amount</th><th className="text-right">Balance</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b"><td className="py-1" colSpan={3}>Opening balance</td><td className="text-right tabular-nums">{rs(s.opening_balance)}</td></tr>
              {s.entries.map((e) => (
                <tr key={e.id} className="border-b border-stone-100">
                  <td className="py-1">{day(e.occurred_at)}</td>
                  <td>{e.type === 'CREDIT' ? 'Udhaar' : e.type === 'PAYMENT' ? 'Jama' : 'Adjustment'}{e.note ? ` · ${e.note}` : ''}{e.reason ? ` (${e.reason})` : ''}</td>
                  <td className="text-right tabular-nums">{e.signed_amount > 0 ? '+' : '−'}{rs(Math.abs(e.signed_amount))}</td>
                  <td className="text-right tabular-nums">{rs(e.running_balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="ml-auto w-64 space-y-1">
            <Row k="Credit (udhaar)" v={rs(s.totals.credit)} />
            <Row k="Payments (jama)" v={`− ${rs(s.totals.payments)}`} />
            <Row k="Adjustments" v={rs(s.totals.adjustments)} />
            <div className="flex justify-between border-t pt-1 text-base font-extrabold"><span>Balance due</span><span className="tabular-nums">{rs(s.closing_balance)}</span></div>
          </div>
          <p className="border-t pt-3 text-xs text-stone-500">{s.footer} · All names, numbers and amounts are fictional.</p>
        </div>
      )}
    </div>
  )
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between"><span className="text-stone-500">{k}</span><span className="tabular-nums">{v}</span></div>
}
