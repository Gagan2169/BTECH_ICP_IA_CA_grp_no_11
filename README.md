# Munim AI — Voice-Note Khata on WhatsApp

Monorepo for Munim AI. `server/` holds owner authentication, contacts, the paise-accurate ledger,
the WhatsApp bot, and the local Hindi/Hinglish voice-processing pipeline. `client/` is the React
dashboard.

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
│   │   ├── bot/                   # WhatsApp integration (Member 3)
│   │   │   ├── wa.client.js       # one whatsapp-web.js client: QR, status, send, reconnect
│   │   │   ├── filters.js         # group / status / sender / duplicate rules
│   │   │   ├── replies.js         # every outgoing bot message
│   │   │   ├── messageHandler.js  # text or voice → processor → reply (no DB access)
│   │   │   └── whatsapp.routes.js # owner-only status / qr / logout routes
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

Scripts: `npm run dev` (watch mode), `npm start` (plain node), and `npm test` (server tests).

Run the frontend with `cd client; npm install; npm run dev` on port 5173.

### Local voice processing

The WhatsApp voice path uses FFmpeg, faster-whisper, and Ollama.

**FFmpeg ships with the app.** `npm install` in `server/` pulls `ffmpeg-static`, and
`src/pipeline/convert.js` uses that binary automatically (override with `FFMPEG_PATH`). Nothing has to
be installed system-wide, and each candidate is executed before it is trusted, so a broken binary is
reported instead of crashing a voice note.

Speech-to-text needs one Python interpreter that has faster-whisper. On Windows:

```powershell
cd server
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-stt.txt
```

The `.venv` is detected automatically (then `python`/`python3`); set `PYTHON_BIN` to pin a specific
interpreter. The Microsoft Store stub at `WindowsApps\python3.exe` is skipped on purpose — it opens
the Store instead of transcribing.

Set `OLLAMA_MODEL` to a model already pulled on the Ollama server; `qwen2.5:3b` is the configured
default. `GET /api/v1/health/ai` reports ffmpeg, the Ollama model and the STT environment, so the
Voice Logs page can name exactly what is missing.

The Ledger page also has a microphone recorder. It uploads the recording over the
authenticated `/api/v1/voice-input` endpoint and uses the same Whisper → Ollama → ledger pipeline.
The upload is retained in Voice Logs. Uncertain commands go to Pending Actions and do not change the
ledger until you confirm them. A clearly named, previously unknown customer may be created without
a phone number when transcription and AI agree on the amount with high confidence; that transaction
is then recorded and its new balance returned. Ambiguous names or amounts still require review.
You can add the phone number from that customer's page.
The Ledger chat accepts standalone Hindi/Hinglish text commands through the same parser and ledger
safeguards. It uses `/api/v1/chat-input`, records the request in Voice Logs, and requires confirmation
for ambiguous entries. Light/dark appearance is available from the navbar and is saved locally.

For Ollama in Docker, use the base URL reachable **from the Node server**. Since your Ollama
container publishes port `1120` on this computer, set `OLLAMA_URL=http://localhost:1120`:

- Node on the same host as a container publishing port 1120: `OLLAMA_URL=http://localhost:1120`
- Node on the same host as a container publishing port 11434: `OLLAMA_URL=http://localhost:11434`
- Node in the same Docker network: `OLLAMA_URL=http://ollama:11434`
- A trusted remote Docker endpoint: set its base URL and `OLLAMA_ALLOW_REMOTE=true`

Do not include `/api/chat` in `OLLAMA_URL`; the pipeline adds Ollama API paths. Only enable remote
access for an endpoint you trust, because command transcripts are sent to it.

## Environment variables

`server/.env` (copy from `server/.env.example`):

