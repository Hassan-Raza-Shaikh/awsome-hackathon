import { useParams } from 'react-router-dom'
import { api, type Proposal } from '../api'
import { Card, ErrorBanner, Spinner } from '../components/ui'
import { ProposalReview } from '../components/ProposalReview'
import { useAsync } from '../components/useAsync'
import { when } from '../format'

/** The page WhatsApp approve cards link to. */
export function ProposalPage() {
  const { id = '' } = useParams()
  const { data, error, setData } = useAsync(() => api.get<Proposal>(`/proposals/${id}`), [id])
  if (error) return <ErrorBanner error={error} />
  if (!data) return <Spinner label="Loading…" />
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Review entries</h1>
      <Card>
        <div className="text-xs font-semibold uppercase text-muted">
          {data.source === 'WHATSAPP' ? '💬 WhatsApp' : data.source === 'WEB_VOICE' ? '🎙️ Voice' : '⌨️ Typed'} · {when(data.created_at)} · {data.status}
        </div>
        <p className="mt-1 text-lg" dir="auto">“{data.source_text}”</p>
        {data.audio_url && <audio controls src={data.audio_url} className="mt-2 w-full" />}
      </Card>
      <ProposalReview proposal={data} onChange={setData} />
    </div>
  )
}
