import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, newKey, type Customer, type Ledger, type LedgerEntry, type ReminderDraft } from '../api'
import { Button, Card, ErrorBanner, inputCls, Modal, Money, Spinner, TypePill } from '../components/ui'
import { useAsync } from '../components/useAsync'
import { ago, rs, when } from '../format'
import { toast } from '../components/toast'
import { EntryAmount } from './Dashboard'

export function CustomerLedger() {
  const { id = '' } = useParams()
  const cust = useAsync(() => api.get<Customer>(`/customers/${id}`), [id])
  const led = useAsync(() => api.get<Ledger>(`/customers/${id}/ledger`), [id])
  const [entry, setEntry] = useState<'CREDIT' | 'PAYMENT' | null>(null)
  const [adjusting, setAdjusting] = useState<LedgerEntry | null>(null)
  const [reminding, setReminding] = useState(false)
  const [naming, setNaming] = useState(false)
  const reload = () => { void cust.reload(); void led.reload() }

  if (cust.error) return <ErrorBanner error={cust.error} />
  if (!cust.data || !led.data) return <Spinner label="Loading ledger…" />
  const c = cust.data
  const entries = [...led.data.entries].reverse()

  return (
    <div className="space-y-4">
      <Link to="/customers" className="text-sm font-semibold text-white">← Customers</Link>
      <Card>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-tight">{c.name}</h1>
            <div className="text-sm text-muted">{c.phone}</div>
            <button onClick={() => setNaming(true)} className="mt-1 text-left text-sm text-white/70 hover:text-white">
              <span className="text-muted">Pehchaan · also called: </span>
              {c.aliases.length ? c.aliases.join(', ') : <span className="italic text-muted">none</span>}
              <span className="ml-1 text-xs font-semibold text-white underline">edit</span>
            </button>
            <div className="text-sm text-muted">Last payment {ago(c.last_payment_at)}</div>
          </div>
          <div className="shrink-0 text-right">
            <div className="text-xs text-muted">Baqi · owes</div>
            <Money value={c.balance} className={`text-3xl font-semibold tracking-tight ${c.balance > 0 ? 'text-orange-300' : 'text-white/70'}`} />
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button kind="secondary" onClick={() => setEntry('CREDIT')} className="!text-[#fb923c]">+ Udhaar diya</Button>
          <Button kind="secondary" onClick={() => setEntry('PAYMENT')} className="!text-[#22d3ee]">− Paise mile</Button>
          <Button kind="whatsapp" disabled={c.balance <= 0} onClick={() => setReminding(true)} className="disabled:opacity-40">WhatsApp reminder</Button>
          <div className="grid grid-cols-2 gap-2">
            <Link to={`/customers/${id}/statement`} className="inline-flex min-h-11 items-center justify-center rounded-lg border border-line-strong bg-panel px-3 text-sm font-medium hover:bg-white/[0.06]">Statement</Link>
            <a href={`/api/export/ledger.csv?customer_id=${id}`} download className="inline-flex min-h-11 items-center justify-center rounded-lg border border-line-strong bg-panel px-3 text-sm font-medium hover:bg-white/[0.06]">Export CSV</a>
          </div>
        </div>
      </Card>

      <Card className="p-0 overflow-hidden">
        <h2 className="px-4 pt-4 font-bold">Khata · all entries</h2>
        <ul className="mt-2 divide-y divide-line">
          {entries.map((e) => (
            <li key={e.id} className="flex items-start justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <div className="text-sm text-muted">{when(e.occurred_at)}</div>
                {e.note && <div className="mt-0.5">{e.note}</div>}
                {e.reason && <div className="mt-0.5 text-sm text-amber-200">Correction: {e.reason}</div>}
                {e.type !== 'ADJUSTMENT' && (
                  <button className="mt-1 text-xs font-semibold text-muted underline hover:text-white" onClick={() => setAdjusting(e)}>Fix this entry</button>
                )}
              </div>
              <div className="shrink-0 text-right">
                <EntryAmount type={e.type} direction={e.direction} amount={e.amount} />
                <div className="text-xs tabular-nums text-muted">baqi {rs(e.running_balance)}</div>
              </div>
            </li>
          ))}
          <li className="flex justify-between px-4 py-3 text-sm text-muted">
            <span>Opening balance</span><Money value={led.data.opening_balance} />
          </li>
        </ul>
      </Card>

      {entry && <ManualEntry customer={c} type={entry} onClose={() => setEntry(null)} onDone={() => { setEntry(null); reload() }} />}
      {adjusting && <AdjustDialog entry={adjusting} onClose={() => setAdjusting(null)} onDone={() => { setAdjusting(null); reload() }} />}
      {naming && <NicknameDialog customer={c} onClose={() => setNaming(false)} onDone={() => { setNaming(false); reload() }} />}
      {reminding && <ReminderDialog customer={c} onClose={() => setReminding(false)} />}
    </div>
  )
}

