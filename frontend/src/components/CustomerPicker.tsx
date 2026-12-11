import { useEffect, useState } from 'react'
import { api, type Customer } from '../api'
import { inputCls } from './ui'
import { rs } from '../format'

/** Search-as-you-type customer picker. Duplicate names show the phone suffix ("Ali · …0101"). */
export function CustomerPicker({ onPick, initial = '', autoFocus = false }: {
  onPick: (c: Customer) => void; initial?: string; autoFocus?: boolean
}) {
  const [q, setQ] = useState(initial)
  const [list, setList] = useState<Customer[]>([])
  useEffect(() => {
    const t = setTimeout(() => {
      api.get<Customer[]>(`/customers${q ? `?q=${encodeURIComponent(q)}` : ''}`).then(setList).catch(() => setList([]))
    }, 150)
    return () => clearTimeout(t)
  }, [q])
  const firstNames = list.reduce<Record<string, number>>((acc, c) => {
    const f = c.name.split(' ')[0].toLowerCase()
    acc[f] = (acc[f] ?? 0) + 1
    return acc
  }, {})
  return (
    <div>
      <input className={inputCls} placeholder="Naam ya phone · name or phone" value={q} autoFocus={autoFocus}
        onChange={(e) => setQ(e.target.value)} />
      <ul className="mt-2 max-h-60 divide-y divide-stone-100 overflow-y-auto rounded-xl ring-1 ring-stone-200">
        {list.map((c) => (
          <li key={c.id}>
            <button className="flex w-full items-center justify-between px-3 py-2.5 text-left hover:bg-emerald-50" onClick={() => onPick(c)}>
              <span className="font-medium">
                {c.name}
                {firstNames[c.name.split(' ')[0].toLowerCase()] > 1 && <span className="text-stone-500"> · …{c.phone_last4}</span>}
              </span>
              <span className="text-sm tabular-nums text-stone-500">{rs(c.balance)}</span>
            </button>
          </li>
        ))}
        {list.length === 0 && <li className="px-3 py-2.5 text-sm text-stone-500">No customers found</li>}
      </ul>
    </div>
  )
}
