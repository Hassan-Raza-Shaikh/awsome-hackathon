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
    <div className="glass animate-pop space-y-3 p-5">
      <div className="flex items-center justify-between">
        <div className="eyebrow">Answer from the ledger</div>
        <span className="rounded-full bg-cyan-400/10 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-200 ring-1 ring-cyan-400/30">SQL, not AI</span>
      </div>
      {a.total_outstanding !== null && (
        <div><div className="text-sm text-white/60">Total udhaar baqi</div><div className="gradient-text text-4xl font-extrabold">{rs(a.total_outstanding)}</div></div>
      )}
      {a.answers.some((x) => x.status === 'AMBIGUOUS') && <p className="text-sm text-amber-200">⚠️ More than one customer matches, so here are both.</p>}
      {rows.map((r) => (
        <Link key={r.customer_id} to={`/customers/${r.customer_id}`} className="flex items-center gap-3 rounded-2xl p-2 hover:bg-white/5">
          <Avatar name={r.name} />
          <div className="flex-1">
            <div className="font-bold">{r.name}</div>
            <div className="text-xs text-white/50">Last payment {ago(r.last_payment_at)}</div>
          </div>
          <div className="text-right">
            <div className="text-2xl font-extrabold text-orange-300 tabular-nums">{rs(r.balance)}</div>
            <div className="text-[10px] uppercase tracking-wider text-white/40">baqi</div>
          </div>
        </Link>
      ))}
    </div>
  )
}

const EXAMPLES = [
  'Ali ne 500 diye aur Ahmed ne 1200 nahi 1500 ka saman udhaar liya',
  'Sana baji ne do hazaar diye aur Imran ne dhai hazaar ka ration liya',
  'Ali Khan ko 500 diye',
  'Ahmed ka 1200 udhaar baqi hai',
  'Zubair ne 300 diye',
  'Bilal ka kitna udhaar baqi hai?',
  'علی رضا نے پانچ سو روپے دیے',
]

const STEPS = [
  { t: 'Speak / type', d: 'voice note or text' },
  { t: 'Transcript', d: 'S3 + Whisper' },
  { t: 'Understand', d: 'Amazon Bedrock' },
  { t: 'Check', d: 'numbers & names, in code' },
  { t: 'You approve', d: 'nothing posts before this' },
  { t: 'Ledger', d: 'balance by SQL' },
]

function Pipeline({ step, provider }: { step: number; provider?: string | null }) {
  return (
    <ol className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-6 sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden">
      {STEPS.map((s, i) => {
        const state = i < step ? 'done' : i === step ? 'now' : 'todo'
        return (
          <li key={s.t} className={`relative min-w-[8.5rem] shrink-0 snap-start rounded-2xl px-3 py-2.5 sm:min-w-0 ring-1 transition duration-500 ${state === 'now'
            ? 'bg-emerald-400/15 ring-emerald-300/50 shadow-[0_0_30px_-8px_rgb(52_211_153/0.7)]'
            : state === 'done' ? 'bg-white/[0.06] ring-white/10' : 'ring-white/5'}`}>
            <div className="flex items-center gap-1.5 text-xs font-bold">
              <span className={`grid h-5 w-5 place-items-center rounded-full text-[10px] ${state === 'done' ? 'bg-emerald-300 text-emerald-950' : state === 'now' ? 'bg-white text-emerald-950' : 'bg-white/10 text-white/50'}`}>
                {state === 'done' ? '✓' : i + 1}
              </span>
              <span className={state === 'todo' ? 'text-white/45' : ''}>{s.t}</span>
            </div>
            <div className="mt-0.5 truncate pl-6 text-[10px] text-white/40">
              {i === 2 && provider ? (provider === 'groq' ? 'Groq (fallback)' : 'Amazon Bedrock ✓') : s.d}
            </div>
            {state === 'now' && <span className="absolute inset-x-3 bottom-0 h-px animate-pulse bg-gradient-to-r from-transparent via-emerald-300 to-transparent" />}
          </li>
        )
      })}
    </ol>
  )
}

