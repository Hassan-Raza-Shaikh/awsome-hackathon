import { useEffect, type ReactNode } from 'react'
import { rs, TYPE_LABEL } from '../format'

export function DemoBadge() {
  return (
    <span className="shrink-0 whitespace-nowrap rounded-full bg-amber-300/15 px-2.5 py-1 text-[11px] font-bold text-amber-200 ring-1 ring-amber-300/40">
      DEMO DATA
    </span>
  )
}

export function Money({ value, className = '' }: { value: number | null | undefined; className?: string }) {
  return <span className={`tabular-nums ${className}`}>{rs(value)}</span>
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

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  const pad = /(^|\s)p-\d/.test(className) ? '' : 'p-4'
  return <div className={`glass ${pad} ${className}`}>{children}</div>
}

export function Button({
  children, onClick, kind = 'primary', disabled, type = 'button', className = '', title,
}: {
  children: ReactNode; onClick?: () => void; kind?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'whatsapp'
  disabled?: boolean; type?: 'button' | 'submit'; className?: string; title?: string
}) {
  const k = {
    primary: 'bg-emerald-400 text-emerald-950 hover:bg-emerald-300 disabled:bg-white/10 disabled:text-white/35',
    secondary: 'bg-white/[0.06] text-white ring-1 ring-white/12 hover:bg-white/[0.1] disabled:text-white/30',
    danger: 'bg-rose-500/10 text-rose-200 ring-1 ring-rose-400/30 hover:bg-rose-500/20 disabled:text-white/30',
    ghost: 'text-emerald-300 hover:bg-white/5',
    whatsapp: 'bg-[#25D366] text-[#052e16] hover:brightness-110',
  }[kind]
  return (
    <button type={type} title={title} onClick={onClick} disabled={disabled}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-base font-bold transition disabled:cursor-not-allowed ${k} ${className}`}>
      {children}
    </button>
  )
}

export function ErrorBanner({ error, onRetry }: { error: string | null; onRetry?: () => void }) {
  if (!error) return null
  return (
    <div className="flex items-start justify-between gap-3 rounded-2xl bg-rose-500/10 p-3.5 text-sm text-rose-100 ring-1 ring-rose-400/30">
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
  return <div className={`animate-pulse rounded-xl bg-white/5 ${className}`} />
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-lg animate-pop overflow-y-auto rounded-t-2xl bg-zinc-900 p-5 ring-1 ring-white/10 sm:rounded-2xl"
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
  const s = { sm: 'h-8 w-8 text-[11px]', md: 'h-10 w-10 text-xs', lg: 'h-12 w-12 text-sm' }[size]
  return <span className={`grid shrink-0 place-items-center rounded-full bg-white/10 font-bold text-white/80 ${s}`}>{initials}</span>
}

export const inputCls = 'field'
