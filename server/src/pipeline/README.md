# Munim AI — Local AI & Speech Pipeline

Voice note → khata action, fully offline. No cloud AI APIs.

```
WhatsApp audio ─▶ download.js ─▶ convert.js (FFmpeg → 16 kHz mono WAV)
               ─▶ stt.js (faster-whisper, persistent Python worker)
               ─▶ llm.js (Ollama /api/chat + JSON-schema `format`) ─▶ schema.js (Zod)
               ─▶ hindiNumbers.js (deterministic amount) + nameMatch.js (contact fuzzy match)
               ─▶ decide.js ─▶ result JSON to backend
```

| File | Purpose |
|---|---|
| `download.js` | Fetch audio: Meta Cloud API media id, URL (Twilio), or in-memory buffer (whatsapp-web.js / Baileys) |
| `convert.js` | FFmpeg → 16 kHz mono PCM WAV, high-pass + loudness normalisation, 300 s cap |
| `stt.js` + `whisper_worker.py` | faster-whisper worker (model loaded once) or whisper.cpp CLI; re-runs as Hindi when Whisper misdetects Urdu |
| `llm.js` | Local Ollama call, temperature 0, schema-constrained JSON, 1 retry, refuses non-local hosts |
| `schema.js` | Intents, Ollama JSON schema, Zod validation/cleanup, backend result schema |
| `hindiNumbers.js` | `sau`, `dedh sau`, `dhai hazaar`, `saade teen sau`, `2.5k`, `₹2,500`, Devanagari, English words |
| `nameMatch.js` | Devanagari→Latin, honorific stripping, phonetic key, Jaro-Winkler; flags ambiguous names |
| `decide.js` | Combines STT, LLM, amount agreement and name confidence → `AUTO_EXECUTE / CONFIRM / CLARIFY / REJECT` |
| `index.js` | `processVoiceNote()`, `processText()`, `healthCheck()`, `warmup()` |
| `../prompts/khata-system.md` | System prompt with intent definitions + few-shot examples |

## Setup

```bash
# 1. System tools
#    FFmpeg is bundled: `npm install` pulls ffmpeg-static and convert.js uses it.
#    Set FFMPEG_PATH only to force a system binary.
#    Install FFmpeg yourself if you prefer: apt install ffmpeg | brew install ffmpeg

# 2. Ollama (local LLM)
curl -fsSL https://ollama.com/install.sh | sh     # or the installer from ollama.com
ollama pull qwen2.5:7b-instruct    # good Hindi/Hinglish; low RAM: qwen2.5:3b-instruct
ollama serve                       # default port is 11434; Docker may publish another host port

# 3. faster-whisper (local STT)
cd server
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements-stt.txt
# stt.js finds server/.venv by itself; set PYTHON_BIN only to pin another
# interpreter. On Windows the Microsoft Store "python3" stub is skipped.

# 4. Node dependency
npm install zod
```

Node ≥ 18 (uses built-in `fetch`). Ollama ≥ 0.5 (structured outputs).

`WHISPER_DEVICE=auto` tries the GPU first; if the CUDA runtime is missing
(`cublas64_12.dll is not found`) the worker reloads on CPU/int8 and retries the
same note instead of failing it. Set `WHISPER_DEVICE=cpu` to skip the attempt.
For this project's Docker setup, set `OLLAMA_URL=http://localhost:1120` in `server/.env`.
The first STT call downloads the Whisper model (~500 MB for `small`).

**Model choice for Hindi:** `small` is fast on CPU but makes Hindi mistakes; `medium` (CPU, int8) or
`large-v3-turbo` (GPU, float16) is noticeably better. The decision layer catches many STT errors, but better
transcripts give more `AUTO_EXECUTE` results.

## Integration (backend team)

```js
// server/src/server.js — once at boot
const pipeline = require('./pipeline');
pipeline.warmup().then((s) => console.log('AI warmup', s));
process.on('SIGTERM', () => pipeline.shutdown());
```

