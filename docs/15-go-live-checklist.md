# 15 · Go-live checklist: AWS, .env, tests, mic

Do this tonight on the **presenting laptop**. About 45 minutes. Each step says what "done" looks like.

Admin steps (A–C) run in **AWS CloudShell** (AWS console, top bar, the `>_` icon), signed in as an account admin. Nothing to install. Laptop steps (D–G) run in a terminal in the repo.

Model used below: **Claude Haiku 4.5** through the US inference profile `us.anthropic.claude-haiku-4-5-20251001-v1:0` in `us-east-1`. (Haiku 5.5 showed "not available for this account" on our AWS account, so we use 4.5.)

---

## A. Turn on Bedrock (CloudShell, 5 min)

Claude Haiku 4.5 needs Anthropic's **one-time use-case form** before the first call ([docs](https://docs.aws.amazon.com/bedrock/latest/userguide/model-access.html)):

1. Bedrock console (region **US East (N. Virginia)**) → **Model catalog** → search "Claude Haiku 4.5" → open it.
2. Fill the use-case form when it asks (company name: your team name; website: the GitHub repo; use case: "Student hackathon prototype: extracting credit ledger entries from shopkeeper voice notes, fictional data only"). Submit.
3. It can show as pending for a few minutes.

Then make the first call **as the admin**. That call also starts the AWS Marketplace subscription in the background:

```bash
export AWS_REGION=us-east-1 MODEL='us.anthropic.claude-haiku-4-5-20251001-v1:0'
aws bedrock-runtime converse --region $AWS_REGION --model-id "$MODEL" \
  --messages '[{"role":"user","content":[{"text":"Say salaam in one word"}]}]' \
  --query 'output.message.content[0].text'
```

Done when it prints something like `"Salaam"`.

If it fails:
- An error that mentions the **use case form** or model access: the form isn't submitted or approved yet. Do steps 1 to 3 above, wait a few minutes, run it again.
- `AccessDeniedException` right after the first try: the subscription takes up to 15 minutes. Wait and run it again.
- `ValidationException` about the model ID: list what your account has and pick a Haiku profile ID:
  ```bash
  aws bedrock list-inference-profiles --region $AWS_REGION --query "inferenceProfileSummaries[?contains(inferenceProfileId,'haiku')].inferenceProfileId"
  ```

Also set a budget alarm so nobody gets a surprise bill: Billing → Budgets → Create → "Zero spend" or a $10 monthly budget.

## B. Create the S3 bucket (CloudShell, 3 min)

Bucket names are global, so add something unique:

```bash
export AWS_REGION=us-east-1 BUCKET=udhaaros-demo-voice-$RANDOM
echo "BUCKET=$BUCKET"     # write this down, it goes in .env
aws s3api create-bucket --bucket $BUCKET --region $AWS_REGION
aws s3api put-public-access-block --bucket $BUCKET --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
cat > lifecycle.json <<'EOF'
{"Rules":[{"ID":"expire-voice-notes","Filter":{"Prefix":"voice/"},"Status":"Enabled","Expiration":{"Days":7}}]}
EOF
aws s3api put-bucket-lifecycle-configuration --bucket $BUCKET --lifecycle-configuration file://lifecycle.json
```

Done when `aws s3api get-bucket-lifecycle-configuration --bucket $BUCKET` shows the 7-day rule.

## C. Create the app's own IAM user (CloudShell, 3 min)

The app gets only Bedrock invoke and S3 read/write on `voice/`. Same `BUCKET` as step B:

```bash
cat > policy.json <<EOF
{"Version":"2012-10-17","Statement":[
 {"Effect":"Allow","Action":["bedrock:InvokeModel"],"Resource":"*"},
 {"Effect":"Allow","Action":["s3:PutObject","s3:GetObject"],"Resource":"arn:aws:s3:::$BUCKET/voice/*"}]}
EOF
aws iam create-user --user-name udhaar-app
aws iam put-user-policy --user-name udhaar-app --policy-name udhaar-app --policy-document file://policy.json
aws iam create-access-key --user-name udhaar-app
```

Copy `AccessKeyId` and `SecretAccessKey` from the last command. **Never paste them into the repo, the chat or a screenshot.** (The Converse API is authorised by `bedrock:InvokeModel`, so that one action is enough.)

## D. Laptop: AWS profile and .env (5 min)

Install AWS CLI v2 if it's missing, then:

