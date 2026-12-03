# Munim AI — Specification

## 1. Product

Munim AI turns a shopkeeper's WhatsApp voice notes into a khata (ledger). A voice note is
transcribed, parsed into a ledger entry, and posted once it is unambiguous. Anything uncertain waits
in Pending Actions.

## 2. Ownership map

| Member | Scope                                             | Status |
| ------ | ------------------------------------------------- | ------ |
| 1      | Backend architecture, auth, contacts, ledger, dashboard | Implemented |
| 2      | Ollama, Hindi number parsing, Whisper/STT         | Implemented; requires local services/configuration |
| 3      | WhatsApp bot integration and AI/ledger bridge      | Implemented; requires linking a WhatsApp account |
| 4      | React frontend and dashboard                      | In progress |

## 3. Layering

```text
routes/      HTTP contract, Zod schemas, auth guard
controllers/ request → service call → response envelope
services/    business rules; ledger.service owns ALL money logic
models/      Mongoose schemas, indexes, enums
middleware/  auth, validation, error handling
```

Rules:

- Controllers never touch money arithmetic. They call `ledger.service`.
- Models are the only place that describe fields and indexes.
- `config/env.js` is the only reader of `process.env`.
- Every response uses `sendSuccess` / `sendError` from `utils/apiResponse.js`.

## 4. Data model

### Owner
| Field | Type | Notes |
| ----- | ---- | ----- |
| `name` | String | |
| `email` | String | unique, lower-cased |
| `passwordHash` | String | bcrypt, `select: false` |
| `createdAt` | Date | via timestamps |

### Contact
| Field | Type | Notes |
| ----- | ---- | ----- |
| `ownerId` | ObjectId → Owner | indexed |
| `name` | String | |
| `aliases` | [String] | spellings the AI parser may return |
| `phone` | String \| null | indexed with `ownerId` for bot lookup |
| `balancePaise` | Int | cached running balance |
| `isActive` | Boolean | deactivated instead of deleted |
| `createdAt` / `updatedAt` | Date | via timestamps |

### Entry
| Field | Type | Notes |
| ----- | ---- | ----- |
| `ownerId` | ObjectId → Owner | |
| `contactId` | ObjectId → Contact | |
| `type` | Enum | `ADD_CREDIT`, `PAYMENT_RECEIVED`, `ADD_DEBIT`, `PAYMENT_MADE`, `REVERSAL` |
| `amountPaise` | Int ≥ 1 | positive; direction carries the sign |
| `direction` | `1` \| `-1` | derived from `type` |
| `note` | String | |
| `source` | Enum | `DASHBOARD`, `WHATSAPP`, `SYSTEM` |
| `date` | Date | business date |
| `by` | String | `OWNER`, `AI`, or a member label |
| `reversesEntryId` | ObjectId \| null | set on reversals only |
| `externalId` | String \| null | unique per owner, idempotency key |
| `createdAt` | Date | |

Indexes: unique partial on `reversesEntryId` (one reversal per entry) and on
`(ownerId, externalId)` (one post per WhatsApp message).

## 5. Money rules

1. Store integer paise. Never floats, never rupees.
2. `balancePaise = SUM(amountPaise * direction)` — computed from entries, cached on the contact.
3. Direction by type: `ADD_CREDIT +1`, `PAYMENT_RECEIVED -1`, `ADD_DEBIT -1`, `PAYMENT_MADE +1`.
4. Entries are append-only. Undo writes a `REVERSAL` with the opposite direction.
5. A reversal cannot be reversed; an entry can be reversed once.
6. Cached balances are updated inside a transaction on a replica set. On a standalone `mongod` the
   entry is compensated away if the balance update fails.
7. `recalculateContactBalance()` recomputes from entries and repairs drift.

## 6. API surface

| Method | Path | Auth |
| ------ | ---- | ---- |
| POST | `/api/v1/auth/signup` | public |
| POST | `/api/v1/auth/login` | public |
| GET | `/api/v1/auth/me` | bearer |
| GET / POST | `/api/v1/contacts` | bearer |
| GET / PUT / DELETE | `/api/v1/contacts/:id` | bearer |
| GET / POST | `/api/v1/contacts/:id/entries` | bearer |
| POST | `/api/v1/entries/:id/undo` | bearer |
| GET | `/api/v1/dashboard` | bearer |
| GET | `/api/v1/whatsapp/status` | bearer |
| GET | `/api/v1/whatsapp/qr` | bearer |
| POST | `/api/v1/whatsapp/logout` | bearer |
| GET | `/api/v1/health` | public |
| GET | `/api/v1/health/database` | public |

Envelopes: `{ success, data, message }` and `{ success, error: { code, message, details? } }`.

Health endpoints are retained (outside Member 1's list) because the dashboard reads them; `/health`
keeps `message: "Munim AI backend is running"` for that contract.

## 7. Compatibility

- Member 2 and Member 3 call `ledger.service.applyTransaction()` — never `Entry.create()`.
- Supplying `externalId` makes retries idempotent; the service returns the original entry with
  `duplicate: true`.
- Member 4 receives paise integers and formats ₹ on the client.
- No AI parsing, transcription or ledger changes live in the bot layer.

## 8. WhatsApp bot contract

| File | Responsibility |
| ---- | -------------- |
| `bot/wa.client.js` | the single `whatsapp-web.js` client: QR, status, send, logout, reconnect |
| `bot/filters.js` | group / broadcast / self / sender / duplicate / type rules (pure, testable) |
| `bot/replies.js` | all outgoing wording |
| `bot/messageHandler.js` | text or voice → processor → reply; never touches MongoDB |
| `bot/whatsapp.routes.js` | `/whatsapp/status`, `/whatsapp/qr`, `/whatsapp/logout`, all bearer-only |

Processor payloads:

```text
text  → { text, source: 'WHATSAPP', waMessageId, from }
voice → { audioPath, mimetype, durationSeconds, source: 'WHATSAPP', waMessageId, from, receivedAt }
```

A processor resolves to `{ handled?, reply?, ... }`; `reply` is sent to the sender. Register them
with `configureProcessors({ processTextCommand, processVoiceNote })`. Duplicate suppression happens
before the processor is called, so `waMessageId` can be reused as the ledger `externalId`.

Session (`WHATSAPP_SESSION_PATH`) and downloaded audio (`WHATSAPP_MEDIA_PATH`) are git-ignored and
never served by the API.
