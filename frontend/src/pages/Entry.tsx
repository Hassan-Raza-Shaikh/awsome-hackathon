import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, ApiError, type Proposal } from '../api'
import { Button, Card, ErrorBanner, inputCls } from '../components/ui'
import { ProposalReview } from '../components/ProposalReview'
import { Recorder, type TranscriptSource } from '../components/Recorder'
import { useAsync } from '../components/useAsync'
import { ago, rs, when } from '../format'
import { Avatar } from '../components/ui'

type AskAnswer = {
  is_question: boolean; total_outstanding: number | null
  answers: ({ mention: string; status: 'MATCHED'; customer_id: string; name: string; balance: number; last_payment_at: string | null }
    | { mention: string; status: 'AMBIGUOUS'; candidates: { customer_id: string; name: string; phone_last4: string; balance: number; last_payment_at: string | null }[] })[]
}
const QUESTION = /\b(kitna|kitne|kitni|how much|balance|hisaab|hisab|owe|owes)\b|کتنا|کتنے|\?/i

function AnswerCard({ a }: { a: AskAnswer }) {
  type Row = { customer_id: string; name: string; balance: number; last_payment_at: string | null }
  const rows: Row[] = a.answers.flatMap((x): Row[] => x.status === 'MATCHED' ? [x] : x.candidates)
  return (
    <div className="glass space-y-3 p-4">
      <div className="eyebrow">From your khata</div>
      {a.total_outstanding !== null && (
        <div><div className="text-sm text-muted">Total udhaar baqi</div><div className="text-4xl font-semibold tracking-tight">{rs(a.total_outstanding)}</div></div>
      )}
      {a.answers.some((x) => x.status === 'AMBIGUOUS') && <p className="text-sm text-amber-200">More than one customer has this name, so here are all of them.</p>}
      {rows.map((r) => (
        <Link key={r.customer_id} to={`/customers/${r.customer_id}`} className="flex items-center gap-3 rounded-xl p-2 hover:bg-white/[0.03]">
          <Avatar name={r.name} />
          <div className="flex-1">
            <div className="font-bold">{r.name}</div>
            <div className="text-xs text-muted">Last payment {ago(r.last_payment_at)}</div>
          </div>
          <div className="text-right">
            <div className="text-2xl font-semibold tracking-tight tabular-nums text-orange-300">{rs(r.balance)}</div>
            <div className="text-[10px] uppercase tracking-wider text-muted">baqi</div>
          </div>
        </Link>
      ))}
    </div>
  )
}

const EXAMPLES = [
  'Ali ne 500 diye aur Ahmed ne 1200 nahi 1500 ka saman udhaar liya',
  'Sana baji ne do hazaar diye aur Imran ne dhai hazaar ka ration liya',
  'Bilal ka kitna udhaar baqi hai?',
  'علی رضا نے پانچ سو روپے دیے',
]

export function Entry() {
  const [text, setText] = useState('')
  const [audioKey, setAudioKey] = useState<string | null>(null)
  const [heardBy, setHeardBy] = useState<TranscriptSource | null>(null)
  const [proposal, setProposal] = useState<Proposal | null>(null)
  const [error, setError] = useState<{ msg: string; aiDown: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [answer, setAnswer] = useState<AskAnswer | null>(null)
  const pending = useAsync(() => api.get<{ proposal_id: string; source: string; source_text: string; items: number; created_at: string }[]>('/proposals?status=PENDING'), [proposal?.status])

  async function interpret() {
    if (!text.trim() || busy) return
    setBusy(true)
    setError(null)
    setProposal(null)
    setAnswer(null)
    try {
      if (QUESTION.test(text)) {
        const a = await api.post<AskAnswer>('/ask', { text })
        if (a.is_question) { setAnswer(a); return }
      }
      setProposal(await api.post<Proposal>('/interpret', { text, source: audioKey ? 'WEB_VOICE' : 'TEXT', audio_s3_key: audioKey }))
    } catch (e) {
      const err = e as ApiError
      setError({ msg: err.message, aiDown: ['AI_UNAVAILABLE', 'AI_INVALID_OUTPUT'].includes(err.code) })
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') void interpret() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  function reset() {
    setText(''); setAudioKey(null); setHeardBy(null); setProposal(null); setError(null); setAnswer(null)
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">New entry</h1>
        <p className="mt-1 text-sm text-muted">Bolo ya likho. Several people in one sentence is fine.</p>
      </div>
      <Card className="space-y-4">
        <Recorder
          onTranscript={(t, k, src) => { setText(t); setAudioKey(k); setHeardBy(src); setProposal(null); setError(null) }}
          onError={(m) => setError({ msg: m, aiDown: false })} />
        <div className="text-center text-sm text-muted">ya likh dein · or type it</div>
        <textarea className={`${inputCls} h-24 resize-none text-lg`} placeholder="Ali ne 500 diye aur Ahmed ne 1200 ka saman liya"
          value={text} onChange={(e) => { setText(e.target.value); setProposal(null); setAnswer(null) }} dir="auto" />
        {heardBy && <p className="text-sm text-muted">This is what we heard. Fix any word, then press Check.</p>}
        <div className="flex gap-2">
          <Button onClick={interpret} disabled={busy || !text.trim()} className="flex-1 py-3 text-lg">
            {busy ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-black border-t-transparent" /> Checking…</> : 'Check · Samjho'}
          </Button>
          {(text || proposal || answer) && <Button kind="secondary" onClick={reset}>Clear</Button>}
        </div>
        <p className="text-xs text-muted">Clear entries save by themselves. Anything unsure waits for you, and every entry has Undo.</p>
        {!text && (
          <details className="text-sm text-muted">
            <summary className="cursor-pointer select-none">Examples</summary>
            <div className="mt-2 flex flex-col gap-1.5">
              {EXAMPLES.map((ex) => (
                <button key={ex} onClick={() => setText(ex)} dir="auto" className="rounded-lg bg-white/5 px-3 py-2 text-left hover:bg-white/10">{ex}</button>
              ))}
            </div>
          </details>
        )}
      </Card>
      {error && (
        <div className="space-y-2">
          <ErrorBanner error={error.msg} />
          {error.aiDown && (
            <p className="text-sm text-muted">
              The shop still works without AI: open a <Link to="/customers" className="font-semibold text-white underline">customer</Link> and use Udhaar / Jama to enter it by hand.
            </p>
          )}
        </div>
      )}
      {answer && <AnswerCard a={answer} />}
      {proposal && <ProposalReview proposal={proposal} onChange={setProposal} />}
      {!proposal && !answer && !busy && (pending.data?.length ?? 0) > 0 && (
        <Card>
          <h2 className="mb-2 font-bold">Waiting for your approval</h2>
          <ul className="divide-y divide-line">
            {pending.data!.map((p) => (
              <li key={p.proposal_id}>
                <Link to={`/p/${p.proposal_id}`} className="flex items-center justify-between gap-3 rounded-xl px-2 py-2.5 hover:bg-white/[0.03]">
                  <span className="truncate" dir="auto">“{p.source_text}”</span>
                  <span className="shrink-0 text-xs text-muted">{when(p.created_at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