```bash
aws configure --profile udhaar          # paste the key and secret, region us-east-1, output json
aws sts get-caller-identity --profile udhaar   # should show user/udhaar-app
```

In the repo root:

```bash
cp .env.example .env
```

Open `.env` and set these four lines (leave the rest as they are):

```
AWS_REGION=us-east-1
AWS_PROFILE=udhaar
BEDROCK_MODEL_ID=us.anthropic.claude-haiku-4-5-20251001-v1:0
S3_BUCKET=<the bucket name from step B>
```

Quick S3 check with the app's own permissions:

```bash
echo test > /tmp/t.txt
aws s3 cp /tmp/t.txt s3://<bucket>/voice/test.txt --profile udhaar
aws s3 cp s3://<bucket>/voice/test.txt - --profile udhaar      # prints "test"
```

(`aws s3 ls` will say AccessDenied for this user. That's expected: the policy doesn't allow listing.)

### D2. Groq fallback key (2 min)

In `backend/.env` the line must look exactly like this, with no quotes or spaces (the app now strips them anyway):

```
GROQ_API_KEY=gsk_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
GROQ_MODEL=openai/gpt-oss-120b
AI_PRIMARY=bedrock
```

Check it: `cd backend && python -m scripts.smoke_groq`. It prints `format OK`, a one-word reply, and an extraction with `provider: groq`. A 401 means the key is wrong, 404 means the model name is wrong, 429 means the free-tier rate limit. `GET /api/shop` also shows `groq_enabled` and `groq_key_format_ok`. Never commit `.env`.

## E. Database and tests (10 min)

```bash
docker run -d --name udhaar-db -p 5432:5432 -e POSTGRES_USER=udhaar -e POSTGRES_PASSWORD=udhaar -e POSTGRES_DB=udhaaros postgres:16
docker exec udhaar-db createdb -U udhaar udhaaros_test
cd backend && python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt
alembic upgrade head && python -m scripts.seed --reset
```

Then, from `backend/` with the venv active:

```bash
pytest -m "not bedrock"            # done when: 84 passed
python -m scripts.smoke_bedrock    # done when: a reply, an extraction with Ali Raza PAYMENT 500 and Ahmed CREDIT 1500, and token usage
pytest -m bedrock -v               # done when: the golden cases G1–G14 pass
```

If a golden case fails, copy the test name and the assertion line and send it to the build thread. Don't edit the tests to make them pass.

## F. Whisper and the mic (10 min, do it on good Wi-Fi)

1. Check ffmpeg: `ffmpeg -version` (install: `brew install ffmpeg`, `winget install ffmpeg`, or `sudo apt install ffmpeg`).
2. Download the Whisper weights now (about 460 MB for `small`) so the venue Wi-Fi doesn't matter:
   ```bash
   python -c "from faster_whisper import WhisperModel; WhisperModel('small', device='cpu', compute_type='int8'); print('ok')"
   ```
3. Start the app in two terminals:
   ```bash
   cd backend && uvicorn app.main:app --port 8000
   ```
   ```bash
   cd frontend && npm install && npm run dev
   ```
4. Open **http://localhost:5173** in Chrome (the mic only works on `localhost` or `https`). Go to the entry page, press the mic, allow microphone access, and say: *"Ali ne 500 diye aur Ahmed ne 1200 nahi 1500 ka saman udhaar liya"*.
5. Done when the transcript box says **"Transcript from your voice note (Whisper on the server)"**. If it says *browser speech recognition* instead, server speech-to-text failed: read the uvicorn terminal for the error (usually ffmpeg missing or the weights not downloaded).
6. Press **Samjho · Interpret** and check you get two cards (Ali ambiguous, Ahmed CREDIT 1500).
7. Check the voice note reached S3 (CloudShell, admin): `aws s3 ls s3://<bucket>/voice/ --recursive` shows a new file.
8. If transcription takes more than about 8 seconds, set `WHISPER_MODEL=base` in `.env`, restart uvicorn, and try again.

## G. Final run (before 8 AM)

- [ ] `python -m scripts.seed --reset`, then run the full demo from [13-demo-video-script.md](13-demo-video-script.md) once without stopping
- [ ] Record the video, upload unlisted, open the link in a private window
- [ ] Fill and submit the form using [12-submission.md](12-submission.md)
- [ ] Charge the laptop and a phone hotspot for the live pitch

After the hackathon, delete the access key: `aws iam delete-access-key --user-name udhaar-app --access-key-id <id>`.
