import { useEffect, useRef, useState } from 'react'
import { api } from '../api'

const MAX_SECONDS = 60

/** Tap to record, tap to stop. Uploads to /stt (S3 + Whisper) and returns an editable transcript. */
export function Recorder({ onTranscript, onError }: {
  onTranscript: (text: string, audioKey: string) => void
  onError: (msg: string) => void
}) {
  const [state, setState] = useState<'idle' | 'recording' | 'uploading'>('idle')
  const [secs, setSecs] = useState(0)
  const rec = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => { window.clearInterval(timer.current); rec.current?.stream.getTracks().forEach((t) => t.stop()) }, [])

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      onError('This browser cannot record audio. Type the entry instead.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((m) => MediaRecorder.isTypeSupported?.(m))
      const r = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
      chunks.current = []
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data)
      r.onstop = upload
      r.start()
      rec.current = r
      setSecs(0)
      setState('recording')
      timer.current = window.setInterval(() => setSecs((s) => {
        if (s + 1 >= MAX_SECONDS) stop()
        return s + 1
      }), 1000)
    } catch {
      onError('Microphone permission was denied. Type the entry instead.')
    }
  }

  function stop() {
    window.clearInterval(timer.current)
    if (rec.current?.state === 'recording') rec.current.stop()
    rec.current?.stream.getTracks().forEach((t) => t.stop())
  }

  async function upload() {
    setState('uploading')
    const type = rec.current?.mimeType || 'audio/webm'
    const blob = new Blob(chunks.current, { type })
    const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm'
    const fd = new FormData()
    fd.append('audio', blob, `voice.${ext}`)
    try {
      const r = await api.post<{ transcript: string; audio_s3_key: string }>('/stt', fd)
      onTranscript(r.transcript, r.audio_s3_key)
    } catch (e) {
      onError((e as Error).message)
    } finally {
      setState('idle')
    }
  }

  if (state === 'uploading')
    return (
      <button disabled className="flex h-20 w-full items-center justify-center gap-3 rounded-2xl bg-stone-200 text-stone-600">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-stone-600 border-t-transparent" /> Sun rahe hain… transcribing
      </button>
    )
  return (
    <button onClick={state === 'idle' ? start : stop}
      className={`flex h-20 w-full items-center justify-center gap-3 rounded-2xl text-lg font-bold text-white shadow transition ${state === 'recording' ? 'animate-pulse bg-rose-600' : 'bg-emerald-700 hover:bg-emerald-800'}`}>
      <svg viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2Z" /></svg>
      {state === 'recording' ? `Rokein · Stop (${secs}s / ${MAX_SECONDS}s)` : 'Bolo · Tap to speak'}
    </button>
  )
}
