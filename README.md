# Munim AI — Voice-Note Khata on WhatsApp

Monorepo for Munim AI. `server/` now holds the full Member 1 backend: owner authentication,
contacts, a paise-accurate ledger and a dashboard summary API. `client/` is the React dashboard
built in the previous milestone and is unchanged.

| Part   | Stack                                                                                          | Port |
| ------ | ---------------------------------------------------------------------------------------------- | ---- |
| client | React 19, Vite, Tailwind CSS v4, React Router, Axios, Lucide                                     | 5173 |
| server | Node.js, Express 5, MongoDB, Mongoose, JWT, bcrypt, Zod, helmet, cors — **CommonJS**           | 5000 |

## Repository layout

```text
munim-ai/
├── client/                        # React dashboard (owned by Member 4)
├── server/
│   ├── src/
│   │   ├── config/
│   │   │   ├── db.js              # Mongoose connection, status, transaction support
│   │   │   └── env.js             # dotenv + validation
│   │   ├── models/
│   │   │   ├── Owner.js
│   │   │   ├── Contact.js
│   │   │   ├── Entry.js           # transaction types + direction rules
│   │   │   └── index.js
│   │   ├── controllers/
│   │   │   ├── auth.controller.js
│   │   │   ├── contact.controller.js
│   │   │   ├── ledger.controller.js
│   │   │   └── health.controller.js
│   │   ├── routes/
│   │   │   ├── auth.routes.js
│   │   │   ├── contact.routes.js
│   │   │   ├── ledger.routes.js
│   │   │   ├── health.routes.js
│   │   │   └── index.js
│   │   ├── middleware/
│   │   │   ├── auth.middleware.js # JWT → req.owner
│   │   │   ├── validate.js        # Zod request validation
│   │   │   ├── errorHandler.js    # one JSON error envelope
│   │   │   └── notFound.js
│   │   ├── services/
│   │   │   ├── ledger.service.js  # ALL money logic lives here
│   │   │   └── health.service.js
│   │   ├── utils/                 # AppError, response envelopes
│   │   ├── bot/                   # placeholder for Member 3
│   │   ├── app.js
│   │   └── server.js
│   ├── .env                       # git-ignored
│   ├── .env.example
│   └── package.json
├── .gitignore
├── .env.example
├── README.md
└── SPEC.md
```

## Prerequisites

- Node.js **20.19+ or 22.12+**. Verified on v24.13.0.
- MongoDB running on `127.0.0.1:27017` (Windows service name `MongoDB`).

## Run the backend

```powershell
cd server
npm install
copy .env.example .env      # then set JWT_SECRET to a long random string
npm run dev                 # node --watch, restarts on save
```

Expected boot output:

```text
  Munim AI backend
  → API      http://localhost:5000/api/v1
  → Health   http://localhost:5000/api/v1/health
  → Database connected (munim)
  → Ledger   compensating writes (standalone mongod)
  → Mode     development
```

Scripts: `npm run dev` (watch mode) and `npm start` (plain node).

The frontend is unchanged — `cd client; npm install; npm run dev` if you need it on port 5173.

## Environment variables

`server/.env` (copy from `server/.env.example`):

| Variable       | Required | Default                             | Purpose                                  |
| -------------- | -------- | ----------------------------------- | ---------------------------------------- |
| `PORT`         | no       | `5000`                              | API port                                 |
| `MONGO_URI`    | **yes**  | `mongodb://127.0.0.1:27017/munim`    | MongoDB connection string                |
| `JWT_SECRET`   | **yes**  | —                                   | Signing secret; the placeholder is refused |
| `CLIENT_URL`   | no       | `http://localhost:5173`              | Allowed CORS origin                      |
| `OLLAMA_URL`   | no       | `http://localhost:11434`             | Reserved for Member 2                    |
| `OLLAMA_MODEL` | no       | `qwen2.5:3b`                         | Reserved for Member 2                    |
| `JWT_EXPIRES_IN` | no     | `7d`                                 | Optional token lifetime                  |

The server refuses to start if `MONGO_URI` is missing or `JWT_SECRET` is still the placeholder.
Never commit `.env`.

## API reference

Base path: **`/api/v1`**. Every authenticated request sends `Authorization: Bearer <token>`.

### Response envelopes

```json
{ "success": true, "data": {}, "message": "Success" }
```

```json
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "Invalid input" } }
```

Validation failures add `error.details: [{ path, message }]`.

### Authentication

