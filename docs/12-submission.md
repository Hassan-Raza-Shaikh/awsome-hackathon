# 12 · Submission text (copy into the Google Form)

Deadline: **Saturday 12 December 2026, 9:00 AM PKT**. Aim to submit by 8:00 AM. Fill the blanks marked `____` first.

| Field | Answer |
|---|---|
| Project name | UdhaarOS |
| Tagline | Udhaar ka hisaab, ek voice note mein. |
| Team name | ____ |
| Members | ____ (1 to 4 people) |
| Person presenting in the room | ____ |
| Tracks | Orders & Operations; Customers |
| GitHub | https://github.com/Hassan-Raza-Shaikh/awsome-hackathon |
| Demo video | ____ (YouTube unlisted or Drive "Anyone with the link"; open it in a private window before submitting) |
| AWS services | Amazon Bedrock (Claude Haiku 4.5 via the Converse API), Amazon S3, AWS IAM. Amazon EC2 only if you actually deployed there. |

## Short description (about 120 words)

> UdhaarOS is a voice-first udhaar (credit) ledger for kiryana shops. Most shops still keep customer credit in a notebook, because khata apps make the owner stop and fill a form for every entry. With UdhaarOS the owner just speaks in Urdu, Roman Urdu or English, for example "Ali ne 500 diye aur Ahmed ne 1200 nahi 1500 ka saman liya". Whisper turns the voice note into text, Amazon Bedrock turns the text into proposed entries, and the owner approves them with one tap. Only then does the backend post them and calculate balances. It handles several entries in one sentence, self-corrections and two customers with the same name, keeps a full audit trail, and drafts polite Roman Urdu payment reminders that the owner sends. All data is fictional.

## Long description (if the form has a longer field)

**Problem.** Udhaar keeps kiryana shops running, and it lives in a paper notebook. Entries are written in a hurry while serving customers, partial payments get missed, and when a customer says "maine to 500 diye the" there is no history to show. Khata apps exist, but every entry is a form: pick the customer, type the amount, choose credit or payment. During the evening rush, the notebook wins.

**Solution.** UdhaarOS removes the form. The owner speaks one sentence, the same way they already send WhatsApp voice notes. One sentence can hold several entries, a correction ("1200 nahi 1500") and a name shared by two customers, and it still becomes clean ledger entries after one approval.

**How it works.**
1. The owner records in the web app (or sends a WhatsApp voice note to the Twilio sandbox). The audio is stored in a private **Amazon S3** bucket and transcribed by Whisper, because Amazon Transcribe does not list Urdu.
2. **Amazon Bedrock** (Claude Haiku 4.5, Converse API with forced tool use) turns the transcript into structured proposals: customer, credit or payment, amount. Only customer names are sent to the model, never phone numbers.
3. Plain code checks every proposal: the amount must actually appear in the sentence (our own Urdu and Roman Urdu number parser), corrections are verified, and the customer matcher never guesses between two Alis.
4. The owner sees approve cards and fixes anything flagged. Approval is atomic and idempotent, so a double tap posts once.
5. The ledger is append-only, in whole rupees, and every balance is a SQL sum over approved entries. The AI never does arithmetic.
6. For overdue customers, Bedrock drafts a polite Roman Urdu reminder from the balance the backend gives it. The backend checks the amount in the draft, and the owner sends it from their own WhatsApp. Nothing is sent automatically.

**Responsible design.** AI proposes, a person approves, code calculates. Corrections are new entries with a reason, never edits. Every proposal, edit and approval is in the audit log. The shop keeps working with manual entry if Bedrock is down. The S3 bucket is private, voice notes expire after 7 days, and the IAM policy only allows Bedrock invoke and S3 read and write on `voice/`. All shops, customers and numbers are fake and labelled DEMO DATA.

**Build quality.** FastAPI, PostgreSQL, React. 84 automated tests run without AWS (ledger invariants, idempotency, matcher, number parser, proposal rules), plus 14 golden extraction cases that run against the real Bedrock model.

**What's next.** Statements over WhatsApp, a staff role with owner-only approval, importing an old notebook from a photo with verification, and supplier balances.

## Before you press Submit

- [ ] Repo is public and opens in a private window
- [ ] Video link opens in a private window, logged out
- [ ] `pytest -m bedrock` passed on the demo laptop (see [15-go-live-checklist.md](15-go-live-checklist.md))
- [ ] Only list EC2 if the app really ran there
- [ ] Team name, members and presenter filled in
