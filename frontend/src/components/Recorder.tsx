import { useEffect, useRef, useState } from 'react'
import { api, ApiError } from '../api'

const MAX_SECONDS = 60
const BARS = 20

type SR = {
  lang: string; continuous: boolean; interimResults: boolean
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null
  onerror: (() => void) | null
  start: () => void; stop: () => void
}
const SpeechRec = (window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR })
const SpeechRecognitionCtor = SpeechRec.SpeechRecognition ?? SpeechRec.webkitSpeechRecognition

export type TranscriptSource = 'whisper' | 'browser'

/**
 * Tap to record, tap to stop. The audio goes to /stt (stored in S3, transcribed by Whisper on the server).
 * While recording, the browser's own speech recognition (Chrome) runs as live captions and as a fallback
 * if the server cannot transcribe. A live waveform shows the mic is hearing you.
 */
export function Recorder({ onTranscript, onError, onState }: {
  onTranscript: (text: string, audioKey: string | null, source: TranscriptSource) => void
  onError: (msg: string) => void
  onState?: (s: 'idle' | 'recording' | 'uploading') => void
}) {
  const [state, setStateRaw] = useState<'idle' | 'recording' | 'uploading'>('idle')
  const [secs, setSecs] = useState(0)
  const [levels, setLevels] = useState<number[]>(() => Array(BARS).fill(0.08))
  const [live, setLive] = useState('')
  const [lang, setLang] = useState<'ur-PK' | 'en-IN'>('ur-PK')
  const rec = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])
  const timer = useRef<number | undefined>(undefined)
  const raf = useRef(0)
  const ctx = useRef<AudioContext | null>(null)
  const sr = useRef<SR | null>(null)
  const browserText = useRef('')

  const setState = (s: typeof state) => { setStateRaw(s); onState?.(s) }

  useEffect(() => () => cleanup(), [])

  function cleanup() {
    window.clearInterval(timer.current)
    cancelAnimationFrame(raf.current)
    rec.current?.stream.getTracks().forEach((t) => t.stop())
    void ctx.current?.close().catch(() => {})
    ctx.current = null
    try { sr.current?.stop() } catch { /* already stopped */ }
  }

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      onError('This browser cannot record audio. Type the entry instead.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((m) => MediaRecorder.isTypeSupported?.(m))
      const r = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
      chunks.current = []
      r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data) }
      r.onstop = upload
      r.start(250)
      rec.current = r

      // live waveform
      const ac = new AudioContext()
      const an = ac.createAnalyser()
      an.fftSize = 1024
      ac.createMediaStreamSource(stream).connect(an)
      ctx.current = ac
      void ac.resume()
      const buf = new Uint8Array(an.fftSize)
      let history: number[] = Array(BARS).fill(0.08)
      let last = 0
      const draw = (t: number) => {
        if (t - last > 70) {  // ~14 samples/s: a scrolling voice-memo style level meter
          last = t
          an.getByteTimeDomainData(buf)
          let sum = 0
          for (const v of buf) sum += ((v - 128) / 128) ** 2
          const rms = Math.sqrt(sum / buf.length)
          history = [...history.slice(1), Math.min(1, Math.max(0.08, rms * 3.2))]
          setLevels(history)
        }
        raf.current = requestAnimationFrame(draw)
      }
      raf.current = requestAnimationFrame(draw)

      // browser captions + fallback transcript
      browserText.current = ''
      setLive('')
      if (SpeechRecognitionCtor) {
        try {
          const s = new SpeechRecognitionCtor()
          s.lang = lang
          s.continuous = true
          s.interimResults = true
          s.onresult = (e) => {
            let fin = '', interim = ''
            for (let i = 0; i < e.results.length; i++) {
              const res = e.results[i]
              if (res.isFinal) fin += res[0].transcript + ' '
              else interim += res[0].transcript
            }
            browserText.current = fin.trim()
            setLive((fin + interim).trim())
          }
          s.onerror = () => {}
          s.start()
          sr.current = s
        } catch { sr.current = null }
      }

      setSecs(0)
      setState('recording')
      timer.current = window.setInterval(() => setSecs((x) => {
        if (x + 1 >= MAX_SECONDS) stop()
        return x + 1
      }), 1000)
    } catch {
      onError('Microphone permission was denied. Type the entry instead.')
    }
  }

  function stop() {
    if (rec.current?.state === 'recording') rec.current.stop()
    cleanup()
    setLevels(Array(BARS).fill(0.08))
  }

  async function upload() {
    setState('uploading')
    const type = rec.current?.mimeType || 'audio/webm'
    const blob = new Blob(chunks.current, { type })
    const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm'
    const fd = new FormData()
    fd.append('audio', blob, `voice.${ext}`)
    // give the browser recogniser a moment to deliver its last result
    await new Promise((r) => setTimeout(r, 400))
    try {
      const r = await api.post<{ transcript: string; audio_s3_key: string }>('/stt', fd)
      onTranscript(r.transcript, r.audio_s3_key, 'whisper')
    } catch (e) {
      const err = e as ApiError
      const key = (err.details?.audio_s3_key as string | undefined) ?? null
      const fallback = browserText.current || live
      if (fallback) onTranscript(fallback, key, 'browser')
      else if (err.code === 'AUDIO_UNREADABLE') onError(err.message)
      else onError(`${err.message}${SpeechRecognitionCtor ? '' : ' You can type the entry instead.'}`)
    } finally {
      setState('idle')
    }
  }

  const recording = state === 'recording'
  const uploading = state === 'uploading'
  return (
    <div className="space-y-3">
      <button onClick={state === 'idle' ? start : recording ? stop : undefined} disabled={uploading}
        className={`group flex w-full flex-col items-center gap-3 rounded-xl border px-4 py-7 transition ${recording
          ? 'border-red-500/50 bg-red-500/10 text-white' : uploading ? 'border-line bg-panel text-white' : 'border-line bg-panel text-white hover:border-line-strong hover:bg-white/[0.03]'}`}>
        <span className={`grid h-20 w-20 place-items-center rounded-full transition ${recording ? 'bg-red-500 text-white' : uploading ? 'bg-white/10' : 'bg-[#ededed] text-black group-hover:scale-105 group-hover:bg-white'}`}>
          {uploading
            ? <span className="h-7 w-7 animate-spin rounded-full border-2 border-white border-t-transparent" />
            : recording
              ? <span className="h-6 w-6 rounded-[5px] bg-white" />
              : <svg viewBox="0 0 24 24" className="h-9 w-9" fill="currentColor"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2Z" /></svg>}
        </span>
        <span className="text-center">
          <span className="block text-lg font-semibold tracking-tight">
            {recording ? `Sun rahe hain… ${secs}s` : uploading ? 'Likh rahe hain…' : 'Tap karke bolein'}
          </span>
          <span className="block text-sm text-muted">
            {recording ? 'Tap again to stop' : uploading ? 'Turning your voice into text' : 'Tap to speak · Urdu or English'}
          </span>
        </span>
        {recording && (
          <span className="flex h-8 items-center gap-[3px]" aria-hidden>
            {levels.map((l, i) => (
              <span key={i} className="w-1 rounded-full bg-red-400" style={{ height: `${Math.round(l * 32)}px` }} />
            ))}
          </span>
        )}
      </button>
      {recording && live && (
        <p className="rounded-xl bg-white/5 px-4 py-2 text-sm text-white/80" dir="auto">{live}</p>
      )}
      {SpeechRecognitionCtor && state === 'idle' && (
        <div className="flex items-center justify-center gap-2 text-sm text-muted">
          Bolne ki zabaan:
          {(['ur-PK', 'en-IN'] as const).map((l) => (
            <button key={l} onClick={() => setLang(l)}
              className={`rounded-full px-3 py-1 font-semibold ${lang === l ? 'bg-white/10 text-white' : 'hover:text-white'}`}>
              {l === 'ur-PK' ? 'اردو' : 'English'}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
