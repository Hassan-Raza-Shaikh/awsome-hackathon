import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, type Customer } from '../api'
import { Avatar, Button, ErrorBanner, inputCls, Money, Skeleton } from '../components/ui'
import { CreateCustomerModal } from '../components/ProposalReview'
import { ago } from '../format'

type Filter = 'all' | 'owing' | 'overdue'
const overdue = (c: Customer) => c.balance > 0 && (!c.last_payment_at || Date.now() - new Date(c.last_payment_at).getTime() > 30 * 86400000)

export function Customers() {
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [list, setList] = useState<Customer[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const nav = useNavigate()
  useEffect(() => {
    const t = setTimeout(() => {
      api.get<Customer[]>(`/customers${q ? `?q=${encodeURIComponent(q)}` : ''}`)
        .then((l) => { setList(l); setError(null) })
        .catch((e) => setError(e.message))
    }, 150)
    return () => clearTimeout(t)
  }, [q])
  const firsts = (list ?? []).reduce<Record<string, number>>((a, c) => {
    const f = c.name.split(' ')[0].toLowerCase()
    a[f] = (a[f] ?? 0) + 1
    return a
  }, {})
  const shown = (list ?? []).filter((c) => filter === 'all' || (filter === 'owing' ? c.balance > 0 : overdue(c)))
  const counts = { all: list?.length ?? 0, owing: list?.filter((c) => c.balance > 0).length ?? 0, overdue: list?.filter(overdue).length ?? 0 }
  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="eyebrow">Directory</div>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight">Customers <span className="text-white/40">· gahak</span></h1>
        </div>
        <Button onClick={() => setCreating(true)}>＋ New customer</Button>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <input className={`${inputCls} sm:flex-1`} placeholder="🔍  Search name, alias or phone · naam ya phone" value={q} onChange={(e) => setQ(e.target.value)} dir="auto" />
        <div className="flex gap-1 rounded-2xl bg-white/5 p-1 ring-1 ring-white/10">
          {(['all', 'owing', 'overdue'] as Filter[]).map((f) => (
            <button key={f} onClick={() => setFilter(f)}
              className={`rounded-xl px-3.5 py-2 text-sm font-semibold capitalize transition ${filter === f ? 'bg-white/10 text-white' : 'text-white/50 hover:text-white'}`}>
              {f} <span className="text-white/40">{counts[f]}</span>
            </button>
          ))}
        </div>
      </div>
      <ErrorBanner error={error} />
      {!list && !error && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-24" />)}</div>}
      <div className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((c) => (
          <Link key={c.id} to={`/customers/${c.id}`} className="glass glass-hover flex items-center gap-3 p-4">
            <Avatar name={c.name} size="lg" />
            <div className="min-w-0 flex-1">
              <div className="truncate font-bold">
                {c.name}
                {firsts[c.name.split(' ')[0].toLowerCase()] > 1 && <span className="font-normal text-white/45"> · …{c.phone_last4}</span>}
              </div>
              <div className="truncate text-xs text-white/45">{c.phone}</div>
              <div className={`mt-1 text-[11px] ${overdue(c) ? 'font-semibold text-amber-300' : 'text-white/40'}`}>
                {overdue(c) ? '⏰ no payment ' + ago(c.last_payment_at).replace('never', 'yet') : 'active ' + ago(c.last_activity_at)}
              </div>
            </div>
            <div className="text-right">
              <Money value={c.balance} className={`text-lg font-extrabold ${c.balance > 0 ? 'text-orange-300' : 'text-cyan-300'}`} />
              <div className="text-[10px] uppercase tracking-wider text-white/35">{c.balance > 0 ? 'owes' : 'settled'}</div>
            </div>
          </Link>
        ))}
      </div>
      {list && shown.length === 0 && <p className="text-sm text-white/50">No customers match.</p>}
      {creating && <CreateCustomerModal onClose={() => setCreating(false)} onCreated={(c) => nav(`/customers/${c.id}`)} />}
    </div>
  )
}