export function Entry() {
  const [text, setText] = useState('')
  const [audioKey, setAudioKey] = useState<string | null>(null)
  const [heardBy, setHeardBy] = useState<TranscriptSource | null>(null)
  const [proposal, setProposal] = useState<Proposal | null>(null)
  const [error, setError] = useState<{ msg: string; aiDown: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [answer, setAnswer] = useState<AskAnswer | null>(null)
  const [rec, setRec] = useState<'idle' | 'recording' | 'uploading'>('idle')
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

  const anyPosted = proposal?.items.some((i) => i.posted_transaction_id)
  const step = rec === 'recording' ? 0 : rec === 'uploading' ? 1 : busy ? 2
    : proposal ? (proposal.status === 'APPROVED' ? 6 : anyPosted ? 5 : 4)
    : text ? 1 : 0

  return (
    <div className="space-y-5">
      <div>
        <div className="eyebrow">New entry</div>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight">Bolo ya likho <span className="text-white/40">· speak or type</span></h1>
        <p className="mt-1 text-sm text-white/50">Several people in one sentence is fine, and so are corrections like “1200 nahi 1500”. Nothing is saved until you approve.</p>
      </div>
      <Pipeline step={step} provider={proposal?.provider} />
      <Card className="space-y-4">
        <Recorder onState={setRec}
          onTranscript={(t, k, src) => { setText(t); setAudioKey(k); setHeardBy(src); setProposal(null); setError(null) }}
          onError={(m) => setError({ msg: m, aiDown: false })} />
        <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-widest text-white/30">
          <span className="h-px flex-1 bg-white/10" />ya type karein · or type<span className="h-px flex-1 bg-white/10" />
        </div>
        <textarea className={`${inputCls} h-28 resize-none text-lg`} placeholder="Ali ne 500 diye aur Ahmed ne 1200 ka saman liya"
          value={text} onChange={(e) => { setText(e.target.value); setProposal(null); setAnswer(null) }} dir="auto" />
        {heardBy && (
          <p className="text-xs text-white/50">
            🎙️ Transcript from your voice note ({heardBy === 'whisper' ? 'Whisper on the server' : 'browser speech recognition, because the server could not transcribe'}). Fix any word before pressing Samjho.
            {audioKey && <> Recording saved as <span className="font-mono">{audioKey.split('/').pop()}</span>.</>}
          </p>
        )}
        <div className="flex gap-2">
          <Button onClick={interpret} disabled={busy || !text.trim()} className="flex-1 py-3 text-base">
            {busy ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-950 border-t-transparent" /> Samajh rahe hain…</> : <>✨ Samjho · Interpret <kbd className="ml-1 hidden rounded-md bg-emerald-950/15 px-1.5 text-[10px] sm:inline">Ctrl ↵</kbd></>}
          </Button>
          {(text || proposal || answer) && <Button kind="secondary" onClick={reset}>Clear</Button>}
        </div>
        {!text && (
          <div>
            <div className="eyebrow mb-2">Try a hard one</div>
            <div className="flex flex-wrap gap-2">
              {EXAMPLES.map((ex) => (
                <button key={ex} onClick={() => setText(ex)} dir="auto"
                  className="rounded-full bg-white/5 px-3 py-1.5 text-left text-xs text-white/75 ring-1 ring-white/10 transition hover:bg-emerald-400/10 hover:text-white hover:ring-emerald-300/40">{ex}</button>
              ))}
            </div>
          </div>
        )}
      </Card>
      {busy && (
        <div className="space-y-3">
          {[0, 1].map((i) => <div key={i} className="skeleton h-32" />)}
        </div>
      )}
      {error && (
        <div className="space-y-2">
          <ErrorBanner error={error.msg} />
          {error.aiDown && (
            <p className="text-sm text-white/60">
              The shop still works without AI: open a <Link to="/customers" className="font-semibold text-emerald-300 underline">customer</Link> and use Udhaar / Jama to enter it by hand.
            </p>
          )}
        </div>
      )}
      {answer && <AnswerCard a={answer} />}
      {proposal && <ProposalReview proposal={proposal} onChange={setProposal} />}
      {!proposal && !answer && !busy && (pending.data?.length ?? 0) > 0 && (
        <Card>
          <h2 className="mb-3 font-bold">Waiting for approval <span className="font-normal text-white/40">· manzoori baqi</span></h2>
          <ul className="divide-y divide-white/5">
            {pending.data!.map((p) => (
              <li key={p.proposal_id}>
                <Link to={`/p/${p.proposal_id}`} className="flex items-center justify-between gap-3 rounded-xl px-2 py-2.5 hover:bg-white/5">
                  <span className="truncate" dir="auto">“{p.source_text}”</span>
                  <span className="shrink-0 text-xs text-white/50">{p.source === 'WHATSAPP' ? '💬' : p.source === 'WEB_VOICE' ? '🎙️' : '⌨️'} {when(p.created_at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
