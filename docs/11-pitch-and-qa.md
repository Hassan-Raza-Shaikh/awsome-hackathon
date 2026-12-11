# 11 · Pitch and judge Q&A

You get 3 minutes to present, then 3–4 minutes of Q&A. One teammate must be in the room with a laptop.

## 3-minute pitch outline

| Time | Beat |
|---|---|
| 0:00–0:25 | **Hook.** Hold up a khata notebook (or a photo of one). "Every kiryana shop in Pakistan runs on udhaar, and udhaar runs on this notebook. Entries get missed, and disputes have no proof." |
| 0:25–0:45 | **Why apps haven't fixed it.** "Khata apps exist, but they're forms. Pick a customer, type an amount, choose a type. At 7 PM with a queue at the counter, the notebook wins." |
| 0:45–2:20 | **Live demo** ([09](09-demo-script-and-tests.md) steps 1–7). |
| 2:20–2:45 | **Trust.** "The AI only proposes. A person approves. Code does the maths. Corrections never erase history. Reminders are drafts the owner sends." |
| 2:45–3:00 | **Close.** "Amazon Bedrock does the understanding and S3 holds the voice notes. It costs a few paisa per entry. UdhaarOS: udhaar ka hisaab, ek voice note mein." |

### Research to gather (do not invent numbers)

Before the pitch, collect a few **real** data points and add the sources here:

- [ ] Talk to 2–3 shopkeepers (campus shops count). How do they track udhaar? How many credit customers? How long does reconciling take? Do they use any app? Note what they said (anonymised).
- [ ] One or two published sources on Pakistani SMB / kiryana digitisation or the use of khata apps. Add links.
- [ ] Bedrock cost per interpretation from our own logs (tokens × price), to quote cost per 100 entries.

## Likely judge questions

**"How is this different from CreditBook, Easy Khata or Udhaar Book?"**
Those apps digitise the notebook but keep the form. You still pick a customer, type an amount and choose the type for every entry. We remove the form. One voice note on WhatsApp can hold several entries, self-corrections and duplicate names, and it becomes clean ledger entries after one approval. The input is where shopkeepers already are (WhatsApp, voice, Roman Urdu), not a new app habit.

**"What if the AI gets it wrong?"**
It can't change the ledger. It only produces a proposal. The owner sees each entry before approving. We block one-tap approval when the customer is ambiguous, the direction is unclear, or the amount isn't actually in the sentence (we check that with our own number parser). Balances are SQL over approved entries, so the AI never does the maths.

**"Two customers with the same name?"**
The matcher never picks. It shows both with the last four phone digits and their balances, and the owner chooses. We demoed exactly that.

**"Why not just use Amazon Transcribe?"**
Transcribe doesn't support Urdu today, so we use open-source Whisper for speech-to-text and keep Bedrock for the understanding step, which is the hard part (direction, corrections, multiple people). Swapping in Transcribe later is a one-file change.

**"What does it cost a shop?"**
Speech-to-text runs on our server. A Bedrock call for a short sentence on a small model costs a fraction of a rupee. Quote our measured number. WhatsApp business messaging has per-conversation pricing in production, which is why reminders default to the owner's own WhatsApp.

**"Is customer data safe?"**
Phone numbers never go to the model, only names. Every query is scoped to the shop. Voice notes sit in a private S3 bucket and expire after 7 days. All demo data is fake.

**"Can staff misuse it?"**
For the MVP there is one owner. The schema already records the actor on every event, and approval is the natural place to add roles next.

**"What happens offline, or if Bedrock is down?"**
Manual entry works without AI. Offline-first entry is on the roadmap.

**"What's next?"**
Customer statements over WhatsApp, a staff role with owner-only approval, notebook-photo import with verification, and supplier balances (the other side of the khata).

## Honesty rules for the pitch

- Only show features that work live. If WhatsApp is not reliable, demo web voice and call WhatsApp "in progress".
- Only claim the AWS services that are actually integrated.
- Present research as what we found, with sources, and keep it separate from our assumptions.
