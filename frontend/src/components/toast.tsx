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
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4 sm:bottom-6" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`animate-pop rounded-2xl px-4 py-3 text-sm font-semibold shadow-2xl ring-1 backdrop-blur-xl ${t.kind === 'ok'
          ? 'bg-emerald-950/90 text-emerald-100 ring-emerald-400/40' : 'bg-rose-950/90 text-rose-100 ring-rose-400/40'}`}>
          {t.kind === 'ok' ? '✅ ' : '⚠️ '}{t.text}
        </div>
      ))}
    </div>
  )
}
