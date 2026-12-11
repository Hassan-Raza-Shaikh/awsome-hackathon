import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, type Customer } from '../api'
import { Avatar, Button, ErrorBanner, inputCls, Money, Skeleton } from '../components/ui'
import { CreateCustomerModal } from '../components/ProposalReview'
import { ago } from '../format'
import { StatusBadge } from './Dashboard'

const overdue = (c: Customer) => c.balance > 0 && (!c.last_payment_at || Date.now() - new Date(c.last_payment_at).getTime() > 30 * 86400000)

export function Customers() {
  const [q, setQ] = useState('')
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
  // Who owes the most comes first: that is who the shopkeeper is looking for.
  const shown = [...(list ?? [])].sort((a, b) => b.balance - a.balance)
  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Customers</h1>
          <p className="mt-1 text-sm text-muted">{list ? `${list.length} customers · sorted by who owes most` : ' '}</p>
        </div>
        <Button onClick={() => setCreating(true)}>+ Add customer</Button>
      </div>
      <input className={inputCls} placeholder="Search by name, nickname or phone…" value={q} onChange={(e) => setQ(e.target.value)} dir="auto" />
      <ErrorBanner error={error} />
      <div className="glass overflow-hidden">
        <table className="w-full text-sm">
          <thead className="hidden border-b border-line sm:table-header-group">
            <tr><th className="th">Name</th><th className="th">Phone</th><th className="th">Last payment</th><th className="th">Status</th><th className="th text-right">Balance</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {shown.map((c) => (
              <tr key={c.id} className="cursor-pointer hover:bg-white/[0.03]" onClick={() => nav(`/customers/${c.id}`)}>
                <td className="px-4 py-3">
                  <Link to={`/customers/${c.id}`} className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
                    <Avatar name={c.name} size="sm" />
                    <div className="min-w-0">
                      <div className="truncate font-medium">
                        {c.name}
                        {firsts[c.name.split(' ')[0].toLowerCase()] > 1 && <span className="font-normal text-muted"> · …{c.phone_last4}</span>}
                      </div>
                      <div className={`text-xs sm:hidden ${overdue(c) ? 'text-amber-300' : 'text-muted'}`}>
                        {c.balance > 0 ? `Last payment ${ago(c.last_payment_at)}` : 'Settled'}
                      </div>
                    </div>
                  </Link>
                </td>
                <td className="tnum hidden px-4 py-3 text-muted sm:table-cell">{c.phone ?? '–'}</td>
                <td className="hidden px-4 py-3 text-muted sm:table-cell">{ago(c.last_payment_at)}</td>
                <td className="hidden px-4 py-3 sm:table-cell"><StatusBadge c={c} /></td>
                <td className={`tnum px-4 py-3 text-right font-medium ${c.balance > 0 ? '' : 'text-muted'}`}><Money value={c.balance} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list && !error && <div className="space-y-2 p-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}</div>}
        {list && shown.length === 0 && <p className="p-6 text-center text-sm text-muted">No customer found.</p>}
      </div>
      {creating && <CreateCustomerModal onClose={() => setCreating(false)} onCreated={(c) => nav(`/customers/${c.id}`)} />}
    </div>
  )
}
