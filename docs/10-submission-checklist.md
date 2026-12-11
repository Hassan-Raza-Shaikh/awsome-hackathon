# 10 · Submission checklist

**Deadline: Saturday 12 December 2026, 9:00 AM PKT, via the organisers' Google Form. Late submissions are not judged.** Aim to submit by 8:00 AM.

## Form contents

- [ ] Team name
- [ ] Member names (1–4 people, each on one team only)
- [ ] Tracks: **Orders & Operations** and **Customers**
- [ ] GitHub link: https://github.com/Hassan-Raza-Shaikh/awsome-hackathon (public, opens in a private browser window)
- [ ] Demo video link (YouTube unlisted or Google Drive set to "Anyone with the link"), tested in a private window
- [ ] Short description (draft below)

### Short description (draft, edit before submitting)

Final copy-paste version: [12-submission.md](12-submission.md). Setup commands: [15-go-live-checklist.md](15-go-live-checklist.md).

> **UdhaarOS** is a voice-first udhaar (credit) ledger for kiryana shops. Shopkeepers keep customer credit in notebooks because khata apps make them type into forms. With UdhaarOS the owner just sends a voice note in Urdu or Roman Urdu, like "Ali ne 500 diye aur Ahmed ne 1500 ka saman liya". Amazon Bedrock turns it into proposed entries, the owner approves them, and only then does the backend post them and calculate balances. It handles several entries in one sentence, self-corrections and customers with the same name, keeps a full audit trail, and drafts polite Roman Urdu payment reminders that the owner sends. All data is fictional and labelled.

## Hackathon rules

| Rule | How we meet it | Check |
|---|---|---|
| At least one AWS service used for a real purpose (10%) | **Amazon Bedrock** does all transaction extraction and reminder drafting. **Amazon S3** stores voice notes. (EC2 if deployed.) Shown live in the demo. | [ ] |
| Built during the hackathon | All commits are dated 11–12 Dec. If anyone reuses earlier code, list it here: _none_ | [ ] |
| A person checks before anything risky | No ledger write without owner approval; ambiguous items cannot be one-tap approved; reminders are drafts the owner sends; no auto-messages | [ ] |
| Made-up data, labelled | Seed in [demo-data.md](demo-data.md); `DEMO DATA` badge on every screen; reminders and statements end "(DEMO)"; fake `0300-0000xxx` numbers | [ ] |
| Team of 1–4 | | [ ] |
| One teammate present in person with a laptop | Name: ________ | [ ] |

## Repository readiness

- [ ] README explains the problem, the solution, how to run it, and the data disclaimer
- [ ] `.env.example` complete; no secrets in git history (`git log -p | grep -i -E "secret|token|AKIA"` returns nothing real)
- [ ] `seed --reset` works from a clean DB
- [ ] Tests pass: `pytest -m "not bedrock"`
- [ ] Screenshots or GIF in the README
- [ ] "What's real vs. what's next" section in the README (do not claim features that are not built)

## Demo video (2–3 minutes)

- [ ] Problem in one sentence with a notebook visual
- [ ] Voice note → proposals → approve → ledger update (real, not mocked)
- [ ] Hard cases: two Alis, "1200 nahi 1500"
- [ ] Reminder draft → owner sends
- [ ] Audit log
- [ ] Say on screen where AWS is used (Bedrock, S3)
- [ ] `DEMO DATA` visible
- [ ] Link tested logged out

## Judging criteria map

| Criterion | Weight | Our evidence |
|---|---|---|
| Problem and impact | 20% | Notebook khata pain; time per entry; disputes. Back it with real research: short interviews with 2–3 shopkeepers or a quick survey; cite sources in [11](11-pitch-and-qa.md) |
| Solution and innovation | 20% | Voice and WhatsApp-native, Roman Urdu, AI proposes and the person approves, near-zero cost |
| Working demo | 25% | Live hard inputs plus a judge's own sentence |
| Build quality and responsible design | 10% | Real DB, tests, audit trail, idempotency, human approval, fake labelled data |
| Presentation and Q&A | 15% | [11-pitch-and-qa.md](11-pitch-and-qa.md) |
| Use of AWS | 10% | Bedrock (core), S3 (voice notes) |
