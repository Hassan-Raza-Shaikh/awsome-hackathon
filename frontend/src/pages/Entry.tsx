import { useState } from 'react'
import { useAsync } from '../components/useAsync'
import { when } from '../format'
import { api, ApiError, type Proposal } from '../api'
import { Button, Card, ErrorBanner, inputCls, Spinner } from '../components/ui'
import { ProposalReview } from '../components/ProposalReview'
import { Recorder } from '../components/Recorder'
import { Link } from 'react-router-dom'

const EXAMPLES = [
  'Ali ne 500 diye aur Ahmed ne 1200 nahi 1500 ka saman udhaar liya',
  'Sana baji ne do hazaar diye aur Imran ne dhai hazaar ka ration liya',
  'Ali Khan ko 500 diye',
  'Ahmed ka 1200 udhaar baqi hai',
  'Zubair ne 300 diye',
  'علی رضا نے پانچ سو روپے دیے',
]

export function Entry() {
  const [text, setText] = useState('')
  const [audioKey, setAudioKey] = useState<string | null>(null)
  const [proposal, setProposal] = useState<Proposal | null>(null)
  const [error, setError] = useState<{ msg: string; aiDown: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const pending = useAsync(() => api.get<{ proposal_id: string; source: string; source_text: string; items: number; created_at: string }[]>('/proposals?status=PENDING'), [proposal?.status])

  async function interpret() {
    setBusy(true)
    setError(null)
    setProposal(null)
    try {
      setProposal(await api.post<Proposal>('/interpret', { text, source: audioKey ? 'WEB_VOICE' : 'TEXT', audio_s3_key: audioKey }))
    } catch (e) {
      const err = e as ApiError
      setError({ msg: err.message, aiDown: ['AI_UNAVAILABLE', 'AI_INVALID_OUTPUT'].includes(err.code) })
    } finally {
      setBusy(false)
    }
  }

  function reset() {
    setText('')
    setAudioKey(null)
    setProposal(null)
    setError(null)
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold">Bolo ya likho · Speak or type</h1>
        <p className="text-sm text-stone-500">Urdu, Roman Urdu or English. Several people in one sentence is fine. Nothing is saved until you approve.</p>
      </div>
      <Card className="space-y-3">
        <Recorder onTranscript={(t, k) => { setText(t); setAudioKey(k); setProposal(null) }} onError={(m) => setError({ msg: m, aiDown: false })} />
        <div className="text-center text-xs font-semibold uppercase text-stone-400">ya type karein · or type</div>
        <textarea className={`${inputCls} h-28 text-lg`} placeholder="Ali ne 500 diye aur Ahmed ne 1200 ka saman liya"
          value={text} onChange={(e) => { setText(e.target.value); setProposal(null) }}
          dir="auto" />
        {audioKey && <p className="text-xs text-stone-500">🎙️ Transcript from your voice note. Fix any word before pressing Samjho. (Recording saved: {audioKey.split('/').pop()})</p>}
        <div className="flex gap-2">
          <Button onClick={interpret} disabled={busy || !text.trim()} className="flex-1 text-base">
            {busy ? 'Samajh rahe hain…' : '🧠 Samjho · Interpret'}
          </Button>
          {(text || proposal) && <Button kind="secondary" onClick={reset}>Clear</Button>}
        </div>
        {!text && (
          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map((ex) => (
              <button key={ex} onClick={() => setText(ex)} dir="auto"
                className="rounded-full bg-stone-100 px-3 py-1 text-left text-xs text-stone-700 hover:bg-emerald-50">{ex}</button>
            ))}
          </div>
        )}
      </Card>
      {busy && <Spinner label="Amazon Bedrock is reading the message…" />}
      {error && (
        <div className="space-y-2">
          <ErrorBanner error={error.msg} />
          {error.aiDown && (
            <p className="text-sm text-stone-600">
              The shop still works without AI: open a <Link to="/customers" className="font-semibold text-emerald-800 underline">customer</Link> and use Udhaar / Jama to enter it by hand.
            </p>
          )}
        </div>
      )}
      {proposal && <ProposalReview proposal={proposal} onChange={setProposal} />}
      {!proposal && (pending.data?.length ?? 0) > 0 && (
        <Card>
          <h2 className="mb-2 font-bold">Waiting for approval · Manzoori baqi</h2>
          <ul className="divide-y divide-stone-100">
            {pending.data!.map((p) => (
              <li key={p.proposal_id}>
                <Link to={`/p/${p.proposal_id}`} className="flex items-center justify-between gap-3 py-2 hover:bg-stone-50">
                  <span className="truncate" dir="auto">“{p.source_text}”</span>
                  <span className="shrink-0 text-xs text-stone-500">{p.source === 'WHATSAPP' ? '💬' : p.source === 'WEB_VOICE' ? '🎙️' : '⌨️'} {when(p.created_at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
