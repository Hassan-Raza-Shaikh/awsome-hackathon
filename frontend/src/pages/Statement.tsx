import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, type Statement } from '../api'
import { Button, ErrorBanner, inputCls, Spinner } from '../components/ui'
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
    <div className="mx-auto max-w-3xl p-4 sm:p-8 print:p-0">
      <div className="no-print mb-4 flex flex-wrap items-end gap-2">
        <Link to={`/customers/${id}`} className="mr-auto text-sm font-semibold text-emerald-300">← Back to ledger</Link>
        <label className="text-xs text-white/60">From<input type="date" className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="text-xs text-white/60">To<input type="date" className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <Button onClick={() => window.print()}>🖨️ Print</Button>
      </div>
      <ErrorBanner error={st.error} />
      {!s && <Spinner />}
      {s && (
        <div className="paper space-y-4 rounded-3xl p-8 text-sm shadow-2xl print:rounded-none print:p-0 print:shadow-none">
          <div className="flex items-start justify-between border-b pb-3">
            <div>
              <div className="text-xl font-extrabold">{s.shop.name}</div>
              <div className="text-zinc-500">Customer statement · Hisaab</div>
            </div>
            <span className="rounded-full bg-amber-300 px-3 py-1 text-[11px] font-bold tracking-wider text-amber-950">DEMO DATA</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><div className="text-zinc-500">Customer</div><div className="font-semibold">{s.customer.name}</div><div>{s.customer.phone}</div></div>
            <div className="text-right"><div className="text-zinc-500">Period</div><div className="font-semibold">{day(from)} – {day(to)}</div></div>
          </div>
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b text-left text-zinc-500">
                <th className="py-1">Date</th><th>Entry</th><th className="text-right">Amount</th><th className="text-right">Balance</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b"><td className="py-1" colSpan={3}>Opening balance</td><td className="text-right tabular-nums">{rs(s.opening_balance)}</td></tr>
              {s.entries.map((e) => (
                <tr key={e.id} className="border-b border-zinc-100">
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
          <p className="border-t pt-3 text-xs text-zinc-500">{s.footer} · All names, numbers and amounts are fictional.</p>
        </div>
      )}
    </div>
  )
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between"><span className="text-zinc-500">{k}</span><span className="tabular-nums">{v}</span></div>
}
