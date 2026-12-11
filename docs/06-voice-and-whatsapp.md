# 06 · Voice input and WhatsApp

Rule: **text entry must work first.** Voice and WhatsApp are extra ways in, and both feed the same `/interpret` code path.

## Speech-to-text

### Choice: Whisper (`faster-whisper`) on the backend

- Amazon Transcribe does **not** list Urdu in its supported languages (checked December 2026), so it is not an option for us.
- Whisper handles Urdu, English and code-mixed speech, and reads Ogg/Opus (WhatsApp), WebM (Chrome `MediaRecorder`) and M4A (Safari) through ffmpeg.
- Model size: start with `small` (works on a laptop CPU in a few seconds for a 10-second clip). Try `medium` if accuracy is poor and the machine can take it. Set it with `WHISPER_MODEL`.
- Call it with `language=None` (auto-detect) first. If the output comes back in Hindi (Devanagari script), retry with `language="ur"`. Our prompt accepts both Urdu script and Roman Urdu.
- Pass an `initial_prompt` with the customer names and words like "udhaar, jama, saman, hazaar, sau" to improve spelling.

`services/stt.py` exposes one function:

```python
def transcribe(audio_bytes: bytes, content_type: str) -> Transcript:  # text, language, duration_s
```

### Store audio in S3

Every voice note is uploaded to `s3://$S3_BUCKET/voice/YYYY/MM/DD/<uuid>.<ext>` before transcription. The key is stored on the proposal, so the owner (or a judge) can replay what was said next to what was recorded. Use a 7-day lifecycle rule on the `voice/` prefix. The bucket is private, and playback uses a pre-signed URL that is valid for 5 minutes.

### Web voice (P1)

- `Recorder` component uses `MediaRecorder`: hold-to-talk button, 60 s max, shows a timer.
- Upload to `POST /stt` → show the transcript in an **editable** textarea → the owner presses "Samjho" → `/interpret`.
- Optional quick path: the browser Web Speech API with `lang="ur-PK"` works in Chrome on some devices. If you add it, keep the Whisper path as the default and **test on the actual demo laptop and phone**.

## WhatsApp (stretch)

### Choice: Twilio WhatsApp Sandbox

It is free to try, needs no Meta business verification, delivers voice notes to a webhook as `MediaUrl0` with `MediaContentType0=audio/ogg`, and lets us reply by REST. Each demo phone joins the sandbox once by sending the join code. The Meta Cloud API is the production path later, but it is too slow to set up for a 24-hour build.

### Setup

1. Create a Twilio account, then go to Messaging → Try it out → Send a WhatsApp message. Note the sandbox number and join code.
2. From the owner's demo phone (a teammate's), send `join <code>` to the sandbox number.
3. Expose the backend: `ngrok http 8000` (or use the EC2 URL).
4. In the Sandbox settings, set "When a message comes in" to `https://<host>/api/webhooks/whatsapp` (POST).
5. Fill `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM`, `OWNER_WHATSAPP` in `.env`.

### Webhook behaviour

```
POST /api/webhooks/whatsapp
  ├─ validate X-Twilio-Signature (twilio.request_validator) → 403 if bad
  ├─ From != OWNER_WHATSAPP → 200, ignore
  ├─ NumMedia>0 and audio/* → ack 200 immediately (empty TwiML), then background task:
  │     download MediaUrl0 (HTTP basic auth with SID/token) → S3 → Whisper → interpret()
  │     → send approve card via Twilio REST
  ├─ Body == "1" → approve latest PENDING proposal from this owner (idempotency key = MessageSid)
  ├─ Body == "2" → reject latest PENDING proposal
  └─ other text → interpret() as text, send approve card
```

### Approve card format

WhatsApp interactive buttons need approved templates, so use plain text replies:

```
📒 UdhaarOS (DEMO DATA)
Aap ki voice note se 2 entries:

1) Ahmed Siddiqui — UDHAAR Rs 1,500  (1200 ➜ 1500 kiya)
2) Ali — JAMA Rs 500  ⚠️ do Ali hain: Ali Raza / Ali Khan

⚠️ Pehle customer chunein: https://<host>/p/8f3c…
```

When every item is approvable:

```
📒 UdhaarOS (DEMO DATA)
1) Bilal Hussain — JAMA Rs 1,000
Reply 1 = approve ✅   2 = reject ❌
Edit: https://<host>/p/8f3c…
```

After approval, reply with the new balances computed by the backend: `✅ Bilal Hussain ka naya balance: Rs 5,000`.

Rules:
- **Never offer "1" when any item has `can_approve=false`.** The link goes to the web review card for that proposal.
- Only the owner's number can approve.
- Approval via WhatsApp uses the same `approve()` service as the web, so idempotency and audit apply.

### Reminders through WhatsApp

- **P1 (default):** the owner opens a `wa.me` link from the reminder screen and sends it from their own WhatsApp. No integration is needed, and a person always presses send.
- **Stretch:** a "Send via UdhaarOS" button posts the approved text through Twilio to the customer's number. In the demo, the "customer" is a second teammate's phone that joined the sandbox. Logged as `REMINDER_SENT` with the owner as actor.

## Fallback ladder for demo day

1. WhatsApp voice note → approve card → "1" (best)
2. Web mic → transcript → approve
3. Typed Roman Urdu → approve
4. Manual entry form

Every step down must still be a working path. Decide which one you will lead with by **Saturday 2:00 AM**, and rehearse with it.


## Voice-first entry for owners who don't read (12 Dec)

- **One giant mic button.** Its colour and icon show the state, so no reading is needed:
  - white mic: ready
  - red with a stop square, a pulse and a level meter: listening
  - grey spinner: thinking
  - green tick: saved
  - amber "?": choose someone
  - red "!": say it again
- **No Check tap.** The transcript goes straight to interpretation. Confident entries save hands-free (`AUTO_POST`) and are read back in Roman Urdu through the phone's own speech synthesis, which is free and adds no AWS cost. Example: "Ahmed Siddiqui, 1,500 rupay udhaar likh diya". There is an Awaaz on/off toggle.
- **"Kaun sa Ali?"** is shown as big person buttons with initials, phone ending and balance, and the question is spoken. One tap saves the entry and the app remembers the choice. Every saved card has a big ↺ Undo.
- **Typing** is still available under "Type instead".

### Latency fixes
- Whisper loads when the server starts (`WHISPER_PRELOAD=true`), not on the first voice note.
- Transcription uses one greedy pass (`WHISPER_BEAM_SIZE=1`). The language is auto-detected by default (`WHISPER_LANGUAGE=""`), so Urdu, English and a mix of both all work. If the detector returns Hindi script, it re-runs once in Urdu. The Auto / اردو / English toggle can force one language for a voice note.
- The S3 upload and transcription run in parallel, off the event loop.
- `/stt` returns `server_ms` and logs it, so slow steps can be measured on the laptop.