```js
// server/src/controllers/voice.controller.js (or bot/ handler)
const pipeline = require('../pipeline');

async function handleVoiceNote({ owner, mediaId }) {
  // backend loads contacts; the pipeline never touches the DB
  const contacts = await Contact.find({ owner: owner._id }).lean();

  const result = await pipeline.processVoiceNote(
    { mediaId },                         // or { url, basicAuth }, { buffer, mimeType }, { filePath }
    { contacts: contacts.map((c) => ({ id: String(c._id), name: c.name, aliases: c.aliases, type: c.type })) },
  );

  await VoiceNote.create({ owner: owner._id, transcript: result.transcript.text, result });

  switch (result.decision.action) {
    case 'AUTO_EXECUTE': /* ledger.service: create Entry from result.intent + result.entities */ break;
    case 'CONFIRM':      /* save PendingAction(result), wait for "haan"/"nahi" */ break;
    case 'CLARIFY':
    case 'REJECT':       break;
  }
  return result.decision.replyText;      // Hinglish reply ready to send on WhatsApp
}
```

Typed WhatsApp messages can skip audio: `pipeline.processText("Ramesh ko 500 udhaar", { contacts })`.

Health route: `GET /health/ai` → `await pipeline.healthCheck({ includeStt: true })`.

## Result shape

```json
{
  "ok": true,
  "intent": "ADD_CREDIT",
  "decision": {
    "action": "AUTO_EXECUTE",
    "confidence": 0.902,
    "reasons": [],
    "missing": [],
    "requiresConfirmation": false,
    "replyText": "✅ Ramesh Kumar ke khate mein ₹150 udhaar"
  },
  "entities": {
    "name": "Ramesh", "contactId": "c1", "contactName": "Ramesh Kumar",
    "contactCandidates": [{ "id": "c1", "name": "Ramesh Kumar", "score": 0.94 }],
    "isNewContact": false,
    "amount": 150, "amountSource": "both", "amountOptions": [150],
    "note": null, "phone": null, "newName": null
  },
  "transcript": { "text": "Ramesh ko dedh sau rupaye udhaar diye", "language": "hi", "avgLogprob": -0.25,
                  "noSpeechProb": 0.01, "durationSec": 2.0, "segments": [], "engine": "faster-whisper" },
  "debug": { "llm": {}, "parser": {}, "nameMatch": {}, "timings": { "convert": 75, "stt": 1800, "llm": 900 } }
}
```

`schema.PipelineResultSchema` validates this shape. On failure, `ok: false`, `error` is set and `decision.action` is `REJECT`.

## Decision rules (decide.js)

| Situation | Action |
|---|---|
| Empty transcript, `noSpeechProb > 0.6`, audio < 0.6 s | `REJECT` |
| `UNKNOWN` intent, missing name/amount on money intents, two contacts match equally ("Mohan" → Mohan Lal / Mohan Sharma) | `CLARIFY` (with a question in `replyText`) |
| Parser ≠ LLM amount (parser value wins, both offered), amount only from LLM, new or weak-match contact, amount ≥ ₹50,000, supplier/customer direction mismatch | `CONFIRM` |
| `UNDO_LAST`, `UPDATE_CONTACT`, `SEND_REMINDER` | always `CONFIRM` |
| `QUERY_BALANCE`, `LIST_DUES` (read-only) | `AUTO_EXECUTE` if confidence ≥ 0.5 |
| Combined confidence ≥ 0.85 and no forced-confirm reasons | `AUTO_EXECUTE` |

Combined confidence = LLM confidence × STT quality (Whisper avg log-prob) × amount agreement × name match.
The thresholds can be changed with env vars or `processText(text, { decideOptions: {...} })`.

**Intent meaning (owner's view):** `ADD_CREDIT` = gave udhaar (they owe owner) · `PAYMENT_RECEIVED` = they paid owner ·
`ADD_DEBIT` = owner took credit (owner owes) · `PAYMENT_MADE` = owner paid them.

## Testing

```bash
node scripts/test-pipeline.js --numbers "saade teen sau"          # parser only
node scripts/test-pipeline.js "Suresh ne dhai hazaar jama kiye"    # needs Ollama
node scripts/test-pipeline.js ./sample.ogg                          # full pipeline
```
