import { useEffect, useRef, useState, type ReactNode } from 'react'
import { rs, TYPE_LABEL } from '../format'

export function DemoBadge() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-amber-300/15 px-3 py-1 text-[11px] font-bold tracking-wider text-amber-200 ring-1 ring-amber-300/40">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-300 shadow-[0_0_8px_2px_rgb(252_211_77/0.6)]" />
      DEMO DATA
    </span>
  )
}

export function Money({ value, className = '' }: { value: number | null | undefined; className?: string }) {
  return <span className={`tabular-nums ${className}`}>{rs(value)}</span>
}

/** Counts up to the value on first render (dashboard KPIs). */
export function CountUp({ value, money = true, className = '' }: { value: number; money?: boolean; className?: string }) {
  const [n, setN] = useState(0)
  const from = useRef(0)
  useEffect(() => {
    const start = performance.now()
    const a = from.current
    let raf = 0
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / 900)
      const eased = 1 - Math.pow(1 - p, 3)
      setN(Math.round(a + (value - a) * eased))
      if (p < 1) raf = requestAnimationFrame(tick)
      else from.current = value
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value])
  return <span className={`tabular-nums ${className}`}>{money ? rs(n) : n.toLocaleString()}</span>
}

export function TypePill({ type, direction }: { type: string; direction?: string | null }) {
  const t = TYPE_LABEL[type] ?? TYPE_LABEL.UNKNOWN
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${t.cls}`}>
      {t.ur} · {t.en}
      {direction ? (direction === 'INCREASE' ? ' +' : ' −') : ''}
    </span>
  )
}

export function Card({ children, className = '', hover = false }: { children: ReactNode; className?: string; hover?: boolean }) {
  const pad = /(^|\s)p-\d/.test(className) ? '' : 'p-5'
  return <div className={`glass ${pad} ${hover ? 'glass-hover' : ''} ${className}`}>{children}</div>
}

export function Button({
  children, onClick, kind = 'primary', disabled, type = 'button', className = '', title,
}: {
  children: ReactNode; onClick?: () => void; kind?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'whatsapp'
  disabled?: boolean; type?: 'button' | 'submit'; className?: string; title?: string
}) {
  const k = {
    primary: 'bg-gradient-to-br from-emerald-300 to-teal-400 text-emerald-950 shadow-[0_8px_30px_-8px_rgb(45_212_191/0.6)] hover:brightness-110 disabled:from-white/10 disabled:to-white/10 disabled:text-white/35 disabled:shadow-none',
    secondary: 'bg-white/[0.06] text-white ring-1 ring-white/12 hover:bg-white/[0.1] disabled:text-white/30',
    danger: 'bg-rose-500/10 text-rose-200 ring-1 ring-rose-400/30 hover:bg-rose-500/20 disabled:text-white/30',
    ghost: 'text-emerald-300 hover:bg-white/5',
    whatsapp: 'bg-[#25D366] text-[#052e16] shadow-[0_8px_30px_-8px_rgb(37_211_102/0.7)] hover:brightness-110',
  }[kind]
  return (
    <button type={type} title={title} onClick={onClick} disabled={disabled}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl px-4 py-2 text-sm font-bold transition duration-200 active:scale-[0.97] disabled:cursor-not-allowed disabled:active:scale-100 ${k} ${className}`}>
      {children}
    </button>
  )
}

export function ErrorBanner({ error, onRetry }: { error: string | null; onRetry?: () => void }) {
  if (!error) return null
  return (
    <div className="flex animate-pop items-start justify-between gap-3 rounded-2xl bg-rose-500/10 p-3.5 text-sm text-rose-100 ring-1 ring-rose-400/30">
      <span>⚠️ {error}</span>
      {onRetry && <button className="font-semibold underline" onClick={onRetry}>Retry</button>}
    </div>
  )
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-2.5 text-sm text-white/60">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-300 border-t-transparent" />
      {label}
    </div>
  )
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`skeleton ${className}`} />
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-lg animate-pop overflow-y-auto rounded-t-3xl bg-zinc-900/95 p-6 shadow-2xl ring-1 ring-white/10 sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}>
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-extrabold">{title}</h2>
          <button className="grid h-9 w-9 place-items-center rounded-full text-xl text-white/60 hover:bg-white/10" onClick={onClose} aria-label="Close">×</button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  const initials = name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()
  let h = 0
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360
  const s = { sm: 'h-8 w-8 text-[11px]', md: 'h-10 w-10 text-xs', lg: 'h-14 w-14 text-base' }[size]
  return (
    <span className={`grid shrink-0 place-items-center rounded-2xl font-extrabold text-white ring-1 ring-white/15 ${s}`}
      style={{ background: `linear-gradient(135deg, hsl(${h} 60% 45% / .9), hsl(${(h + 40) % 360} 70% 30% / .9))` }}>
      {initials}
    </span>
  )
}

export const inputCls = 'field'
