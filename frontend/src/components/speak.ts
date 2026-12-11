/** Read results aloud so the owner does not need to read. Uses the phone's own voice (free, offline on most
 * phones). Roman-Urdu sentences sound most natural with an Indian/Pakistani English voice. */
const KEY = 'udhaar.speak'

export const speechOn = () => localStorage.getItem(KEY) !== 'off'
export const setSpeechOn = (on: boolean) => localStorage.setItem(KEY, on ? 'on' : 'off')

function voice(): SpeechSynthesisVoice | undefined {
  const vs = window.speechSynthesis?.getVoices() ?? []
  for (const pref of ['en-PK', 'en-IN', 'hi-IN', 'ur-PK', 'en-GB', 'en']) {
    const v = vs.find((x) => x.lang.replace('_', '-').startsWith(pref))
    if (v) return v
  }
  return vs[0]
}

export function speak(text: string) {
  if (!speechOn() || !('speechSynthesis' in window) || !text) return
  try {
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    const v = voice()
    if (v) { u.voice = v; u.lang = v.lang }
    u.rate = 0.95
    window.speechSynthesis.speak(u)
  } catch { /* speaking is a nice-to-have */ }
}

export const sayAmount = (n: number | null | undefined) => `${(n ?? 0).toLocaleString('en-US')} rupay`
