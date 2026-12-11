# 14 · Architecture diagram

![UdhaarOS architecture: owner web app and WhatsApp, FastAPI backend with Whisper, Bedrock extractor, deterministic checks, approvals and ledger on PostgreSQL, and AWS S3, Bedrock, IAM and optional EC2](architecture.png)

Source: [architecture.svg](architecture.svg) (edit the SVG, then re-export the PNG at 2x).

| AWS service | What it does in UdhaarOS | Where in the code |
|---|---|---|
| **Amazon Bedrock** (Claude Haiku 4.5, Converse API) | Turns a transcript into structured transaction proposals with forced tool use; drafts Roman Urdu payment reminders from backend-computed balances | `backend/app/services/bedrock.py`, `ai_extractor.py`, `reminders.py` |
| **Amazon S3** | Stores every web and WhatsApp voice note in a private bucket (`voice/` prefix, 7-day expiry); pre-signed URLs for playback | `backend/app/services/storage.py`, `deploy/s3-lifecycle.json` |
| **AWS IAM** | Least-privilege app identity: `bedrock:InvokeModel` plus S3 Put/Get on `voice/*` only | `deploy/iam-policy.json` |
| **Amazon EC2** (optional) | Hosts the single Docker image behind Caddy with an instance role, so no keys live on the box | `deploy/ec2-setup.sh`, `Dockerfile` |

Speech-to-text is Whisper on the server because Amazon Transcribe does not list Urdu (see [02-architecture.md](02-architecture.md)).
