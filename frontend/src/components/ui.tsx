import type { ReactNode } from 'react'
import { rs, TYPE_LABEL } from '../format'

export function DemoBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-300 px-2.5 py-0.5 text-xs font-bold tracking-wide text-amber-950">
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
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${t.cls}`}>
      {t.ur} · {t.en}
      {direction ? (direction === 'INCREASE' ? ' +' : ' −') : ''}
    </span>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200 ${className}`}>{children}</div>
}

export function Button({
  children, onClick, kind = 'primary', disabled, type = 'button', className = '', title,
}: {
  children: ReactNode; onClick?: () => void; kind?: 'primary' | 'secondary' | 'danger' | 'ghost'
  disabled?: boolean; type?: 'button' | 'submit'; className?: string; title?: string
}) {
  const k = {
    primary: 'bg-emerald-700 text-white hover:bg-emerald-800 disabled:bg-stone-300',
    secondary: 'bg-white text-stone-800 ring-1 ring-stone-300 hover:bg-stone-50 disabled:text-stone-400',
    danger: 'bg-white text-rose-700 ring-1 ring-rose-300 hover:bg-rose-50 disabled:text-stone-400',
    ghost: 'text-emerald-800 hover:bg-emerald-50',
  }[kind]
  return (
    <button type={type} title={title} onClick={onClick} disabled={disabled}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed ${k} ${className}`}>
      {children}
    </button>
  )
}

export function ErrorBanner({ error, onRetry }: { error: string | null; onRetry?: () => void }) {
  if (!error) return null
  return (
    <div className="flex items-start justify-between gap-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-800 ring-1 ring-rose-200">
      <span>{error}</span>
      {onRetry && <button className="font-semibold underline" onClick={onRetry}>Retry</button>}
    </div>
  )
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-stone-500">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-700 border-t-transparent" />
      {label}
    </div>
  )
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <button className="rounded-lg px-2 text-2xl leading-none text-stone-500 hover:bg-stone-100" onClick={onClose} aria-label="Close">×</button>
        </div>
        {children}
      </div>
    </div>
  )
}

export const inputCls =
  'w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100'
