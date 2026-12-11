import { useState } from 'react'
import { inputCls } from '../components/ui'

const DL = 'M12 4v11m0 0-4-4m4 4 4-4M5 19h14'

function Download({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} download className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#ededed] px-4 text-sm font-medium text-black hover:bg-white">
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d={DL} /></svg>
      {label}
    </a>
  )
}

function isoDaysAgo(n: number) {
  const d = new Date(Date.now() - n * 86400000)
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' })
}

export function ExportPage() {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const qs = new URLSearchParams({ ...(from && { from }), ...(to && { to }) }).toString()
  const presets: [string, number | null][] = [['Last 7 days', 7], ['Last 30 days', 30], ['This year', null], ['All time', -1]]
  function preset(n: number | null) {
    if (n === -1) { setFrom(''); setTo(''); return }
    const today = isoDaysAgo(0)
    setTo(today)
    setFrom(n === null ? `${today.slice(0, 4)}-01-01` : isoDaysAgo(n - 1))
  }
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Export</h1>
        <p className="mt-1 text-sm text-muted">Download your khata as CSV. Opens in Excel or Google Sheets, Urdu names included.</p>
      </div>

      <section className="glass">
        <div className="border-b border-line p-4">
          <h2 className="font-medium">Customers and balances</h2>
          <p className="mt-1 text-sm text-muted">One row per customer: phone, nicknames, balance, last payment, overdue status.</p>
        </div>
        <div className="flex items-center justify-between gap-3 p-4">
          <span className="text-xs text-muted">Balances as of now</span>
          <Download href="/api/export/customers.csv" label="Download customers.csv" />
        </div>
      </section>

      <section className="glass">
        <div className="border-b border-line p-4">
          <h2 className="font-medium">Ledger entries</h2>
          <p className="mt-1 text-sm text-muted">
            Every udhaar, jama and correction: date, customer, amount, balance after, voice or typed, whether it was saved
            automatically, and why that customer was picked.
          </p>
        </div>
        <div className="space-y-4 p-4">
          <div className="flex flex-wrap gap-2">
            {presets.map(([label, n]) => (
              <button key={label} onClick={() => preset(n)} className="rounded-md border border-line-strong px-3 py-1.5 text-sm text-muted hover:bg-white/[0.04] hover:text-white">{label}</button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm text-muted">From
              <input type="date" className={`${inputCls} mt-1`} value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label className="block text-sm text-muted">To
              <input type="date" className={`${inputCls} mt-1`} value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-muted">{from || to ? `${from || 'start'} → ${to || 'today'}` : 'All time'}</span>
            <Download href={`/api/export/ledger.csv${qs ? `?${qs}` : ''}`} label="Download ledger.csv" />
          </div>
        </div>
      </section>

      <p className="text-xs text-muted">One customer only? Open them under Customers and use Export there, or Statement for a printable copy to share.</p>
    </div>
  )
}
