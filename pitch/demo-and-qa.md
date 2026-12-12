# UdhaarOS pitch: demo run-of-show and judge Q&A

Deck: https://claude.ai/artifact/PJnz5GrFFnzfDCeLb54C3m (speaker notes are on each slide, about 2:00 total)

| Slide | Time | Running total |
|---|---|---|
| Cover | 0:10 | 0:10 |
| Problem (with literacy stat) | 0:25 | 0:35 |
| Solution | 0:20 | 0:55 |
| How it works on AWS | 0:20 | 1:15 |
| Why it wins | 0:20 | 1:35 |
| Responsible by design | 0:15 | 1:50 |
| What's next | 0:05 | 1:55 |
| Demo hand-off | 0:05 | 2:00 |

Grading coverage (from docs/reference/AWSome_Theme.pdf): problem and impact (problem slide, literacy stat, time saved on why-it-wins), solution and innovation (solution and why-it-wins: Urdu, Roman Urdu, WhatsApp-style voice, low cost), working demo (live demo plus a judge's own sentence), build quality and responsible design (responsible-by-design slide), presentation and Q&A (this file), use of AWS (AWS slide: Bedrock, S3, EC2, IAM).

## Before you walk up (5 min)

- Open https://32-202-59-136.sslip.io in a second tab, on the voice (Bolo) page, mic permission already granted, zoom 125%.
- Run `seed --reset` beforehand so balances are clean and the two Alis exist.
- Say one test sentence in the hall to warm Whisper up, then press Undo.
- Backup: the recorded demo video on the laptop, and the "Type instead" box if the room is noisy.

## 1-minute live demo

| Time | Do | Say |
|---|---|---|
| 0:00-0:10 | Switch to the app tab on the voice page. | "This is the owner's screen. One big button, no reading needed." |
| 0:10-0:25 | Press the mic and say: **"Ali ne 500 diye aur Ahmed ne 1200 nahi 1500 ka saman liya."** | (Speak it clearly, then stop.) |
| 0:25-0:40 | Ahmed's entry saves as 1500. The app asks which Ali; tap Ali Raza. | "It caught my correction, 1200 to 1500. There are two Alis, so it asks instead of guessing, and next time it remembers." |
| 0:40-0:50 | Let the Urdu read-back play. Point at Undo. | "It reads the result back in Urdu, so an owner who can't read still knows what was saved. One tap to undo." |
| 0:50-1:00 | Hand the mic to a judge: "Say any customer and amount." Let it save, show the balance. | "That was your sentence, not a script. Amazon Bedrock understands, our code calculates. Thank you." |

If time is short, skip the judge sentence and offer it during Q&A instead: "Want to try it yourself?" This targets the 25% working-demo criterion (realistic inputs, not a scripted path).

If the mic fails: tap "Type instead", paste the same sentence, keep talking.
If Bedrock is slow: say "Bedrock is thinking, Groq is our backup only" and wait. Do not switch models live.

## Likely judge questions (4 min)

**Why not Amazon Transcribe?** Transcribe does not support Urdu, so we run Whisper on our server. Everything else, storage and understanding, is on AWS: S3 and Bedrock.

**Why Claude Haiku 4.5 on Bedrock?** It is fast and cheap enough for a per-entry call, handles Urdu, Roman Urdu and English mixed together, and supports forced tool use, so we get structured JSON instead of free text.

**What if the AI gets the amount wrong?** Our own number parser checks that every amount actually appears in the sentence, in digits or Urdu words. Anything unsure is not auto-saved; it waits for the owner. Every save can be undone, and corrections are new entries, never edits.

**Two customers with the same name?** The matcher never guesses. It asks once, and the owner's choice is remembered as a nickname for next time.

**How does an owner who can't read use it?** One giant mic button with clear states, the result spoken back in Urdu, and undo. No forms.

**Privacy and security?** Only customer names reach the model, never phone numbers. The S3 bucket is private with Block Public Access and voice notes expire. The IAM policy allows only Bedrock invoke and S3 on the voice/ folder. All demo data is fictional.

**What does it cost to run?** A few short Haiku calls per entry, a fraction of a cent each. S3 storage is tiny because audio expires. [Add your measured number if you have one.]

**What happens without internet or if Bedrock is down?** Manual and typed entry keep the ledger working. Groq is a configured fallback for interpretation.

**How is this different from existing khata apps?** They are forms that need reading and typing. We remove the form: one sentence, many entries, spoken read-back.

**Where is your research?** Pakistan Economic Survey 2025-26 puts literacy at 63%, so about 1 in 3 people aged 10+ cannot read; form-based khata apps exclude them. [Add any shopkeeper conversations your team had.]

**How much time does it save?** One 10-second voice note can hold several entries, where an app needs a separate form for each, and there is no writing at all.

**Is it tested?** Yes, about 84+ automated tests on the ledger, matcher, number parser and Urdu edge cases, plus golden extraction cases run against the real Bedrock model.

**Business model / next step?** Free for small shops, paid tier for statements and WhatsApp reminders; pilot with shops near campus. [Adjust to what your team wants to say.]
