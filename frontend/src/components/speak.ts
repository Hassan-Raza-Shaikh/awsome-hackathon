/** Read results aloud so the owner does not need to read. Uses the phone's own voice (free, offline on most
 * phones, no AWS cost). One voice is chosen once and kept, so the voice never changes between sentences. */
const KEY = 'udhaar.speak'
const VOICE_KEY = 'udhaar.voice'
const PREFS = ['ur-PK', 'ur', 'hi-IN', 'en-IN', 'en-PK', 'en-GB', 'en-US', 'en']
const FALLBACK_LANG = 'en-IN'

export const speechOn = () => localStorage.getItem(KEY) !== 'off'
export const setSpeechOn = (on: boolean) => localStorage.setItem(KEY, on ? 'on' : 'off')

let chosen: SpeechSynthesisVoice | null = null
let pending: string | null = null

const lang = (v: SpeechSynthesisVoice) => v.lang.replace('_', '-')

function pick(vs: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!vs.length) return null
  const saved = localStorage.getItem(VOICE_KEY)
  const keep = saved && vs.find((v) => v.voiceURI === saved)
  if (keep) return keep
  // Same order every time: language preference, then on-device voices, then name, so the pick is stable.
  const sorted = [...vs].sort((a, b) => Number(b.localService) - Number(a.localService) || a.name.localeCompare(b.name))
  for (const pref of PREFS) {
    const v = sorted.find((x) => lang(x).toLowerCase().startsWith(pref.toLowerCase()))
    if (v) return v
  }
  return sorted[0]
}

function voice(): SpeechSynthesisVoice | null {
  if (chosen) return chosen
  const v = pick(window.speechSynthesis?.getVoices() ?? [])
  if (v) {
    chosen = v
    localStorage.setItem(VOICE_KEY, v.voiceURI)
  }
  return chosen
}

function say(text: string, v: SpeechSynthesisVoice | null) {
  const u = new SpeechSynthesisUtterance(text)
  if (v) u.voice = v
  u.lang = v ? lang(v) : FALLBACK_LANG // never let the browser guess a voice from the text
  u.rate = 0.95
  u.pitch = 1
  window.speechSynthesis.speak(u)
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  // Voices load late on Chrome/Android: wait for them instead of speaking with a random default once.
  window.speechSynthesis.addEventListener?.('voiceschanged', () => {
    const v = voice()
    if (v && pending) {
      const t = pending
      pending = null
      try { window.speechSynthesis.cancel(); say(t, v) } catch { /* nice-to-have */ }
    }
  })
}

export function speak(text: string) {
  if (!speechOn() || !('speechSynthesis' in window) || !text) return
  try {
    window.speechSynthesis.cancel()
    const v = voice()
    if (!v && !window.speechSynthesis.getVoices().length) {
      // voices not loaded yet: speak as soon as they are (or after a short wait with the fixed language)
      pending = text
      setTimeout(() => { if (pending === text) { pending = null; say(text, voice()) } }, 600)
      return
    }
    say(text, v)
  } catch { /* speaking is a nice-to-have */ }
}

export const sayAmount = (n: number | null | undefined) => `${(n ?? 0).toLocaleString('en-US')} rupay`
