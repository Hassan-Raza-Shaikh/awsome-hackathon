# 09 · Demo script and test cases

Judging gives **25% to a working demo that runs live, end to end, on realistic inputs rather than a scripted path**. So the demo deliberately includes hard inputs, and we invite a judge to say a sentence of their own.

## Before going on stage

- [ ] `seed --reset` run; balances table printed and on hand
- [ ] Backend, frontend and ngrok (if WhatsApp) running on the presenting laptop
- [ ] Phone that joined the Twilio sandbox, charged, volume up, Do Not Disturb on
- [ ] Bedrock smoke test passes from the venue Wi-Fi (have a phone hotspot as backup)
- [ ] Browser zoom at 125%, dashboard open, `DEMO DATA` badge visible
- [ ] Backup: the demo video downloaded locally in case the network dies

## Live demo (about 2 minutes inside the 3-minute pitch)

| Step | Do | Say (short) |
|---|---|---|
| 1 | Show the dashboard | "Rehman General Store, fake data. Rs 48k is out on udhaar." |
| 2 | **WhatsApp:** send a voice note: *"Ali ne 500 diye aur Ahmed ne 1200 nahi 1500 ka saman udhaar liya"* (fallback: web mic, then typed) | "The owner just speaks, the way they already do on WhatsApp." |
| 3 | Show the approve card on the phone and the same proposal in the web app | "Two entries from one sentence. It caught the correction, 1200 to 1500. And there are two Alis, so it **refuses to guess**." |
| 4 | Pick Ali Raza in the web card, approve both | "Nothing touched the ledger until now. The AI proposes, the shopkeeper decides." |
| 5 | Open Ahmed's ledger: new entry, running balance | "The balance is plain SQL over the entries, not the AI's opinion." |
| 6 | Open Bilal → Remind → show the Roman Urdu draft → Open in WhatsApp | "35 days with no payment. A polite draft with the exact balance, and the owner presses send. Nothing goes out automatically." |
| 7 | Show the audit log | "Every proposal, edit and approval: who and when." |
| 8 (if time) | Ask a judge to say a sentence | "Try it yourself." |

## Hard inputs to rehearse

All of these must behave as expected on the demo setup. Rehearse each one at least once by voice.

| Case | Input | Expected |
|---|---|---|
| Two in one | `Ali Raza ne 500 diye aur Ahmed ne 1200 ka saman liya` | 2 proposals, both approvable |
| Same name | `Ali ne 1000 jama karwaye` | AMBIGUOUS: picker shows Ali Raza ·0101 and Ali Khan ·0102 |
| Self-correction | `Bilal ne 1200 nahi 1500 ka saman liya` | CREDIT 1500, shows "1200 → 1500" |
| Messy correction | `Imran ne baara sau... nahi nahi pandrah sau diye` | PAYMENT 1500 |
| Direction unclear | `Ali Khan ko 500 diye` | Not approvable; asks credit or payment |
| Balance statement | `Ahmed ka 1200 udhaar baqi hai` | No transaction proposed; explains why |
| Unknown customer | `Zubair ne 300 diye` | NOT_FOUND → "Create customer" |
| Honorific | `Sana baji ne do hazaar diye` | Sana Tariq, PAYMENT 2000 |
| Urdu script | `علی رضا نے پانچ سو روپے دیے` | Ali Raza PAYMENT 500 |
| Past correction | `Kashif ki pichli 5000 wali entry 500 thi` | Not one-tap; routes to Adjust with reason |
| Double tap | Press approve twice quickly / reply "1" twice | Posted once |
| AI down | Set a bad `BEDROCK_MODEL_ID` | Error banner, manual entry still works |

## Acceptance tests (automated, `backend/tests`)

| Test | Condition | Expected |
|---|---|---|
| Basic credit | Approve CREDIT 1200 for Ahmed | balance +1200 |
| Basic payment | Approve PAYMENT 500 for Ali Raza | balance −500 |
| Multiple transactions | G3 | two items |
| Unknown customer | G8 | NOT_FOUND, nothing posted |
| Duplicate name | "Ali" | AMBIGUOUS, `can_approve=false` |
| Ambiguous direction | G6 | `can_approve=false` |
| Correction | adjust a 5000 payment to 500 | ADJUSTMENT INCREASE 4500 with reason; original unchanged; balance correct |
| Duplicate submit | approve twice with the same key | one set of transactions |
| Rejected proposal | reject | no balance change |
| Bad amount | model returns 0, −5, 1.5, 9,999,999 | rejected by validation |
| Amount not in text | model says 1500, text says 500 | `AMOUNT_NOT_IN_TEXT`, not approvable |
| Cross-shop | customer ID from another shop | 404 |
| Statement | range statement vs ledger | totals equal |
| Reminder | draft text | contains the exact backend balance string |

## Definition of done

A judge watches the owner send one natural-language voice note, sees reviewable proposals, sees them approved, and checks that the right ledgers and the dashboard update. The same result reproduces from `seed --reset`.