| Method | Path        | Body                    | Notes                                   |
| ------ | ----------- | ----------------------- | --------------------------------------- |
| POST   | `/auth/signup` | `{ name, email, password }` | `201`, returns owner + JWT. `409 EMAIL_IN_USE` on duplicates |
| POST   | `/auth/login`  | `{ email, password }`       | `200`, returns owner + JWT. `401` on bad credentials |
| GET    | `/auth/me`     | —                           | Requires Bearer token                   |

`passwordHash` is never returned, and `email` is stored lower-cased.

### Contacts

All routes require a token and are scoped to `req.owner`.

| Method | Path                | Body / query                                        |
| ------ | ------------------- | --------------------------------------------------- |
| GET    | `/contacts`         | `?search=` `?includeInactive=true`                  |
| POST   | `/contacts`         | `{ name, phone?, aliases? }` → `201`                |
| GET    | `/contacts/:id`     | —                                                   |
| PUT    | `/contacts/:id`     | any of `{ name, phone, aliases }`                   |
| DELETE | `/contacts/:id`     | —                                                   |

- `balancePaise` cannot be written through the API; unknown body keys are rejected.
- `DELETE` **deactivates** the contact (`isActive: false`). Entries and balance are kept, and the
  contact drops out of the default list. Money still owed continues to count in dashboard totals.
- `GET /contacts` returns active contacts only unless `includeInactive=true`.

### Ledger

| Method | Path                          | Body / query |
| ------ | ----------------------------- | ------------ |
| GET    | `/contacts/:id/entries`       | `?limit=50` (max 200) |
| POST   | `/contacts/:id/entries`       | see below |
| POST   | `/entries/:id/undo`           | — |
| GET    | `/dashboard`                  | — |

Entry body:

```json
{
  "type": "ADD_CREDIT",
  "amountPaise": 10000,
  "note": "Goods on credit",
  "source": "DASHBOARD",
  "date": "2026-12-03T10:00:00.000Z",
  "by": "OWNER",
  "externalId": "wamid.HBgM..."
}
```

Only `type` and `amountPaise` are required. `externalId` makes a retried WhatsApp delivery
idempotent: the second call returns `200` with `duplicate: true` instead of posting again.

```json
{
  "success": true,
  "data": { "entry": { }, "balancePaise": 10000, "duplicate": false },
  "message": "Entry recorded"
}
```

**Transaction types and direction**

| Type               | Meaning                                  | Direction | Effect on balance |
| ------------------ | ---------------------------------------- | --------- | ----------------- |
| `ADD_CREDIT`       | Goods/money given on credit              | `+1`      | Customer owes more |
| `PAYMENT_RECEIVED` | Customer pays the shopkeeper             | `-1`      | Balance drops |
| `ADD_DEBIT`        | Shopkeeper owes the customer             | `-1`      | Balance goes negative |
| `PAYMENT_MADE`     | Shopkeeper pays the customer             | `+1`      | Amount owed drops |
| `REVERSAL`         | Created only by `/entries/:id/undo`      | opposite  | Undoes one entry |

**Undo** never edits or deletes the original entry. It posts a `REVERSAL` with the opposite
direction, linked through `reversesEntryId`. A second undo returns `409 ALREADY_REVERSED`; a
reversal cannot itself be reversed.

`amountPaise` must be a positive whole number. `balancePaise = SUM(amountPaise * direction)`.

### Dashboard

`GET /dashboard` →

```json
{
  "success": true,
  "data": {
    "totalLenaPaise": 10000,
    "totalDenaPaise": 1500,
    "totalContacts": 2,
    "recentTransactions": [
      { "id": "...", "contactName": "Ramesh", "type": "PAYMENT_MADE", "amountPaise": 1000,
        "direction": 1, "note": "", "source": "DASHBOARD", "date": "2026-12-03T10:00:00.000Z" }
    ],
    "pendingCount": 0
  },
  "message": "Success"
}
```

- `totalLenaPaise` = sum of positive contact balances (customers owe the shopkeeper).
- `totalDenaPaise` = absolute sum of negative balances (shopkeeper owes customers).
- `totalContacts` counts **active** contacts; money totals include deactivated ones, because the
  amount is still owed.
- `pendingCount` is `0` until the pending-actions module exists. It is not faked.
- Amounts are integers in paise. Divide by 100 for display.

### Health (kept from the previous milestone)

`GET /health` → `{ "success": true, "data": { "status": "running", "uptimeSeconds": 9 }, "message": "Munim AI backend is running" }`

`GET /health/database` → connection state plus which ledger write strategy is active
(`replica-set` or `compensating-writes`). Returns `503 DATABASE_UNAVAILABLE` when MongoDB is down.

### Error codes