| Variable       | Required | Default                             | Purpose                                  |
| -------------- | -------- | ----------------------------------- | ---------------------------------------- |
| `PORT`         | no       | `5000`                              | API port                                 |
| `MONGO_URI`    | **yes**  | `mongodb://127.0.0.1:27017/munim`    | MongoDB connection string                |
| `JWT_SECRET`   | **yes**  | —                                   | Signing secret; the placeholder is refused |
| `CLIENT_URL`   | no       | `http://localhost:5173`              | Allowed CORS origin                      |
| `OLLAMA_URL`   | no       | `http://localhost:1120`             | Ollama base URL (the app appends `/api/...`) |
| `OLLAMA_MODEL` | no       | `qwen2.5:3b`                         | Local Ollama model for command extraction |
| `OLLAMA_ALLOW_REMOTE` | no | `false`                         | Set `true` only for a trusted remote Ollama endpoint |
| `FFMPEG_PATH`  | no       | *(bundled)*                           | Forces a specific FFmpeg binary instead of `ffmpeg-static` |
| `PYTHON_BIN`   | no       | *(auto-detected)*                     | Python executable with faster-whisper installed |
| `WHISPER_MODEL` | no      | `small`                               | Local speech-to-text model |
| `WHISPER_LANGUAGE` | no   | *(empty)*                             | Empty detects the language; `hi` forces Hindi |
| `WHATSAPP_OWNER_ID` | no  | *(empty)*                             | Owner account id; required if multiple owners exist |
| `JWT_EXPIRES_IN` | no     | `7d`                                 | Optional token lifetime                  |
| `WHATSAPP_OWNER_NUMBER` | no | *(empty)*                         | The only sender the bot answers. Digits + country code. Empty = every message ignored |
| `WHATSAPP_SESSION_PATH` | no | `.wwebjs_auth`                    | LocalAuth cookie store (git-ignored)      |
| `WHATSAPP_MEDIA_PATH`   | no | `.wwebjs_media`                   | Local folder for retained WhatsApp and dashboard recordings |
| `WHATSAPP_AUTO_START`   | no | `true`                            | `false` boots the API without launching Puppeteer |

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

### WhatsApp bot (owner only)

A QR code and the bot's session state are never public: all three routes require the Bearer token
and answer with `Cache-Control: no-store`.

| Method | Path | Notes |
| ------ | ---- | ----- |
| GET | `/whatsapp/status` | current status, whether connected, whether a QR is waiting, last error |
| GET | `/whatsapp/qr` | `data.qr` is a PNG data URL to scan. `404 WHATSAPP_QR_UNAVAILABLE` when nothing is pending |
| POST | `/whatsapp/connect` | starts the client if it is not running (idempotent) |
| POST | `/whatsapp/pair` | `{ phoneNumber }` → 8-character pairing code, for "Link with phone number" |
| POST | `/whatsapp/logout` | logs out, destroys the client and deletes the session directory |

Statuses: `not_initialized` · `initializing` · `qr_ready` · `authenticated` · `ready` ·
`disconnected` · `auth_failure` · `error` · `logged_out`.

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

**Member 3 (WhatsApp bot)** — implemented in `server/src/bot/`. It owns the WhatsApp client, filters
and replies, and deliberately does not touch the database. Every accepted message is handed to a
processor callback.

The server wires the WhatsApp processors at startup. A voice note is downloaded, converted by
FFmpeg to 16 kHz mono WAV, transcribed by faster-whisper, and interpreted by Ollama. The parsed
customer and amount are checked against the owner's contacts before the ledger service is called.
Clear transactions use the WhatsApp message id as an idempotency key and the reply includes the
updated customer balance. Uncertain transactions are not posted; they are saved as pending actions
for owner review.

**Member 4 (React)** — consume the endpoints above. Convert `*Paise` values with
`value / 100` before formatting as ₹. `401` means the token is missing or expired; `404` means the
record is not yours.

## WhatsApp bot

Runs inside the existing Express process — no second app, no second `app.listen()`. It only talks to
WhatsApp; it never reads MongoDB or posts entries.

### Start it

1. Set the owner number in `server/.env` (digits + country code, no `+` or spaces):
   `WHATSAPP_OWNER_NUMBER=919876543210`
