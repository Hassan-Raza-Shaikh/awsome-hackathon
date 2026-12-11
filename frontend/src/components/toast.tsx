import { useEffect, useState } from 'react'

type T = { id: number; text: string; kind: 'ok' | 'err' }
let listeners: ((t: T) => void)[] = []
let n = 0

export function toast(text: string, kind: 'ok' | 'err' = 'ok') {
  const t = { id: ++n, text, kind }
  listeners.forEach((l) => l(t))
}

export function Toaster() {
  const [items, setItems] = useState<T[]>([])
  useEffect(() => {
    const l = (t: T) => {
      setItems((xs) => [...xs, t])
      setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== t.id)), 3200)
    }
    listeners.push(l)
    return () => { listeners = listeners.filter((x) => x !== l) }
  }, [])
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 sm:bottom-6" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`animate-pop rounded-lg border px-4 py-3 text-sm font-medium shadow-2xl ${t.kind === 'ok'
          ? 'border-line-strong bg-panel text-white' : 'border-red-500/40 bg-panel text-red-200'}`}>
          {t.kind === 'ok' ? <span className="mr-1.5 text-emerald-400">✓</span> : <span className="mr-1.5">!</span>}{t.text}
        </div>
      ))}
    </div>
  )
}
