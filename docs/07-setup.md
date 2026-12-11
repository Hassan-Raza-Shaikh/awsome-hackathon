# 07 · Setup and environment

## Prerequisites

| Tool | Version |
|---|---|
| Python | 3.11+ |
| Node.js | 20+ |
| Docker | any recent version (for Postgres) |
| ffmpeg | any (`brew install ffmpeg` / `apt install ffmpeg`), needed by Whisper |
| AWS CLI v2 | configured with a profile that can call Bedrock and S3 |
| ngrok | only for the WhatsApp stretch |

## 1. Clone and configure

```bash
git clone https://github.com/Hassan-Raza-Shaikh/awsome-hackathon.git
```

```bash
cd awsome-hackathon && cp .env.example .env
```

Fill `.env` (see the table below). **Never commit `.env`.**

## 2. Database

```bash
docker run -d --name udhaar-db -p 5432:5432 -e POSTGRES_USER=udhaar -e POSTGRES_PASSWORD=udhaar -e POSTGRES_DB=udhaaros postgres:16
```

## 3. Backend

```bash
cd backend && python -m venv .venv && source .venv/bin/activate
```

```bash
pip install -r requirements.txt
```

```bash
alembic upgrade head && python -m scripts.seed --reset
```

```bash
uvicorn app.main:app --reload --port 8000
```

API docs: http://localhost:8000/docs

Dependencies are pinned in `backend/requirements.txt`. The demo shop and owner use fixed IDs, so `.env.example` already has `DEMO_SHOP_ID` and `DEMO_OWNER_ID` filled in.

## 4. Frontend

```bash
cd frontend && npm create vite@latest . -- --template react-ts && npm i && npm i -D tailwindcss @tailwindcss/vite
```

```bash
npm run dev
```

Set `VITE_API_URL=http://localhost:8000/api` in `frontend/.env.local`.

## 5. AWS

Use one AWS account for the team. Create an IAM user or role for the app with **only** these permissions, and use a named profile (`AWS_PROFILE=udhaar`) rather than pasting keys into code.

If you sign in locally with `aws login` (the browser-based login profiles), boto3 needs the CRT extra: `pip install "botocore[crt]"` in the venv. EC2 instance roles and plain access-key profiles do not need it.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    { "Effect": "Allow", "Action": ["bedrock:InvokeModel"], "Resource": "*" },
    { "Effect": "Allow", "Action": ["s3:PutObject", "s3:GetObject"], "Resource": "arn:aws:s3:::YOUR-BUCKET/voice/*" }
  ]
}
```

### Bedrock

> We use Claude Haiku 4.5 (`us.anthropic.claude-haiku-4-5-20251001-v1:0`). It needs the one-time Anthropic use-case form, then an admin makes the first call. The exact, current commands are in [15-go-live-checklist.md](15-go-live-checklist.md).

1. Pick a region that has Claude models on Bedrock (for example `us-east-1` or `eu-central-1`; check the console for your account).
2. Bedrock console → Model access / Model catalog → make sure a Claude Haiku-class model is available to your account (some models need a one-time use-case form).
3. Copy the model ID or inference profile ID (for some newer models you must use the cross-region inference profile ID, such as one starting `us.` or `eu.`) into `BEDROCK_MODEL_ID`.
4. Smoke test:
   ```bash
   aws bedrock-runtime converse --region "$AWS_REGION" --model-id "$BEDROCK_MODEL_ID" --messages '[{"role":"user","content":[{"text":"Say salaam"}]}]'
   ```
5. Watch cost: set an AWS Budget alert at $10 on the account. Demo usage is cents.

### S3

```bash
aws s3 mb "s3://$S3_BUCKET" --region "$AWS_REGION"
```

Keep Block Public Access on. Add a lifecycle rule expiring `voice/` after 7 days.

## 6. Environment variables

| Variable | Example | Notes |
|---|---|---|
| `DATABASE_URL` | `postgresql+psycopg://udhaar:udhaar@localhost:5432/udhaaros` | |
| `DEMO_SHOP_ID` | uuid | printed by the seed script |
| `DEMO_OWNER_ID` | uuid | printed by the seed script |
| `APP_TIMEZONE` | `Asia/Karachi` | |
| `MAX_TXN_AMOUNT` | `500000` | per-entry cap |
| `AWS_REGION` | `us-east-1` | |
| `AWS_PROFILE` | `udhaar` | preferred over keys |
| `BEDROCK_MODEL_ID` | *(from console)* | |
| `S3_BUCKET` | `udhaaros-demo-voice-<team>` | globally unique |
| `WHISPER_MODEL` | `small` | `base` / `small` / `medium` |
| `PUBLIC_BASE_URL` | `https://xxxx.ngrok.app` | used in WhatsApp edit links |
| `TWILIO_ACCOUNT_SID` | | stretch |
| `TWILIO_AUTH_TOKEN` | | stretch, secret |
| `TWILIO_WHATSAPP_FROM` | `whatsapp:+14155238886` | the sandbox number shown in your console |
| `OWNER_WHATSAPP` | `whatsapp:+92…` | teammate's phone acting as the shop owner |
| `CORS_ORIGINS` | `http://localhost:5173` | |

## 7. Deploying for the demo

Pick the simplest option that works on the presentation laptop:

- **Option A (safest):** run everything on the presenting laptop and use ngrok for WhatsApp. No network surprises beyond ngrok.
- **Option B:** one EC2 `t3.small` (Ubuntu) with Docker Postgres, uvicorn behind Caddy (automatic HTTPS), the frontend built and served by FastAPI, and an instance role for Bedrock and S3, so no keys live on the box. This gives a public URL for judges, and EC2 counts as a third real AWS service.

Whichever you choose, run the full demo script on it at least twice before 8 AM Saturday.

## 8. Running tests

```bash
cd backend && pytest -m "not bedrock"
```

```bash
cd backend && pytest -m bedrock
```

The first command runs the fast tests without AWS. The second runs the golden extraction cases against the real model.
