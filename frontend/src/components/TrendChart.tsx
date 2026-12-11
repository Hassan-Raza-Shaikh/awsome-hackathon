import { useState } from 'react'
import { rs } from '../format'

// Validated (dataviz validator, dark surface): cyan/orange pass lightness, CVD and contrast checks.
export const SERIES = { payments: '#0891b2', credit: '#ea580c' } as const

type Day = { date: string; credit: number; payments: number }

/** 14-day grouped bars: credit given vs payments received, per day. */
export function TrendChart({ data }: { data: Day[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 560, H = 170, padB = 22, padT = 4
  const max = Math.max(1, ...data.map((d) => Math.max(d.credit, d.payments)))
  const slot = W / data.length
  const bw = Math.min(12, (slot - 8) / 2)
  const y = (v: number) => H - padB - (v / max) * (H - padB - padT)
  const label = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('en-PK', { day: 'numeric', month: 'short' })
  const bar = (x: number, v: number, color: string) => {
    if (v <= 0) return null
    const top = y(v), h = H - padB - top, r = Math.min(4, h)
    return <path d={`M${x},${H - padB} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${H - padB} Z`} fill={color} />
  }
  const h = hover !== null ? data[hover] : null
  return (
    <div className="relative">
      <div className="mb-2 flex items-center gap-4 text-xs text-white/70">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: SERIES.credit }} />Udhaar given (credit)</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: SERIES.payments }} />Jama received (payments)</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Credit and payments per day, last 14 days">
        {[0.5, 1].map((f) => (
          <line key={f} x1={0} x2={W} y1={y(max * f)} y2={y(max * f)} stroke="rgb(255 255 255 / 0.07)" strokeDasharray="3 4" />
        ))}
        <line x1={0} x2={W} y1={H - padB} y2={H - padB} stroke="rgb(255 255 255 / 0.15)" />
        {data.map((d, i) => {
          const x0 = i * slot + (slot - (bw * 2 + 2)) / 2
          return (
            <g key={d.date} opacity={hover === null || hover === i ? 1 : 0.45}>
              {bar(x0, d.credit, SERIES.credit)}
              {bar(x0 + bw + 2, d.payments, SERIES.payments)}
              {(i % 3 === 1 || i === data.length - 1) && (
                <text x={i * slot + slot / 2} y={H - 6} textAnchor="middle" fontSize="10" fill="rgb(255 255 255 / 0.45)">
                  {i === data.length - 1 ? 'Today' : label(d.date)}
                </text>
              )}
              <rect x={i * slot} y={0} width={slot} height={H} fill="transparent"
                onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} tabIndex={0} />
            </g>
          )
        })}
        <text x={2} y={y(max) + 11} fontSize="10" fill="rgb(255 255 255 / 0.45)">{rs(max)}</text>
      </svg>
      {h && hover !== null && (
        <div className="pointer-events-none absolute top-6 z-10 -translate-x-1/2 rounded-xl bg-zinc-900/95 px-3 py-2 text-xs shadow-xl ring-1 ring-white/10"
          style={{ left: `${((hover + 0.5) / data.length) * 100}%` }}>
          <div className="mb-1 font-bold">{label(h.date)}</div>
          <div className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: SERIES.credit }} />Credit <b className="ml-auto pl-3 tabular-nums">{rs(h.credit)}</b></div>
          <div className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: SERIES.payments }} />Payments <b className="ml-auto pl-3 tabular-nums">{rs(h.payments)}</b></div>
        </div>
      )}
      <table className="sr-only">
        <caption>Credit and payments per day</caption>
        <tbody>{data.map((d) => <tr key={d.date}><td>{d.date}</td><td>{d.credit}</td><td>{d.payments}</td></tr>)}</tbody>
      </table>
    </div>
  )
}

/** Running balance after each ledger entry (step line). Single series: no legend; hover shows the entry. */
export function BalanceChart({ points }: { points: { at: string; balance: number; label: string }[] }) {
  const [hover, setHover] = useState<number | null>(null)
  if (points.length < 2) return null
  const W = 560, H = 120, pad = 6
  const ts = points.map((p) => new Date(p.at).getTime())
  const t0 = ts[0], t1 = Math.max(ts[ts.length - 1], t0 + 1)
  const max = Math.max(1, ...points.map((p) => p.balance))
  const x = (t: number) => pad + ((t - t0) / (t1 - t0)) * (W - pad * 2)
  const y = (v: number) => H - pad - (v / max) * (H - pad * 2 - 12)
  let d = `M${x(ts[0])},${y(points[0].balance)}`
  points.slice(1).forEach((p, i) => { d += ` H${x(ts[i + 1])} V${y(p.balance)}` })
  const area = `${d} V${H - pad} H${x(ts[0])} Z`
  const h = hover !== null ? points[hover] : null
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-28 w-full" role="img" aria-label="Balance over time"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect()
          const t = t0 + (((e.clientX - r.left) / r.width) * W - pad) / (W - pad * 2) * (t1 - t0)
          let best = 0
          ts.forEach((v, i) => { if (Math.abs(v - t) < Math.abs(ts[best] - t)) best = i })
          setHover(best)
        }}>
        <defs>
          <linearGradient id="balfill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#14b8a6" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#14b8a6" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill="url(#balfill)" />
        <path d={d} fill="none" stroke="#2dd4bf" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        {h && hover !== null && (
          <>
            <line x1={x(ts[hover])} x2={x(ts[hover])} y1={0} y2={H} stroke="rgb(255 255 255 / 0.25)" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />

          </>
        )}
      </svg>
      <span className="absolute right-1 top-0 text-[10px] text-white/45">peak {rs(max)}</span>
      {h && hover !== null && (
        <span className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-teal-300 ring-2 ring-ink"
          style={{ left: `${(x(ts[hover]) / W) * 100}%`, top: `${(y(h.balance) / H) * 100}%` }} />
      )}
      {h && hover !== null && (
        <div className="pointer-events-none absolute -top-12 z-10 -translate-x-1/2 rounded-xl bg-zinc-900/95 px-3 py-2 text-xs shadow-xl ring-1 ring-white/10"
          style={{ left: `${Math.min(85, Math.max(15, (x(ts[hover]) / W) * 100))}%` }}>
          <div className="font-bold tabular-nums">{rs(h.balance)}</div>
          <div className="text-white/60">{h.label}</div>
        </div>
      )}
    </div>
  )
}
