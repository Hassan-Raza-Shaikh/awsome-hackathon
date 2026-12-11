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
export type Phase = 'thinking' | 'done' | 'needs' | 'error' | null

export function Recorder({ onTranscript, onError, onState, phase = null, onStart }: {
  onTranscript: (text: string, audioKey: string | null, source: TranscriptSource) => void
  onError: (msg: string) => void
  onState?: (s: 'idle' | 'recording' | 'uploading') => void
  /** What happened after the recording, shown on the same big button (colour + icon). */
  phase?: Phase
  onStart?: () => void
}) {
  const [state, setStateRaw] = useState<'idle' | 'recording' | 'uploading'>('idle')
  const [secs, setSecs] = useState(0)
  const [levels, setLevels] = useState<number[]>(() => Array(BARS).fill(0.08))
  const [live, setLive] = useState('')
  const [lang, setLang] = useState<'auto' | 'ur-PK' | 'en-IN'>('auto')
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
    navigator.vibrate?.(30)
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
          s.lang = lang === 'auto' ? 'en-IN' : lang  // en-IN captions handle Roman Urdu + English mix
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
      onStart?.()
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
    if (lang !== 'auto') fd.append('lang', lang)  // auto: the server detects Urdu / English / a mix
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
  const look = recording ? 'rec' : uploading || phase === 'thinking' ? 'busy' : phase ?? 'idle'
  const ring = {
    idle: 'bg-[#ededed] text-black hover:bg-white',
    rec: 'bg-red-500 text-white',
    busy: 'bg-zinc-800 text-white',
    done: 'bg-emerald-500 text-black hover:bg-emerald-400',
    needs: 'bg-amber-400 text-black hover:bg-amber-300',
    error: 'bg-red-500/80 text-white hover:bg-red-500',
  }[look]
  const MIC = <svg viewBox="0 0 24 24" className="h-16 w-16" fill="currentColor"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2Z" /></svg>
  const icon = {
    idle: MIC,
    rec: <span className="h-14 w-14 rounded-xl bg-white" />,
    busy: <span className="h-16 w-16 animate-spin rounded-full border-[5px] border-white/90 border-t-transparent" />,
    done: <svg viewBox="0 0 24 24" className="h-20 w-20" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>,
    needs: <span className="text-7xl font-bold leading-none">?</span>,
    error: <span className="text-7xl font-bold leading-none">!</span>,
  }[look]
  const label = {
    idle: 'Dabayein aur bolein', rec: `Sun rahe hain… ${secs}s`, busy: 'Samajh rahe hain…',
    done: 'Ho gaya · dobara bolein', needs: 'Neeche chunein', error: 'Dobara bolein',
  }[look]
  return (
    <div className="flex flex-col items-center gap-4">
      <button onClick={state === 'idle' ? start : recording ? stop : undefined} disabled={uploading}
        aria-label={recording ? 'Stop recording' : 'Start recording'}
        className={`relative grid place-items-center rounded-full shadow-2xl transition-all active:scale-95 ${phase && !recording ? 'h-36 w-36' : 'h-52 w-52'} ${ring}`}>
        {recording && <span className="absolute inset-0 animate-ping rounded-full bg-red-500/40" />}
        {recording && <span className="absolute -inset-3 rounded-full border-4 border-red-500/50" style={{ transform: `scale(${1 + (levels[levels.length - 1] ?? 0) * 0.25})` }} />}
        <span className="relative grid place-items-center">{icon}</span>
      </button>
      <div className="text-center">
        <div className="text-xl font-semibold">{label}</div>
        {look === 'idle' && <div className="mt-0.5 text-sm text-muted">Tap the mic and speak · tap again to stop</div>}
      </div>
      {recording && (
        <span className="flex h-8 items-center gap-[3px]" aria-hidden>
          {levels.map((l, i) => <span key={i} className="w-1 rounded-full bg-red-400" style={{ height: `${Math.round(l * 32)}px` }} />)}
        </span>
      )}
      {recording && live && <p className="max-w-md text-center text-lg text-white/90" dir="auto">{live}</p>}
      {state === 'idle' && (
        <div className="flex items-center gap-1 rounded-full border border-line p-1 text-sm">
          {(['auto', 'ur-PK', 'en-IN'] as const).map((l) => (
            <button key={l} onClick={() => setLang(l)}
              className={`rounded-full px-4 py-1.5 font-medium ${lang === l ? 'bg-white/10 text-white' : 'text-muted hover:text-white'}`}>
              {l === 'auto' ? 'Auto' : l === 'ur-PK' ? 'اردو' : 'English'}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