2. `npm run dev`. The API starts first, then the bot boots Puppeteer in the background so the API is
   never blocked by WhatsApp.
3. Fetch the QR with a token and open the `data:` URL in a browser:

   ```powershell
   $token = (Invoke-RestMethod -Method Post -Uri http://localhost:5000/api/v1/auth/login `
     -ContentType 'application/json' -Body '{"email":"you@shop.test","password":"KhataPass123"}').data.token
   $qr = (Invoke-RestMethod http://localhost:5000/api/v1/whatsapp/qr -Headers @{Authorization="Bearer $token"}).data.qr
   $qr | Out-File qr.txt      # paste into a browser address bar
   ```

4. Scan with **WhatsApp → Linked devices**. The session is stored in `.wwebjs_auth/` and reused on
   the next start, so the QR only appears once.

Set `WHATSAPP_AUTO_START=false` to run the REST API without launching a browser at all.

### What it ignores

| Reason | Message |
| ------ | ------- |
| `GROUP_MESSAGE` | anything from `…@g.us` |
| `STATUS_BROADCAST` | `status@broadcast` |
| `FROM_SELF` | outgoing messages, except owner commands sent to the linked account's own chat |
| `OWNER_NOT_CONFIGURED` | everything, when `WHATSAPP_OWNER_NUMBER` is empty |
| `UNAUTHORIZED_SENDER` | any number that is not the owner |
| `UNSUPPORTED_TYPE` | images, stickers, documents, polls |
| `DUPLICATE` | the same message id again (10-minute window) |

Groups, broadcasts, strangers and duplicates are dropped before any download or processing happens.

### Text and voice notes

- **Text** → `{ text, source: 'WHATSAPP', waMessageId, from }` goes to the text processor.
- **Voice note** (`ptt`/`audio`) → media is downloaded to `.wwebjs_media/`, then
  `{ audioPath, mimetype, durationSeconds, source: 'WHATSAPP', waMessageId, from, receivedAt }`
  goes to the voice processor. Audio is retained for the authenticated Voice Logs audio endpoint;
  the folder is git-ignored.
- If the owner number and linked bot number are the same, send commands in that account's own chat.
  The bot ignores its own replies. The WhatsApp page shows whether self-chat commands are enabled
  and lists accepted WhatsApp text and voice messages from the authorized phone.
- To test, send a voice note from the configured owner phone to the linked bot number, for example
  “Ramesh ko sau rupaye udhaar diye”. Use an existing contact named Ramesh. When the command is clear,
  the bot records the transaction and replies with Ramesh's new balance; uncertain commands are not
  posted automatically.
- Whatever a processor returns in `reply` is sent back to the sender. If a processor throws, the
  sender gets an apology instead of silence.
- A clear, matched transaction is posted once and the reply includes the resulting balance.
  Uncertain transactions are saved for owner review and are not posted automatically.

> `whatsapp-web.js` drives WhatsApp Web, which is not an official API. Use a dedicated number and
> expect that WhatsApp may change or block it. Session cookies grant full access to that account —
> never commit `.wwebjs_auth/` (already git-ignored).

## Connecting WhatsApp from the app

Sign in, then open **Settings → WhatsApp**. The panel reads the live status of the bot and offers
both linking methods; it polls every four seconds, so it flips to "Connected" on its own once the
phone finishes linking.

| What you see | What it means | What to do |
| ------------ | ------------- | ---------- |
| **Not started** / **Not connected** | the bot process is not running | press **Connect WhatsApp** |
| **Waiting for scan** | WhatsApp is offering a QR | scan it, or switch to *Phone number* |
| **Signing in** | the phone accepted | wait a second |
| **Connected** | this server is linked | nothing; **Disconnect** unlinks and wipes the session |
| **Session rejected** | the saved session is invalid | **Reset session**, then connect again |

**Scan QR** — open WhatsApp on the phone that will act as the bot, go to *Linked devices → Link a
device*, and scan the code in the panel.

**Phone number** — enter the bot account's number with country code (for example `919876543210`)
and press *Get pairing code*. Type the eight-character code into WhatsApp under *Linked devices →
Link with phone number*. The code is owner-only and expires in a few minutes.

Use a different number for the bot if the owner will send commands from another phone. For a
single-number setup, set `WHATSAPP_OWNER_NUMBER` to the linked account's number and send commands
in its own chat. The bot resolves WhatsApp LID chat IDs to phone numbers before owner checks and
verifies self-chat using the linked chat identity. Its own replies are filtered to avoid processing
them again.

The same actions are available over HTTP if you prefer curl: `POST /whatsapp/connect`,
`POST /whatsapp/pair`, `GET /whatsapp/qr`, `POST /whatsapp/logout` — all with a bearer token.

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

**CORS error in the browser** — `CLIENT_URL` must match the frontend origin in production.
During local development, `localhost` and `127.0.0.1` on Vite ports 5173–5199 are allowed.

**WhatsApp QR never appears** — check the server log for `WhatsApp failed to start`; the reason is
also in `GET /whatsapp/status` as `lastError`. Puppeteer needs a working Chrome download from the
`npm install`. On a machine without a display, run with `WHATSAPP_AUTO_START=false` and start the bot
elsewhere.

**The bot ignores my messages** — `WHATSAPP_OWNER_NUMBER` must match the sending phone's digits
with country code, no `+`. For a separate mobile and bot number, configure the mobile sender, not
the linked bot number. On the WhatsApp page, check the inbound event count and latest skipped
reason; for self-chat, the owner number must also match the linked account.

**Status is `auth_failure`** — the saved session is invalid. `POST /whatsapp/logout`, restart, and
scan the fresh QR.

**`GET /whatsapp/qr` returns 404** — no QR is pending: either WhatsApp is already `ready`, or the
client is stopped/logged out. Press **Connect WhatsApp** in Settings instead of restarting.

**"Cannot reach http://localhost:5000/api/v1"** — the backend is not answering. Run exactly one
`npm run dev` in `server/`; a second one fails with `EADDRINUSE` and leaves the first to serve.
`npm run dev` now uses `node --watch-path=src`, so WhatsApp session writes no longer restart the
process mid-request.

**Atlas fails with `querySrv ECONNREFUSED`** — Node's resolver on this machine points at `127.0.0.1`
and refuses SRV queries, while Windows resolves them fine. Use the seed-list form of the same
connection string (see `server/.env`), keeping `authSource=admin` and `replicaSet=atlas-ffeeg2-shard-0`.

**An unhandled rejection from WhatsApp takes the API down** — guarded in `server.js`: the rejection is
logged and the REST API keeps serving. Check the log line `Unhandled promise rejection (API kept running)`.

---

## Dashboard modules

Every screen reads from MongoDB through the API; nothing is hard-coded in the client. Amounts travel as
integer paise and are formatted with Indian digit grouping only at the edge.

| Screen | Route | What it shows |
| ------ | ----- | ------------- |
| Intro page | `/` | What Munim AI does, a chat preview, and sign-in links |
| Ledger | `/dashboard` | Lena/Dena, active customers, transactions today, microphone recorder, today's breakdown, the pending queue, WhatsApp state, recent transactions |
| Contacts | `/contacts` | Every customer with balance direction, latest entry, search, balance filters, add/edit |
| Customer ledger | `/contacts/:id` | Balance plaque, four lifetime totals, history with reversal actions, manual transaction entry, archive |
| Transactions | `/ledger` | All transactions with customer/amount/type/date filters, sort and paging |
| Voice logs | `/voice-logs` | WhatsApp text and voice counts, message history, transcript, extraction, timings, errors and (when retained) secure audio |
| Pending actions | `/pending-actions` | Queue plus review workspace: source message, editable proposal, confirm/edit/reject |
| WhatsApp | `/whatsapp` | Connection state, linked number, accepted admin-phone text and voice history, QR/pairing, test message |
| Settings | `/settings` | Account, backend connection, integrations, diagnostics |

### Endpoints added for these screens

| Method | Path | Purpose |
| ------ | ---- | ------- |
| GET | `/api/v1/entries` | All-contact transaction search (customer, amount, type, date range, sort, paging) |
| GET | `/api/v1/contacts/:id/entries` | History plus lifetime totals and `reversedIds` |
| GET | `/api/v1/voice-logs` | Audit list with `counts` for the All/Successful/Failed/Pending filters |
| GET | `/api/v1/voice-logs/:id` | One log in full |
| GET | `/api/v1/voice-logs/:id/audio` | Streams the retained recording; bearer token required, no public path |
| POST | `/api/v1/voice-input` | Accepts authenticated raw audio (max 25 MB) and processes a dashboard recording idempotently |
| POST | `/api/v1/chat-input` | Processes an authenticated Hindi/Hinglish text command idempotently through the AI/ledger pipeline |
| POST | `/api/v1/voice-logs/:id/reprocess` | Runs retained audio through the pipeline again; ledger keeps the same `externalId` |
| GET | `/api/v1/pending-actions` | Queue with counts |
| PUT | `/api/v1/pending-actions/:id` | Saves an edit without posting |
| POST | `/api/v1/pending-actions/:id/confirm` | Posts through `ledger.service`, idempotent |
| POST | `/api/v1/pending-actions/:id/reject` | Closes the proposal without posting |
| GET | `/api/v1/whatsapp/activity` | Last message, last successful processing, pending count |
| POST | `/api/v1/whatsapp/test-message` | One message through the existing client |
| GET | `/api/v1/health/ai` | ffmpeg + Ollama readiness (public, like the other health routes) |

### AI integration

`server/src/services/whatsappProcessing.service.js` is registered once at boot with
`whatsapp.configureProcessors(...)`. It runs the existing pipeline:

```text
message → VoiceLog → ffmpeg → Whisper → Ollama/Qwen → decide()
        → AUTO_EXECUTE: ledger.service.applyTransaction()  (externalId = wa:<messageId>)
        → CONFIRM/CLARIFY: PendingAction (NEEDS_CONFIRMATION)
        → REJECT/failure: VoiceLog FAILED with the real error
```

`QUERY_BALANCE` and `LIST_DUES` are answered read-only. Contact-management, undo and reminder intents are
recorded as failed with `Intent … is not handled by this build`.

Requirements for the happy path: the bundled ffmpeg (automatic), `ollama serve` reachable with the
model from `OLLAMA_MODEL`, and faster-whisper installed in a Python the server can find. Without them
every message is still stored in Voice Logs with the real failure reason, and **no** ledger entry is
created.

When a note fails because a tool was missing, its audio is still on the server: open the log and press
**Process again** (`POST /voice-logs/:id/reprocess`) instead of re-sending it from WhatsApp. The
ledger call keeps the original `externalId`, so a retry can never post a second entry.

### Duplicate prevention and reversals

- A WhatsApp message id is the ledger `externalId`, so a redelivery cannot post twice.
- Confirming a proposal claims it with one atomic `PENDING → COMPLETED` update and posts with
  `externalId = pending:<id>`; a second click returns the existing entry (`duplicated: true`).
- An interrupted confirm (server restart between claim and write) is recoverable: `COMPLETED` without
  `resolution.entryId` is posted on the next confirm, and the UI offers **Finish posting**.
- Transactions are never deleted or edited. `POST /entries/:id/undo` writes a `REVERSAL`.

### Demo data for UI review

```powershell
cd server
node scripts/seed-demo.js you@example.com
```

Creates six customers, entries through `ledger.service`, four AI log rows and three proposals. The log and
proposal rows are marked fixtures — they were not produced by the pipeline. Re-running it skips anything
that already exists.

### `WHATSAPP_OWNER_ID`

Optional. The bot needs to know which owner account to write to. When unset it uses the oldest owner
account and logs a warning; with more than one account, set this to the owner's `_id`.
