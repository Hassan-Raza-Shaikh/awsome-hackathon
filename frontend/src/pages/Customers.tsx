import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, type Customer } from '../api'
import { Button, Card, ErrorBanner, inputCls, Money, Spinner } from '../components/ui'
import { CreateCustomerModal } from '../components/ProposalReview'
import { ago } from '../format'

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
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold">Customers · Gahak</h1>
        <Button onClick={() => setCreating(true)}>➕ New</Button>
      </div>
      <input className={inputCls} placeholder="Search name, alias or phone · Naam ya phone" value={q} onChange={(e) => setQ(e.target.value)} />
      <ErrorBanner error={error} />
      {!list && !error && <Spinner />}
      <Card className="p-0">
        <ul className="divide-y divide-stone-100">
          {list?.map((c) => (
            <li key={c.id}>
              <Link to={`/customers/${c.id}`} className="flex items-center justify-between px-4 py-3 hover:bg-stone-50">
                <div>
                  <div className="font-semibold">
                    {c.name}
                    {firsts[c.name.split(' ')[0].toLowerCase()] > 1 && <span className="font-normal text-stone-500"> · …{c.phone_last4}</span>}
                  </div>
                  <div className="text-xs text-stone-500">{c.phone} · last activity {ago(c.last_activity_at)}</div>
                </div>
                <Money value={c.balance} className={`font-bold ${c.balance > 0 ? 'text-rose-700' : 'text-emerald-700'}`} />
              </Link>
            </li>
          ))}
          {list?.length === 0 && <li className="px-4 py-3 text-sm text-stone-500">No customers match “{q}”.</li>}
        </ul>
      </Card>
      {creating && <CreateCustomerModal onClose={() => setCreating(false)} onCreated={(c) => nav(`/customers/${c.id}`)} />}
    </div>
  )
}
