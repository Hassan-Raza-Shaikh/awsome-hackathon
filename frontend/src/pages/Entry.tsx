import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, ApiError, type Proposal } from '../api'
import { Button, Card, ErrorBanner, inputCls } from '../components/ui'
import { Recorder, type Phase } from '../components/Recorder'
import { VoiceResult, sayProposal } from '../components/VoiceResult'
import { sayAmount, setSpeechOn, speak, speechOn } from '../components/speak'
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
  const [heard, setHeard] = useState<string | null>(null)
  const [proposal, setProposal] = useState<Proposal | null>(null)
  const [error, setError] = useState<{ msg: string; aiDown: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [answer, setAnswer] = useState<AskAnswer | null>(null)
  const [voiceOn, setVoiceOn] = useState(speechOn())
  const resultsRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (proposal || answer || error) resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [proposal?.proposal_id, answer, error])
  const pending = useAsync(() => api.get<{ proposal_id: string; source: string; source_text: string; items: number; created_at: string }[]>('/proposals?status=PENDING'), [proposal?.status])

  async function interpret(t: string = text, audioKey: string | null = null) {
    if (!t.trim() || busy) return
    setBusy(true)
    setError(null)
    setProposal(null)
    setAnswer(null)
    try {
      if (QUESTION.test(t)) {
        const a = await api.post<AskAnswer>('/ask', { text: t })
        if (a.is_question) {
          setAnswer(a)
          speak(a.answers.flatMap((x): { name: string; balance: number }[] => x.status === 'MATCHED' ? [x] : x.candidates)
            .map((r) => `${r.name} ka ${sayAmount(r.balance)} baqi hai.`).join(' ') ||
            (a.total_outstanding !== null ? `Kul udhaar ${sayAmount(a.total_outstanding)} hai.` : ''))
          return
        }
      }
      const p = await api.post<Proposal>('/interpret', { text: t, source: audioKey ? 'WEB_VOICE' : 'TEXT', audio_s3_key: audioKey })
      setProposal(p)
      speak(sayProposal(p))
    } catch (e) {
      const err = e as ApiError
      setError({ msg: err.message, aiDown: ['AI_UNAVAILABLE', 'AI_INVALID_OUTPUT'].includes(err.code) })
      speak('Maaf kijiye, samajh nahi aaya. Dobara bolein.')
    } finally {
      setBusy(false)
    }
  }

  function reset() {
    setText(''); setHeard(null); setProposal(null); setError(null); setAnswer(null)
  }

  const live = proposal?.items.filter((i) => !i.dropped) ?? []
  const phase: Phase = busy ? 'thinking' : error ? 'error'
    : answer ? 'done'
    : proposal ? (live.length && live.every((i) => i.posted_transaction_id) ? 'done' : 'needs') : null

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight">New entry</h1>
        <button onClick={() => { setSpeechOn(!voiceOn); setVoiceOn(!voiceOn); if (!voiceOn) setTimeout(() => speak('Awaaz on'), 50) }}
          aria-label={voiceOn ? 'Turn spoken replies off' : 'Turn spoken replies on'}
          className={`flex h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium ${voiceOn ? 'border-white/30 text-white' : 'border-line text-muted'}`}>
          <span className="text-lg">{voiceOn ? '🔊' : '🔇'}</span>{voiceOn ? 'Awaaz on' : 'Awaaz off'}
        </button>
      </div>

      <div className="py-2">
        <Recorder phase={phase} onStart={reset}
          onTranscript={(t, k) => { setText(t); setHeard(t); void interpret(t, k) }}
          onError={(m) => { setError({ msg: m, aiDown: false }); speak('Dobara bolein.') }} />
      </div>

      <div ref={resultsRef} className="scroll-mt-20" />
      {heard && <p className="text-center text-muted" dir="auto">Suna · heard: <span className="text-white">“{heard}”</span></p>}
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
      {proposal && <VoiceResult proposal={proposal} onChange={setProposal} />}

      <details className="glass group" open={!!text && !heard}>
        <summary className="flex cursor-pointer select-none items-center gap-2 p-4 text-sm font-medium text-muted hover:text-white">
          <span className="text-lg">⌨</span> Type instead · likh kar
        </summary>
        <div className="space-y-3 border-t border-line p-4">
          <textarea className={`${inputCls} h-24 resize-none text-lg`} placeholder="Ali ne 500 diye aur Ahmed ne 1200 ka saman liya"
            value={text} onChange={(e) => { setText(e.target.value); setHeard(null) }} dir="auto" />
          <div className="flex gap-2">
            <Button onClick={() => interpret()} disabled={busy || !text.trim()} className="flex-1 py-3">
              {busy ? 'Checking…' : 'Check · Samjho'}
            </Button>
            {(text || proposal || answer) && <Button kind="secondary" onClick={reset}>Clear</Button>}
          </div>
          <div className="flex flex-col gap-1.5 text-sm">
            {EXAMPLES.map((ex) => (
              <button key={ex} onClick={() => { setText(ex); setHeard(null) }} dir="auto" className="rounded-lg px-3 py-2 text-left text-muted hover:bg-white/[0.04] hover:text-white">{ex}</button>
            ))}
          </div>
        </div>
      </details>

      {!proposal && !answer && !busy && (pending.data?.length ?? 0) > 0 && (
        <Card>
          <h2 className="mb-2 font-medium">Waiting for your check</h2>
          <ul className="divide-y divide-line">
            {pending.data!.map((p) => (
              <li key={p.proposal_id}>
                <Link to={`/p/${p.proposal_id}`} className="flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 hover:bg-white/[0.03]">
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