`VALIDATION_ERROR` · `INVALID_ID` · `UNAUTHORIZED` · `FORBIDDEN` · `NOT_FOUND` ·
`CONTACT_NOT_FOUND` · `ENTRY_NOT_FOUND` · `EMAIL_IN_USE` · `ALREADY_REVERSED` ·
`CANNOT_UNDO_REVERSAL` · `DUPLICATE_ENTRY` · `DATABASE_UNAVAILABLE` · `INTERNAL_ERROR`

## Financial guarantees

1. **Integers only.** Every amount is stored as `amountPaise` (integer). No floats anywhere.
2. **Append-only.** Entries are never updated or deleted. Undo creates a reversal.
3. **One write path.** All posting goes through `ledger.service.applyTransaction()`.
4. **Consistency.** On a replica set the entry insert and the balance `$inc` run in one MongoDB
   transaction. On a standalone `mongod` (no transactions) the entry is written first and removed
   again if the balance update fails, so a reader never sees an entry that was not counted.
   `recalculateContactBalance()` rebuilds a balance from the entries if drift is ever suspected.
5. **Ownership.** Every query is filtered by `ownerId`; another owner's ids return `404`.
6. **Idempotency.** A supplied `externalId` is unique per owner, so webhook retries cannot double-post.

## Integration contract

**Member 2 (AI: Ollama, Hindi numbers, Whisper)** — do not write entries. After parsing a command,
call the ledger service and let it validate:

```js
const { applyTransaction } = require('../services/ledger.service');

await applyTransaction({
  ownerId,               // owner whose khata this is
  contactId,             // resolved contact
  type: 'ADD_CREDIT',    // one of the four types
  amountPaise: 10000,    // integer paise, never rupees
  note: 'do kilo chini',
  source: 'WHATSAPP',
  by: 'AI',
  externalId: wamid,     // makes retries safe
});
```

**Member 3 (WhatsApp bot)** — `server/src/bot/index.js` is an empty placeholder. Send each incoming
message through the same `applyTransaction()` call with `source: 'WHATSAPP'` and the WhatsApp
message id as `externalId`. Protected routes expect `Authorization: Bearer <token>`.

**Member 4 (React)** — consume the endpoints above. Convert `*Paise` values with
`value / 100` before formatting as ₹. `401` means the token is missing or expired; `404` means the
record is not yours.

## Manual test flow

```powershell
$base = 'http://localhost:5000/api/v1'

# signup
$signup = Invoke-RestMethod -Method Post -Uri "$base/auth/signup" -ContentType 'application/json' `
  -Body '{"name":"Naman Store","email":"naman@shop.test","password":"KhataPass123"}'
$token = $signup.data.token
$h = @{ Authorization = "Bearer $token" }

# contact
$contact = Invoke-RestMethod -Method Post -Uri "$base/contacts" -Headers $h -ContentType 'application/json' `
  -Body '{"name":"Naman"}'

# ₹100 credit, then ₹50 payment received
Invoke-RestMethod -Method Post -Uri "$base/contacts/$($contact.data.contact.id)/entries" -Headers $h `
  -ContentType 'application/json' -Body '{"type":"ADD_CREDIT","amountPaise":10000}'
$payment = Invoke-RestMethod -Method Post -Uri "$base/contacts/$($contact.data.contact.id)/entries" -Headers $h `
  -ContentType 'application/json' -Body '{"type":"PAYMENT_RECEIVED","amountPaise":5000}'

# balance is now 5000 paise (₹50)
Invoke-RestMethod -Uri "$base/contacts/$($contact.data.contact.id)" -Headers $h

# undo it → balance returns to 10000
Invoke-RestMethod -Method Post -Uri "$base/entries/$($payment.data.entry.id)/undo" -Headers $h

# summary
Invoke-RestMethod -Uri "$base/dashboard" -Headers $h
```

## Troubleshooting

**Server exits immediately** — `MONGO_URI` is missing or `JWT_SECRET` is still
`replace_with_secure_secret`. Fix `server/.env`.

**`MongoDB connection failed`** — start the database: `net start MongoDB`, or
`mongod --dbpath "C:\Program Files\MongoDB\Server\8.2\data"`.

**`EADDRINUSE` on 5000** — another process owns the port. Stop it or change `PORT` (and
`VITE_API_BASE_URL` in `client/.env`).

**`401 UNAUTHORIZED` on a protected route** — missing/expired token, or `JWT_SECRET` changed since
the token was issued.

**CORS error in the browser** — `CLIENT_URL` must match the frontend origin
(`http://localhost:5173` by default).
