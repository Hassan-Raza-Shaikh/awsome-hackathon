import { Link } from 'react-router-dom'
import { useState } from 'react'
import { api, newKey, type Proposal, type ProposalItem } from '../api'
import { rs, WARNING_TEXT } from '../format'
import { Avatar } from './ui'
import { sayAmount, speak } from './speak'

/** Big, picture-first result cards: tick / question / warning icons, colour, avatars and one-tap buttons,
 * so the owner can act without reading. Every card is also read aloud. */
export function VoiceResult({ proposal, onChange }: { proposal: Proposal; onChange: (p: Proposal) => void }) {
  const [busy, setBusy] = useState(false)
  const id = proposal.proposal_id
  const refresh = async () => onChange(await api.get<Proposal>(`/proposals/${id}`))

  async function choose(it: ProposalItem, customerId: string, name: string) {
    setBusy(true)
    try {
      const p = await api.patch<Proposal>(`/proposals/${id}`, { items: [{ index: it.index, customer_id: customerId }] })
      const now = p.items[it.index]
      if (now.can_approve) {
        await api.post(`/proposals/${id}/approve`, { item_indexes: [it.index], idempotency_key: newKey() })
        speak(said(now, name))
      } else speak(`${name}. Is entry ko check karein.`)
      await refresh()
    } finally { setBusy(false) }
  }
  async function save(it: ProposalItem) {
    setBusy(true)
    try {
      await api.post(`/proposals/${id}/approve`, { item_indexes: [it.index], idempotency_key: newKey() })
      speak(said(it, it.match.name ?? ''))
      await refresh()
    } finally { setBusy(false) }
  }
  async function undo(it: ProposalItem) {
    if (!it.posted_transaction_id) return
    setBusy(true)
    try {
      await api.post(`/transactions/${it.posted_transaction_id}/undo`, {})
      speak(`${it.match.name}, wapas le liya.`)
      await refresh()
    } finally { setBusy(false) }
  }

  if (proposal.items.length === 0)
    return <Big tone="error" icon="!" title="Koi entry nahi mili" sub="No udhaar or payment heard. Please speak again." />

  return (
    <div className="space-y-3">
      {proposal.items.filter((i) => !i.dropped).map((it) => {
        const name = it.match.name ?? it.customer_mention
        const up = it.type === 'CREDIT'
        if (it.posted_transaction_id && it.undone)
          return <Big key={it.index} tone="muted" icon="↺" title={name} sub={`Wapas le liya · undone · ${rs(it.amount)}`} />
        if (it.posted_transaction_id)
          return (
            <Big key={it.index} tone="done" icon="✓" avatar={name} title={name}
              amount={<span className={up ? 'text-[#fb923c]' : 'text-[#22d3ee]'}>{up ? '+' : '−'} {rs(it.amount)}</span>}
              sub={up ? 'Udhaar likh diya · credit saved' : 'Jama ho gaye · payment saved'} why={it.match.why?.text}>
              <button onClick={() => undo(it)} disabled={busy}
                className="flex h-14 w-full items-center justify-center gap-2 rounded-xl border border-line-strong text-lg font-medium hover:bg-white/[0.05]">
                <span className="text-2xl">↺</span> Undo · wapas
              </button>
            </Big>
          )
        if (it.match.status === 'AMBIGUOUS')
          return (
            <Big key={it.index} tone="needs" icon="?" title={`Kaun sa ${it.customer_mention}?`}
              amount={<span>{up ? '+' : '−'} {rs(it.amount)}</span>} sub="Which one? Tap the person · it will remember">
              <div className="grid gap-2 sm:grid-cols-2">
                {it.match.candidates?.map((c) => (
                  <button key={c.id} disabled={busy} onClick={() => choose(it, c.id, c.name)}
                    className="flex min-h-20 items-center gap-3 rounded-xl border-2 border-line-strong bg-ink px-4 py-3 text-left transition hover:border-amber-400 active:scale-[0.98]">
                    <Avatar name={c.name} size="lg" />
                    <span>
                      <span className="block text-lg font-semibold">{c.name}</span>
                      <span className="block text-sm text-muted">📞 …{c.phone_last4} · baqi {rs(c.balance)}</span>
                    </span>
                  </button>
                ))}
              </div>
            </Big>
          )
        const warn = it.warnings.filter((w) => !['SELF_CORRECTION_APPLIED', 'FUZZY_MATCH'].includes(w))[0]
        return (
          <Big key={it.index} tone="needs" icon="!" avatar={it.match.status === 'MATCHED' ? name : undefined} title={name}
            amount={<span>{up ? '+' : '−'} {rs(it.amount)}</span>} sub={warn ? WARNING_TEXT[warn] ?? warn : 'Please check this one'} why={it.match.why?.text}>
            {it.can_approve
              ? <button onClick={() => save(it)} disabled={busy} className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-[#ededed] text-lg font-semibold text-black hover:bg-white">✓ Theek hai · save</button>
              : <Link to={`/p/${id}`} className="flex h-14 w-full items-center justify-center rounded-xl border border-line-strong text-lg font-medium hover:bg-white/[0.05]">Theek karein · fix →</Link>}
          </Big>
        )
      })}
    </div>
  )
}

/** Sentence read aloud after an entry is saved. */
export function said(it: ProposalItem, name: string) {
  return it.type === 'CREDIT' ? `${name}, ${sayAmount(it.amount)} udhaar likh diya.` : `${name} ke ${sayAmount(it.amount)} jama ho gaye.`
}

/** What to say for the whole result, right after it arrives. */
export function sayProposal(p: Proposal) {
  if (!p.items.length) return 'Koi entry nahi mili. Dobara bolein.'
  return p.items.filter((i) => !i.dropped).map((it) => {
    if (it.posted_transaction_id) return said(it, it.match.name ?? it.customer_mention)
    if (it.match.status === 'AMBIGUOUS') return `Kaun sa ${it.customer_mention}? ${(it.match.candidates ?? []).map((c) => c.name).join(' ya ')}?`
    return `${it.match.name ?? it.customer_mention}, ${sayAmount(it.amount)}. Check karein.`
  }).join(' ')
}

const TONE = {
  done: { box: 'border-emerald-500/40', dot: 'bg-emerald-500 text-black' },
  needs: { box: 'border-amber-400/50', dot: 'bg-amber-400 text-black' },
  error: { box: 'border-red-500/40', dot: 'bg-red-500 text-white' },
  muted: { box: 'border-line opacity-60', dot: 'bg-zinc-700 text-white' },
}

function Big({ tone, icon, avatar, title, amount, sub, why, children }: {
  tone: keyof typeof TONE; icon: string; avatar?: string; title: string; amount?: React.ReactNode; sub?: string; why?: string
  children?: React.ReactNode
}) {
  const t = TONE[tone]
  return (
    <div className={`animate-pop rounded-2xl border-2 bg-panel p-4 ${t.box}`}>
      <div className="flex items-start gap-3">
        <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-full text-3xl font-bold ${t.dot}`}>{icon}</span>
        {avatar && <span className="hidden sm:block"><Avatar name={avatar} size="lg" /></span>}
        <div className="min-w-0 flex-1">
          <div className="text-xl font-semibold leading-tight">{title}</div>
          {amount && <div className="tnum mt-0.5 text-3xl font-semibold">{amount}</div>}
          {sub && <div className="mt-0.5 text-sm text-muted">{sub}</div>}
        </div>
      </div>
      {why && <p className="mt-2 text-xs text-muted">Why this customer: {why}</p>}
      {children && <div className="mt-3">{children}</div>}
    </div>
  )
}
