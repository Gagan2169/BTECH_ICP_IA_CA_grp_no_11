#!/usr/bin/env python3
"""
Persistent faster-whisper worker for Munim AI (spawned by stt.js).

Loads the model ONCE, then reads JSON lines on stdin and writes JSON lines on stdout:

  in : {"id": "abc", "path": "/tmp/x.wav", "language": null}
  out: {"id": "abc", "ok": true, "text": "...", "language": "hi", "language_probability": 0.97,
        "avg_logprob": -0.31, "no_speech_prob": 0.02, "duration": 3.4, "segments": [...]}

stdout carries ONLY protocol JSON; logs go to stderr.

Env: WHISPER_MODEL (small|medium|large-v3|large-v3-turbo), WHISPER_DEVICE (auto|cpu|cuda),
     WHISPER_COMPUTE_TYPE (int8|int8_float16|float16), WHISPER_BEAM_SIZE, WHISPER_INITIAL_PROMPT,
     WHISPER_ALLOWED_LANGS (comma list, default "hi,en"), WHISPER_CPU_THREADS
"""
import json
import os
import sys
import time

def log(*a):
    print("[whisper_worker]", *a, file=sys.stderr, flush=True)

def emit(obj):
    sys.stdout.write(json.dumps(obj, ensure_ascii=False) + "\n")
    sys.stdout.flush()

try:
    from faster_whisper import WhisperModel
except ImportError:
    emit({"ready": False, "error": "faster-whisper not installed. Run: pip install faster-whisper"})
    sys.exit(1)

MODEL = os.environ.get("WHISPER_MODEL", "small")
DEVICE = os.environ.get("WHISPER_DEVICE", "auto")
COMPUTE = os.environ.get("WHISPER_COMPUTE_TYPE", "int8")
BEAM = int(os.environ.get("WHISPER_BEAM_SIZE", "5"))
THREADS = int(os.environ.get("WHISPER_CPU_THREADS", "0"))
ALLOWED = [l.strip() for l in os.environ.get("WHISPER_ALLOWED_LANGS", "hi,en").split(",") if l.strip()]
# Biases vocabulary/spelling toward khata speech and digits for amounts.
INITIAL_PROMPT = os.environ.get(
    "WHISPER_INITIAL_PROMPT",
    "Khata entry. Ramesh ko 500 rupaye udhaar diye. Suresh ne 1500 jama kiye. "
    "Dedh sau, dhai hazaar, saade teen sau. रमेश को 500 रुपये उधार दिए।",
)

def cuda_problem(message):
    """True when the error means the GPU runtime is missing or unusable."""
    text = str(message).lower()
    return any(
        marker in text
        for marker in ("cublas", "cudnn", "cuda", "cannot be loaded", "nvidia")
    )


model = None


def build(device, compute):
    return WhisperModel(MODEL, device=device, compute_type=compute, cpu_threads=THREADS)


def load_model():
    """Load the model, falling back to CPU when device=auto/cuda is unusable.

    Machines without the CUDA runtime (or with a partial toolkit) otherwise fail
    with "cublas64_12.dll is not found" on every single voice note.
    """
    global model, DEVICE, COMPUTE
    try:
        model = build(DEVICE, COMPUTE)
    except Exception as e:  # noqa: BLE001
        if DEVICE in ("auto", "cuda") and cuda_problem(e):
            log(f"device={DEVICE} unusable ({e}); retrying on cpu/int8")
            DEVICE, COMPUTE = "cpu", "int8"
            model = build(DEVICE, COMPUTE)
        else:
            raise


t0 = time.time()
try:
    load_model()
except Exception as e:  # noqa: BLE001
    emit({"ready": False, "error": f"Failed to load model {MODEL}: {e}"})
    sys.exit(1)
log(f"model={MODEL} device={DEVICE} compute={COMPUTE} loaded in {time.time() - t0:.1f}s")


def run(path, language):
    global DEVICE, COMPUTE
    params = dict(
        language=language,
        task="transcribe",
        beam_size=BEAM,
        vad_filter=True,
        vad_parameters={"min_silence_duration_ms": 500},
        initial_prompt=INITIAL_PROMPT or None,
        condition_on_previous_text=False,
        temperature=[0.0, 0.2, 0.4],
    )

    try:
        segments, info = model.transcribe(path, **params)
        segs = list(segments)  # generator — actually runs decoding
        return segs, info
    except Exception as e:  # noqa: BLE001
        # A GPU runtime can also fail only once decoding starts.
        if DEVICE != "cpu" and cuda_problem(e):
            log(f"decoding failed on {DEVICE} ({e}); switching to cpu/int8 once")
            DEVICE, COMPUTE = "cpu", "int8"
            load_model()
            segments, info = model.transcribe(path, **params)
            segs = list(segments)
            return segs, info
        raise


def transcribe(req):
    path = req["path"]
    language = req.get("language") or None
    t = time.time()
    segs, info = run(path, language)

    # Whisper often labels Hindi speech as Urdu (and writes Urdu script) or another
    # language. If detection falls outside the allowed set, force Hindi.
    retried = False
    if language is None and ALLOWED and info.language not in ALLOWED:
        log(f"detected '{info.language}' not in {ALLOWED}; re-running with language=hi")
        segs, info = run(path, "hi" if "hi" in ALLOWED else ALLOWED[0])
        retried = True

    text = " ".join(s.text.strip() for s in segs).strip()
    total = sum(max(s.end - s.start, 0.01) for s in segs) or 1.0
    avg_logprob = sum(s.avg_logprob * max(s.end - s.start, 0.01) for s in segs) / total if segs else None
    no_speech = max((s.no_speech_prob for s in segs), default=1.0) if segs else 1.0

    return {
        "ok": True,
        "text": text,
        "language": info.language,
        "language_probability": round(float(info.language_probability or 0), 4),
        "avg_logprob": round(avg_logprob, 4) if avg_logprob is not None else None,
        "no_speech_prob": round(min(no_speech, 1.0), 4) if segs else 1.0,
        "duration": round(float(info.duration or 0), 2),
        "forced_language": retried,
        "segments": [
            {"start": round(s.start, 2), "end": round(s.end, 2), "text": s.text.strip(),
             "avg_logprob": round(s.avg_logprob, 4), "no_speech_prob": round(s.no_speech_prob, 4)}
            for s in segs
        ],
        "ms": int((time.time() - t) * 1000),
    }


emit({"ready": True, "model": MODEL, "device": DEVICE})

for line in sys.stdin:
    line = line.strip()
    if not line:
        continue
    req_id = None
    try:
        req = json.loads(line)
        req_id = req.get("id")
        if req.get("cmd") == "ping":
            emit({"id": req_id, "ok": True, "pong": True})
            continue
        out = transcribe(req)
        out["id"] = req_id
        emit(out)
    except Exception as e:  # noqa: BLE001
        emit({"id": req_id, "ok": False, "error": str(e)})
