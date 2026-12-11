# Demo data (all fictional)

> **DEMO DATA.** Every name, phone number and amount below is invented. The phone numbers use the `0000` block on purpose so they cannot belong to a real person. The UI must show a `DEMO DATA` badge on every screen, and generated reminders and statements end with "(DEMO)".

`backend/scripts/seed.py --reset` creates exactly this data.

## Shop

| Field | Value |
|---|---|
| Name | Rehman General Store (DEMO) |
| City (display only) | Topi, Swabi (fictional shop) |
| Timezone | Asia/Karachi |
| Owner user | "Rehman (owner)" |
| Owner WhatsApp | set from `.env` `OWNER_WHATSAPP` (a teammate's phone, sandbox only) |

## Customers

The deliberate traps are **two Alis** (duplicate first name), **Ahmed with an alias**, and **Sana baji** (honorific).

| Name | Phone (fake) | Aliases | Opening balance |
|---|---|---|---|
| Ali Raza | 0300-0000101 | ali bhai | 1,500 |
| Ali Khan | 0300-0000102 | | 0 |
| Ahmed Siddiqui | 0300-0000103 | ahmed | 1,500 |
| Bilal Hussain | 0300-0000104 | bilal | 6,000 |
| Sana Tariq | 0300-0000105 | sana, sana baji | 0 |
| Imran Shah | 0300-0000106 | imran | 2,200 |
| Muhammad Usman | 0300-0000107 | usman | 0 |
| Fatima Noor | 0300-0000108 | fatima | 750 |
| Kashif Mehmood | 0300-0000109 | kashif | 3,400 |
| Nadia Akram | 0300-0000110 | nadia | 0 |
| Hamza Iqbal | 0300-0000111 | hamza | 1,100 |
| Rubina Bibi | 0300-0000112 | rubina | 450 |

## History (so the ledger looks lived-in)

Generate about **60 approved transactions over the last 30 days**, with these rules so the numbers stay explainable:

- Use a fixed random seed (`random.seed(42)`) so every reset gives the same figures.
- CREDIT amounts are drawn from a kiryana basket: 150, 230, 380, 450, 600, 850, 1200, 1750, 2400.
- PAYMENT amounts: 200, 500, 1000, 1500, 2000, or the full balance.
- Never let a balance go below 0.
- Include at least one existing ADJUSTMENT (Kashif: DECREASE 500, reason "double entry, DEMO").
- Leave **Bilal** with no payment for 35+ days (for the overdue and reminder demo).
- Leave **Ali Khan** with a small balance (around 800) so the two Alis look different in the picker.
- `source` mix: mostly `TEXT` (manual), a few `WEB_VOICE`.

After seeding, print a table of each customer's balance. The demo presenter should keep it open and check it against the dashboard before going on stage.