function ManualEntry({ customer, type, onClose, onDone }: { customer: Customer; type: 'CREDIT' | 'PAYMENT'; onClose: () => void; onDone: () => void }) {
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [key] = useState(newKey)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      const r = await api.post<{ new_balance: number }>('/transactions', { customer_id: customer.id, type, amount: Number(amount), note: note || null, idempotency_key: key })
      toast(`${type === 'CREDIT' ? 'Udhaar' : 'Jama'} ${rs(Number(amount))} saved · new balance ${rs(r.new_balance)}`)
      onDone()
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }
  return (
    <Modal title={`${type === 'CREDIT' ? 'Udhaar · Credit' : 'Jama · Payment'} for ${customer.name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <input className={`${inputCls} text-2xl font-bold`} inputMode="numeric" autoFocus required placeholder="Rs"
          value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))} />
        <input className={inputCls} placeholder={type === 'CREDIT' ? 'Kya saman? (optional)' : 'Note (optional)'} value={note} onChange={(e) => setNote(e.target.value)} />
        {amount && (
          <p className="text-sm text-muted">
            New balance will be <b>{rs(customer.balance + (type === 'CREDIT' ? 1 : -1) * Number(amount))}</b> (the server recomputes it).
          </p>
        )}
        <ErrorBanner error={error} />
        <Button type="submit" disabled={busy || !amount} className="w-full">Save entry</Button>
      </form>
    </Modal>
  )
}

function AdjustDialog({ entry, onClose, onDone }: { entry: LedgerEntry; onClose: () => void; onDone: () => void }) {
  const [direction, setDirection] = useState<'INCREASE' | 'DECREASE'>(entry.type === 'CREDIT' ? 'DECREASE' : 'INCREASE')
  const [amount, setAmount] = useState('')
  const [correct, setCorrect] = useState('')
  const [reason, setReason] = useState('')
  const [key] = useState(newKey)
  const [error, setError] = useState<string | null>(null)
  function fromCorrect(v: string) {
    setCorrect(v)
    const n = Number(v)
    if (!v || !Number.isInteger(n)) return
    const diff = n - entry.amount
    if (diff === 0) { setAmount(''); return }
    // a smaller credit or larger payment means the customer owes less
    const owesMore = entry.type === 'CREDIT' ? diff > 0 : diff < 0
    setDirection(owesMore ? 'INCREASE' : 'DECREASE')
    setAmount(String(Math.abs(diff)))
    if (!reason) setReason(`${entry.amount} likha tha, asal mein ${n} tha`)
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    try {
      const r = await api.post<{ new_balance: number }>(`/transactions/${entry.id}/adjust`, { direction, amount: Number(amount), reason, idempotency_key: key })
      toast(`Adjustment posted · original kept · new balance ${rs(r.new_balance)}`)
      onDone()
    } catch (err) {
      setError((err as Error).message)
    }
  }
  return (
    <Modal title="Fix an entry · Durusti" onClose={onClose}>
      <p className="mb-3 text-sm text-muted">
        Original: <TypePill type={entry.type} /> <b>{rs(entry.amount)}</b> on {when(entry.occurred_at)}. It stays in the ledger; the correction is a new entry with a reason.
      </p>
      <form onSubmit={submit} className="space-y-3">
        <label className="block text-sm font-medium">What should it have been? (optional helper)
          <input className={inputCls} inputMode="numeric" placeholder="Correct amount" value={correct} onChange={(e) => fromCorrect(e.target.value.replace(/[^\d]/g, ''))} />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <select className={inputCls} value={direction} onChange={(e) => setDirection(e.target.value as 'INCREASE' | 'DECREASE')}>
            <option value="DECREASE">Owes less (−)</option>
            <option value="INCREASE">Owes more (+)</option>
          </select>
          <input className={inputCls} inputMode="numeric" required placeholder="Adjustment Rs" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))} />
        </div>
        <input className={inputCls} required placeholder="Reason (required) · Wajah" value={reason} onChange={(e) => setReason(e.target.value)} />
        <ErrorBanner error={error} />
        <Button type="submit" disabled={!amount || !reason.trim()} className="w-full">Post adjustment</Button>
      </form>
    </Modal>
  )
}

function ReminderDialog({ customer, onClose }: { customer: Customer; onClose: () => void }) {
  const draft = useAsync(() => api.post<ReminderDraft>(`/customers/${customer.id}/reminders/draft`, { tone: 'polite' }), [customer.id])
  const [text, setText] = useState<string | null>(null)
  const [opened, setOpened] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const value = text ?? draft.data?.draft_text ?? ''
  async function open() {
    if (!draft.data) return
    try {
      const r = await api.post<{ wa_link: string | null }>(`/reminders/${draft.data.reminder_id}/open`, { final_text: value })
      if (r.wa_link) { window.open(r.wa_link, '_blank', 'noopener'); toast('Opened in WhatsApp') }
      else setError('This customer has no phone number.')
      setOpened(true)
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return (
    <Modal title={`Reminder for ${customer.name}`} onClose={onClose}>
      {draft.loading && <Spinner label="Drafting a polite reminder…" />}
      <ErrorBanner error={draft.error ?? error} />
      {draft.data && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-x-4 text-sm text-muted">
            <span>Balance (from ledger): <b>{rs(draft.data.balance)}</b></span>
            <span>Last payment: {ago(draft.data.last_payment_at)}</span>
          </div>
          <textarea className={`${inputCls} h-36`} value={value} onChange={(e) => setText(e.target.value)} />
          <p className="text-xs text-muted">
            Drafted by {draft.data.drafted_by === 'bedrock' ? 'Amazon Bedrock (checked: balance matches the ledger)' : draft.data.drafted_by === 'groq' ? 'Groq, the fallback AI (checked: balance matches the ledger)' : 'the standard template'}. Edit freely. Nothing is sent automatically: WhatsApp opens on your phone and you press send.
          </p>
          <Button kind="whatsapp" onClick={open} className="w-full">💬 Open in WhatsApp</Button>
          {opened && <p className="text-sm text-white">Opened in WhatsApp and logged in the audit trail.</p>}
        </div>
      )}
    </Modal>
  )
}

function NicknameDialog({ customer, onClose, onDone }: { customer: Customer; onClose: () => void; onDone: () => void }) {
  const [value, setValue] = useState(customer.aliases.join(', '))
  const [error, setError] = useState<string | null>(null)
  async function save(e: React.FormEvent) {
    e.preventDefault()
    try {
      await api.patch(`/customers/${customer.id}`, { aliases: value.split(',').map((a) => a.trim().toLowerCase()).filter(Boolean) })
      toast('Saved. These words now find this customer by voice.')
      onDone()
    } catch (err) {
      setError((err as Error).message)
    }
  }
  return (
    <Modal title={`What do you call ${customer.name}?`} onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        <p className="text-sm text-muted">
          Words you say for this person, separated by commas, e.g. <i>bilal dhobi, bilal gali wala</i>. When you say one of these,
          the entry is saved to {customer.name} without asking. It also learns these by itself when you choose between two people.
        </p>
        <input className={inputCls} autoFocus value={value} onChange={(e) => setValue(e.target.value)} dir="auto" />
        <ErrorBanner error={error} />
        <Button type="submit" className="w-full">Save</Button>
      </form>
    </Modal>
  )
}
