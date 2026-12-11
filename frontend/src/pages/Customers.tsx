import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, type Customer } from '../api'
import { Avatar, Button, ErrorBanner, inputCls, Money, Skeleton } from '../components/ui'
import { CreateCustomerModal } from '../components/ProposalReview'
import { ago } from '../format'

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
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold">Customers</h1>
        <Button onClick={() => setCreating(true)}>+ New</Button>
      </div>
      <input className={inputCls} placeholder="Search name or phone · naam" value={q} onChange={(e) => setQ(e.target.value)} dir="auto" />
      <ErrorBanner error={error} />
      {!list && !error && <div className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}</div>}
      {list && shown.length > 0 && (
        <ul className="glass divide-y divide-white/5">
          {shown.map((c) => (
            <li key={c.id}>
              <Link to={`/customers/${c.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-white/5">
                <Avatar name={c.name} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">
                    {c.name}
                    {firsts[c.name.split(' ')[0].toLowerCase()] > 1 && <span className="font-normal text-white/50"> · …{c.phone_last4}</span>}
                  </div>
                  <div className={`text-xs ${overdue(c) ? 'font-semibold text-amber-300' : 'text-white/50'}`}>
                    {c.balance > 0 ? `Last payment ${ago(c.last_payment_at)}` : 'Nothing owed'}
                  </div>
                </div>
                <Money value={c.balance} className={`font-bold ${c.balance > 0 ? 'text-orange-300' : 'text-white/50'}`} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {list && shown.length === 0 && <p className="text-sm text-white/55">No customer found.</p>}
      {creating && <CreateCustomerModal onClose={() => setCreating(false)} onCreated={(c) => nav(`/customers/${c.id}`)} />}
    </div>
  )
}
