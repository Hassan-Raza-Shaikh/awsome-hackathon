import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, newKey, type ApproveResult, type Customer, type Proposal, type ProposalItem } from '../api'
import { rs, WARNING_TEXT } from '../format'
import { Button, Card, ErrorBanner, inputCls, Modal, TypePill } from './ui'
import { CustomerPicker } from './CustomerPicker'
import { toast } from './toast'

const INFO = new Set(['SELF_CORRECTION_APPLIED', 'FUZZY_MATCH'])

export function ProposalReview({ proposal, onChange }: { proposal: Proposal; onChange: (p: Proposal) => void }) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [posted, setPosted] = useState<ApproveResult['posted']>([])
  const id = proposal.proposal_id
  const live = proposal.items.filter((i) => !i.dropped)
  const approvable = live.filter((i) => i.can_approve)
  const anyPosted = proposal.items.some((i) => i.posted_transaction_id)
  const closed = proposal.status === 'REJECTED' || proposal.status === 'APPROVED'

  async function refresh() {
    onChange(await api.get<Proposal>(`/proposals/${id}`))
  }

  async function edit(index: number, changes: Record<string, unknown>) {
    setError(null)
    try {
      onChange(await api.patch<Proposal>(`/proposals/${id}`, { items: [{ index, ...changes }] }))
    } catch (e) {
      setError((e as Error).message)
    }
  }

  async function approve(indexes: number[]) {
    setBusy(true)
    setError(null)
    try {
      const r = await api.post<ApproveResult>(`/proposals/${id}/approve`, { item_indexes: indexes, idempotency_key: newKey() })
      setPosted((p) => [...p.filter((x) => !indexes.includes(x.index)), ...r.posted])
      toast(`${r.posted.length} entr${r.posted.length === 1 ? 'y' : 'ies'} saved to the khata`)
      await refresh()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function undo(it: ProposalItem) {
    if (!it.posted_transaction_id) return
    setBusy(true)
    try {
      const r = await api.post<{ new_balance: number }>(`/transactions/${it.posted_transaction_id}/undo`, {})
      toast(`Undone · ${it.match.name} balance back to ${rs(r.new_balance)}`)
      await refresh()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function rejectAll() {
    setBusy(true)
    try {
      onChange(await api.post<Proposal>(`/proposals/${id}/reject`, { reason: 'Rejected in review' }))
      toast('Rejected, nothing saved')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      {proposal.items.some((i) => i.auto_posted) && (
        <p className="text-sm text-emerald-200">Saved hands-free. If anything is wrong, tap Undo.</p>
      )}
      {!anyPosted && proposal.status !== 'REJECTED' && proposal.items.length > 0 && (
        <p className="text-sm text-white/60">Check these, then approve. Nothing is in the khata yet.</p>
      )}
      {proposal.status === 'REJECTED' && (
        <div className="rounded-xl bg-white/5 px-3 py-2 text-sm text-white/75">Rejected. Nothing was saved.</div>
      )}
      {proposal.items.length === 0 && (
        <Card>
          <p className="font-medium">No udhaar or payment found in this message.</p>
          {proposal.unparsed.length > 0 && <p className="mt-1 text-sm text-white/50">Not entries: “{proposal.unparsed.join(' · ')}”</p>}
        </Card>
      )}
      {proposal.items.map((it) => (
        <ItemCard key={it.index} item={it} disabled={closed || busy} undoBusy={busy}
          posted={posted.find((p) => p.index === it.index)}
          onEdit={(c) => edit(it.index, c)} onApprove={() => approve([it.index])} onUndo={() => undo(it)} />
      ))}
      {proposal.unparsed.length > 0 && proposal.items.length > 0 && (
        <p className="text-xs text-white/50">Ignored (not entries): “{proposal.unparsed.join(' · ')}”</p>
      )}
      <ErrorBanner error={error} />
      {!closed && live.length > 0 && (approvable.length > 0 || !anyPosted) && (
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy || approvable.length === 0} onClick={() => approve(approvable.map((i) => i.index))} className="flex-1">
            Approve all ({approvable.length})
          </Button>
          {!anyPosted && <Button kind="danger" disabled={busy} onClick={rejectAll}>Reject</Button>}
        </div>
      )}
    </div>
  )
}

function ItemCard({ item, onEdit, onApprove, onUndo, disabled, undoBusy, posted }: {
  item: ProposalItem; onEdit: (c: Record<string, unknown>) => void; onApprove: () => void; onUndo: () => void; disabled: boolean; undoBusy: boolean
  posted?: ApproveResult['posted'][number]
}) {
  const [editing, setEditing] = useState(false)
  const [picking, setPicking] = useState(false)
  const [creating, setCreating] = useState(false)
  const m = item.match
  const done = !!item.posted_transaction_id
  const blocking = item.warnings.filter((w) => !INFO.has(w))
  const info = item.warnings.filter((w) => INFO.has(w))

  if (item.dropped)
    return (
      <Card className="opacity-60">
        <div className="flex items-center justify-between text-sm">
          <span className="line-through">{item.customer_mention} · {rs(item.amount)}</span>
          {!disabled && <button className="font-semibold text-emerald-300 underline" onClick={() => onEdit({ dropped: false })}>Undo</button>}
        </div>
      </Card>
    )

  return (
    <Card className={item.undone ? 'opacity-60' : done ? 'ring-2 ring-emerald-400/60' : item.can_approve ? '' : 'ring-2 ring-amber-300/50'}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <TypePill type={item.type} direction={item.direction} />
            {item.correction && info.includes('SELF_CORRECTION_APPLIED') && (
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs font-semibold text-white/80">
                {item.correction.from.toLocaleString()} → {item.correction.to.toLocaleString()}
              </span>
            )}
          </div>
          <div className="mt-2 text-xl font-bold">
            {m.status === 'MATCHED' ? m.name : <span className="text-amber-300">{item.customer_mention}?</span>}
            <span className="ml-2 tabular-nums">{rs(item.amount)}</span>
          </div>
          {m.chosen_by_owner && <div className="text-xs text-white/50">Customer chosen by you (said “{item.customer_mention}”)</div>}
          {info.includes('FUZZY_MATCH') && <div className="text-xs font-medium text-amber-300">Heard “{item.customer_mention}”. Approximate match, please check.</div>}
          {item.note && <div className="text-sm text-white/50">{item.note}</div>}
        </div>
        {done && (
          <div className={`rounded-xl px-3 py-2 text-right text-sm ${item.undone ? 'bg-white/5 text-white/60' : 'bg-emerald-400/10 text-emerald-200'}`}>
            {item.undone ? 'Undone' : item.auto_posted ? 'Saved automatically' : 'Saved'}
            {posted && !item.undone && <div className="font-semibold">New balance {rs(posted.new_balance)}</div>}
            {!item.undone && <button onClick={onUndo} disabled={undoBusy} className="mt-1 block w-full text-right text-xs font-bold text-white underline">Undo</button>}
            {m.customer_id && <Link to={`/customers/${m.customer_id}`} className="mt-1 block text-xs font-semibold text-emerald-300 underline">View khata →</Link>}
          </div>
        )}
      </div>

      <p className="mt-2 text-sm italic text-white/55" dir="auto">You said: “{item.evidence}”</p>
      {m.why?.text && (
        <p className={`mt-1 text-sm ${m.why.confidence === 'high' ? 'text-white/70' : 'text-amber-200'}`}>
          <span className="font-semibold">Why this customer: </span>{m.why.text}
        </p>
      )}

      {!done && blocking.length > 0 && (
        <ul className="mt-2 space-y-1">
          {blocking.map((w) => (
            <li key={w} className="text-sm text-amber-200">{WARNING_TEXT[w] ?? w}</li>
          ))}
        </ul>
      )}

      {!done && item.warnings.includes('CORRECTION_OF_PAST_ENTRY') && m.customer_id && (
        <Link to={`/customers/${m.customer_id}`} className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-amber-300/10 px-4 text-sm font-bold text-amber-200 ring-1 ring-amber-300/30 hover:bg-amber-300/20">
          Open {m.name}’s khata to fix the old entry →
        </Link>
      )}

      {!done && m.status === 'AMBIGUOUS' && (
        <div className="mt-3">
          <div className="mb-1 text-sm font-semibold">Kaun sa {item.customer_mention}? · Which one?</div>
          <div className="grid gap-2 sm:grid-cols-2">
            {m.candidates?.map((c) => (
              <button key={c.id} disabled={disabled} onClick={() => onEdit({ customer_id: c.id })}
                className="rounded-xl px-3 py-2 text-left ring-1 ring-white/15 hover:bg-emerald-400/10 hover:ring-emerald-400/60">
                <div className="font-semibold">{c.name} <span className="text-white/50">· …{c.phone_last4}</span></div>
                <div className="text-xs text-white/50">Balance {rs(c.balance)}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {!done && m.status === 'NOT_FOUND' && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button kind="secondary" disabled={disabled} onClick={() => setCreating(true)}>New customer “{item.customer_mention}”</Button>
          <Button kind="secondary" disabled={disabled} onClick={() => setPicking(true)}>Pick existing</Button>
        </div>
      )}

      {!done && (item.type === 'UNKNOWN' || item.warnings.includes('DIRECTION_UNCLEAR')) && (
        <div className="mt-3 flex gap-2">
          <Button kind="secondary" disabled={disabled} className="flex-1" onClick={() => onEdit({ type: 'CREDIT' })}>Udhaar diya (credit)</Button>
          <Button kind="secondary" disabled={disabled} className="flex-1" onClick={() => onEdit({ type: 'PAYMENT' })}>Paise mile (payment)</Button>
        </div>
      )}

      {editing && !done && <EditForm item={item} onSave={(c) => { onEdit(c); setEditing(false) }} onPick={() => setPicking(true)} />}

      {!done && !disabled && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button disabled={!item.can_approve} onClick={onApprove} className="flex-1">Approve</Button>
          <Button kind="secondary" onClick={() => setEditing((e) => !e)}>{editing ? 'Close' : 'Edit'}</Button>
          <Button kind="danger" onClick={() => onEdit({ dropped: true })}>Remove</Button>
        </div>
      )}

      {picking && (
        <Modal title="Pick customer" onClose={() => setPicking(false)}>
          <CustomerPicker initial={item.customer_mention.split(' ')[0]} autoFocus
            onPick={(c) => { onEdit({ customer_id: c.id }); setPicking(false) }} />
        </Modal>
      )}
      {creating && (
        <CreateCustomerModal name={item.customer_mention} onClose={() => setCreating(false)}
          onCreated={(c) => { onEdit({ customer_id: c.id }); setCreating(false) }} />
      )}
    </Card>
  )
}

function EditForm({ item, onSave, onPick }: { item: ProposalItem; onSave: (c: Record<string, unknown>) => void; onPick: () => void }) {
  const [type, setType] = useState(item.type === 'UNKNOWN' ? 'CREDIT' : item.type)
  const [amount, setAmount] = useState(item.amount?.toString() ?? '')
  const [note, setNote] = useState(item.note ?? '')
  const [direction, setDirection] = useState(item.direction ?? 'DECREASE')
  const [reason, setReason] = useState(item.reason ?? '')
  function save() {
    const c: Record<string, unknown> = { type, note }
    const n = Number(amount)
    if (amount && Number.isInteger(n)) c.amount = n
    if (type === 'ADJUSTMENT') Object.assign(c, { direction, reason })
    onSave(c)
  }
  return (
    <div className="mt-3 space-y-2 rounded-xl bg-white/5 p-3">
      <div className="grid grid-cols-2 gap-2">
        <select className={inputCls} value={type} onChange={(e) => setType(e.target.value as typeof type)}>
          <option value="CREDIT">Udhaar · Credit</option>
          <option value="PAYMENT">Jama · Payment</option>
          <option value="ADJUSTMENT">Durusti · Adjustment</option>
        </select>
        <input className={inputCls} inputMode="numeric" placeholder="Amount (Rs)" value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))} />
      </div>
      {type === 'ADJUSTMENT' && (
        <div className="grid grid-cols-2 gap-2">
          <select className={inputCls} value={direction} onChange={(e) => setDirection(e.target.value as 'INCREASE' | 'DECREASE')}>
            <option value="DECREASE">Decrease owed</option>
            <option value="INCREASE">Increase owed</option>
          </select>
          <input className={inputCls} placeholder="Reason (required)" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
      )}
      <input className={inputCls} placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="flex gap-2">
        <Button onClick={save} className="flex-1">Save changes</Button>
        <Button kind="secondary" onClick={onPick}>Change customer</Button>
      </div>
    </div>
  )
}

export function CreateCustomerModal({ name = '', onClose, onCreated }: { name?: string; onClose: () => void; onCreated: (c: Customer) => void }) {
  const [form, setForm] = useState({ name, phone: '', aliases: '', opening_balance: '0' })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      const c = await api.post<Customer>('/customers', {
        name: form.name, phone: form.phone || null, notes: 'DEMO DATA',
        aliases: form.aliases.split(',').map((a) => a.trim()).filter(Boolean),
        opening_balance: Number(form.opening_balance || 0),
      })
      if (c.warnings?.includes('DUPLICATE_NAME')) alertDuplicate(c.name)
      onCreated(c)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title="New customer · Naya customer" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <input className={inputCls} required placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <input className={inputCls} placeholder="Phone (fake for demo, e.g. 0300-0000199)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        <input className={inputCls} placeholder="Aliases, comma separated (e.g. zubair bhai)" value={form.aliases} onChange={(e) => setForm({ ...form, aliases: e.target.value })} />
        <label className="block text-sm text-white/60">Opening balance (Rs)
          <input className={inputCls} inputMode="numeric" value={form.opening_balance} onChange={(e) => setForm({ ...form, opening_balance: e.target.value.replace(/[^\d]/g, '') })} />
        </label>
        <ErrorBanner error={error} />
        <Button type="submit" disabled={busy} className="w-full">Create customer</Button>
      </form>
    </Modal>
  )
}

function alertDuplicate(name: string) {
  console.info(`A customer named ${name} already exists; the picker will show phone suffixes to tell them apart.`)
}

export function ProposalLink({ id }: { id: string }) {
  return <Link to={`/p/${id}`} className="text-emerald-300 underline">open</Link>
}
