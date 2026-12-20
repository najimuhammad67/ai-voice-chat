"""
Panggilan ke layanan AI.

Semua endpoint memakai pola OpenAI-compatible, sehingga provider bisa
diganti (Groq / Gemini / OpenRouter / Ollama) hanya lewat file .env:
  - Chat : POST {CHAT_BASE_URL}/chat/completions  (streaming)
  - STT  : POST {STT_BASE_URL}/audio/transcriptions
  - TTS  : edge-tts (gratis, tanpa API key)
"""
import asyncio
import json
import os
import time
from pathlib import Path

import httpx

# ---------- Chat (LLM) ----------
CHAT_BASE_URL = os.environ.get("CHAT_BASE_URL", "https://api.groq.com/openai/v1").rstrip("/")
CHAT_API_KEY = os.environ.get("CHAT_API_KEY", "")
CHAT_MODEL = os.environ.get("CHAT_MODEL", "openai/gpt-oss-120b")
CHAT_MAX_RETRY = int(os.environ.get("CHAT_MAX_RETRY", "6"))

# ---------- Speech-to-Text ----------
STT_BASE_URL = os.environ.get("STT_BASE_URL", "https://api.groq.com/openai/v1").rstrip("/")
STT_API_KEY = os.environ.get("STT_API_KEY", "")
STT_MODEL = os.environ.get("STT_MODEL", "whisper-large-v3-turbo")
STT_MAX_MB = float(os.environ.get("STT_MAX_MB", "24"))

# ---------- Text-to-Speech ----------
TTS_DEFAULT_VOICE = os.environ.get("TTS_DEFAULT_VOICE", "id-ID-GadisNeural")
TTS_VOICES = (
    "id-ID-GadisNeural",
    "id-ID-ArdiNeural",
    "en-US-JennyNeural",
    "en-US-GuyNeural",
)

SYSTEM_PROMPT = (
    "Kamu adalah asisten AI yang ramah, akurat, dan ringkas. "
    "Jawab dengan bahasa yang dipakai pengguna kecuali diminta sebaliknya."
)


class ProviderError(Exception):
    """Error dari provider AI — pesannya ditampilkan apa adanya ke user."""


def _headers(key: str) -> dict:
    # Tanpa key (mis. Ollama kampus) tetap boleh, header wajib ada
    return {"Authorization": f"Bearer {key or 'ollama'}"}


def _retry_wait(r: httpx.Response, percobaan: int) -> float:
    try:
        return min(float(r.headers.get("retry-after", "")), 60.0)
    except (TypeError, ValueError):
        return min(5.0 * 2 ** percobaan, 60.0)


# ------------------------- Chat streaming -------------------------
# Protokol: tiap baris respons adalah satu objek JSON (NDJSON):
#   {"delta": "teks"}  -> potongan jawaban
#   {"done": true}     -> selesai
#   {"error": "pesan"} -> gagal
def _ok(obj: dict) -> str:
    return json.dumps(obj, ensure_ascii=False) + "\n"


def _err(pesan: str) -> str:
    return _ok({"error": pesan})


def chat_stream(messages: list[dict]):
    """Generator: teruskan jawaban LLM per token ke frontend."""
    payload = {
        "model": CHAT_MODEL,
        "stream": True,
        "temperature": 0.6,
        "messages": [{"role": "system", "content": SYSTEM_PROMPT}] + messages,
    }
    for percobaan in range(CHAT_MAX_RETRY + 1):
        try:
            with httpx.Client(timeout=httpx.Timeout(120.0, connect=15.0)) as client:
                with client.stream(
                    "POST",
                    f"{CHAT_BASE_URL}/chat/completions",
                    headers=_headers(CHAT_API_KEY),
                    json=payload,
                ) as r:
                    # 429 = kuota per menit free tier, 503 = server sibuk
                    if r.status_code in (429, 503) and percobaan < CHAT_MAX_RETRY:
                        time.sleep(_retry_wait(r, percobaan))
                        continue
                    if r.status_code != 200:
                        body = r.read().decode(errors="replace")[:300]
                        yield _err(f"API LLM error {r.status_code}: {body}")
                        return
                    for baris in r.iter_lines():
                        if not baris or not baris.startswith("data:"):
                            continue
                        potongan = baris[5:].strip()
                        if potongan == "[DONE]":
                            break
                        try:
                            delta = (
                                json.loads(potongan)["choices"][0]["delta"].get("content")
                                or ""
                            )
                        except (ValueError, KeyError, IndexError):
                            continue
                        if delta:
                            yield _ok({"delta": delta})
                    yield _ok({"done": True})
                    return
        except httpx.HTTPError as e:
            if percobaan >= CHAT_MAX_RETRY:
                yield _err(f"Gagal terhubung ke API LLM: {e}")
                return
            time.sleep(min(2 ** percobaan, 15))
    yield _err("API LLM terus menolak (kuota habis). Coba lagi beberapa menit lagi.")


# ------------------------- Speech-to-Text -------------------------
def transcribe(path: str, bahasa: str = "") -> dict:
    """Upload audio ke endpoint transcriptions (OpenAI-compatible)."""
    data = {"model": STT_MODEL, "response_format": "verbose_json"}
    if bahasa:
        data["language"] = bahasa
    try:
        with open(path, "rb") as f:
            r = httpx.post(
                f"{STT_BASE_URL}/audio/transcriptions",
                headers=_headers(STT_API_KEY),
                data=data,
                files={"file": (Path(path).name, f)},
                timeout=httpx.Timeout(600.0, connect=15.0),
            )
    except httpx.HTTPError as e:
        raise ProviderError(f"Gagal terhubung ke API STT: {e}") from e

    if r.status_code in (429, 503):
        raise ProviderError("Kena batas kuota free tier. Tunggu ±1 menit lalu coba lagi.")
    if r.status_code != 200:
        raise ProviderError(f"API STT error {r.status_code}: {r.text[:300]}")
    try:
        return r.json()
    except ValueError as e:
        raise ProviderError("Respons API STT tidak valid.") from e


# ------------------------- Text-to-Speech -------------------------
def tts(teks: str, suara: str) -> bytes:
    """Hasilkan MP3 dari teks memakai edge-tts (tanpa API key)."""
    try:
        return asyncio.run(_tts_async(teks, suara))
    except ProviderError:
        raise
    except Exception as e:
        raise ProviderError(f"Gagal membuat suara (edge-tts): {e}") from e


async def _tts_async(teks: str, suara: str) -> bytes:
    import edge_tts

    komunikasi = edge_tts.Communicate(teks, suara)
    buf = bytearray()
    async for potongan in komunikasi.stream():
        if potongan.get("type") == "audio":
            buf.extend(potongan["data"])
    if not buf:
        raise ProviderError(
            "edge-tts tidak menghasilkan audio (teks terlalu pendek atau dibatasi)."
        )
    return bytes(buf)
