# 13 · Demo video script (2 min 45 s)

One take per scene is fine; cut them together. Record at 1920×1080, browser zoom 125%, after `python -m scripts.seed --reset`. Keep the `DEMO DATA` badge on screen. Speak slowly: judges may not know the app.

Tools: OBS or the Windows/macOS screen recorder, plus a phone for the WhatsApp shot (only if WhatsApp works; otherwise skip scene 3b).

| Time | Screen | Voiceover |
|---|---|---|
| **0:00–0:15** | A photo of a khata notebook (or a hand-written page), then the UdhaarOS logo | "Every kiryana shop in Pakistan runs on udhaar, and udhaar runs on this notebook. Entries get missed, and when a customer says *maine to 500 diye the*, there's no proof." |
| **0:15–0:30** | Dashboard: outstanding total, 14-day chart, top balances | "Khata apps exist, but they're forms. UdhaarOS removes the form. This is Rehman General Store, a fictional shop with fake data. The owner just speaks." |
| **0:30–0:55** | Entry page. Press the mic, waveform moves. Say: *"Ali ne 500 diye aur Ahmed ne 1200 nahi 1500 ka saman udhaar liya"*. Transcript appears. | "I record one sentence in Roman Urdu. The audio goes to Amazon S3, Whisper turns it into text, and I can fix the text if needed." |
| **0:55–1:25** | Press **Samjho · Interpret**. The AI pipeline tracker runs. Two approve cards appear. Zoom on the "1200 → 1500" note and the two-Alis picker. | "Amazon Bedrock turns that into two proposals. It caught my correction, 1200 to 1500. And this shop has two customers called Ali, so it refuses to guess. Our own code also checks that every amount was really in the sentence." |
| **1:25–1:45** | Pick Ali Raza · 0101. Approve all. Toast. Open Ahmed's ledger: new row, running balance. | "Nothing touched the ledger until I approved. The balance is plain SQL over the entries. The AI never does the maths." |
| **1:45–2:05** | Open Bilal → Remind. Roman Urdu draft with the exact balance. Press Open in WhatsApp, show the wa.me screen. | "Bilal hasn't paid in 35 days. Bedrock drafts a polite reminder with the exact balance, the backend checks the number, and the owner presses send. Nothing goes out automatically." |
| **2:05–2:20** | *(Optional, only if it works live)* Phone: send a WhatsApp voice note, approve card arrives, reply "1". | "It also works from WhatsApp: voice note in, approve card back, reply 1 to approve." |
| **2:05–2:20** *(if no WhatsApp)* | Type "Bilal ka kitna udhaar baqi hai?" in the entry box and press Samjho. The answer comes from the ledger. | "Questions about balances are answered straight from the ledger." |
| **2:20–2:35** | Audit log page, then the architecture diagram (`docs/architecture.png`) | "Every proposal, edit and approval is logged. Amazon Bedrock does the understanding, Amazon S3 stores the voice notes, and IAM keeps access to just those two." |
| **2:35–2:45** | Dashboard with updated numbers, tagline | "AI proposes, the shopkeeper approves, code calculates. UdhaarOS: udhaar ka hisaab, ek voice note mein." |

## Rules for the recording

- Everything shown must be real. Run Bedrock live; do not paste a stubbed response.
- Say "Amazon Bedrock" and "Amazon S3" out loud (AWS use is 10% of the score).
- If the mic misbehaves on camera, type the same sentence. Say "or type it" and keep going.
- Upload as YouTube **unlisted** (or Drive with "Anyone with the link"), then open the link in a private window.
- Keep a local copy of the video on the presenting laptop as a backup for the live pitch.

## Rehearse these first (from [09](09-demo-script-and-tests.md))

1. `Ali ne 500 diye aur Ahmed ne 1200 nahi 1500 ka saman udhaar liya` → two cards, Ali ambiguous, Ahmed CREDIT 1500
2. `Sana baji ne do hazaar diye` → Sana Tariq PAYMENT 2000
3. `Zubair ne 300 diye` → NOT_FOUND, "Create customer"
