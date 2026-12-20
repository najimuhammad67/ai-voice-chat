"""
Endpoint aplikasi:
  GET  /              -> halaman UI (3 tab)
  GET  /health        -> status konfigurasi API
  POST /api/chat      -> chatbot streaming (NDJSON)
  POST /api/transcribe-> audio menjadi teks
  POST /api/tts       -> teks menjadi MP3
"""
import json
import os
import tempfile
import time
from pathlib import Path

from django.http import HttpRequest, HttpResponse, JsonResponse, StreamingHttpResponse
from django.shortcuts import render
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods

from . import providers, utils


# ------------------------------ Halaman & status ------------------------------
def index(request: HttpRequest):
    return render(request, "core/index.html")


def health(request: HttpRequest):
    return JsonResponse(
        {
            "app": "ok",
            "chat": {
                "configured": bool(providers.CHAT_API_KEY),
                "base_url": providers.CHAT_BASE_URL,
                "model": providers.CHAT_MODEL,
            },
            "stt": {
                "configured": bool(providers.STT_API_KEY),
                "base_url": providers.STT_BASE_URL,
                "model": providers.STT_MODEL,
            },
            "tts": {"engine": "edge-tts", "configured": True},
        }
    )


# --------------------------------- Chat ---------------------------------
@csrf_exempt
@require_http_methods(["POST"])
def api_chat(request: HttpRequest):
    if not providers.CHAT_API_KEY:
        return JsonResponse(
            {"detail": "CHAT_API_KEY belum diisi di file .env"}, status=500
        )

    try:
        data = json.loads(request.body or b"{}")
    except json.JSONDecodeError:
        return JsonResponse({"detail": "Body harus JSON valid"}, status=400)

    messages = data.get("messages")
    if not isinstance(messages, list) or not messages:
        return JsonResponse({"detail": "Field 'messages' kosong"}, status=400)

    # Jaga agar tetap ringan di free tier: maks 30 pesan terakhir, 4000 char tiap pesan
    messages = [
        {"role": m.get("role"), "content": str(m.get("content", ""))[:4000]}
        for m in messages[-30:]
        if isinstance(m, dict) and m.get("role") in ("user", "assistant", "system")
    ]
    if not messages:
        return JsonResponse({"detail": "Tidak ada pesan valid"}, status=400)

    response = StreamingHttpResponse(
        providers.chat_stream(messages),
        content_type="application/x-ndjson; charset=utf-8",
    )
    response["X-Accel-Buffering"] = "no"  # cegah buffering di balik proxy
    return response


# ------------------------------ Transcribe ------------------------------
@csrf_exempt
@require_http_methods(["POST"])
def api_transcribe(request: HttpRequest):
    upload = request.FILES.get("file")
    if upload is None:
        return JsonResponse({"detail": "File audio belum dipilih"}, status=400)

    ext = Path(upload.name or "").suffix.lower()
    if ext not in utils.ALLOWED_EXT:
        daftar = ", ".join(sorted(utils.ALLOWED_EXT))
        return JsonResponse(
            {"detail": f"Format {ext} tidak didukung. Gunakan: {daftar}"}, status=400
        )

    if not providers.STT_API_KEY:
        return JsonResponse(
            {"detail": "STT_API_KEY belum diisi di file .env"}, status=500
        )

    max_mb = utils.max_upload_mb()
    if (upload.size or 0) > max_mb * 1024 * 1024:
        return JsonResponse({"detail": f"File melebihi {max_mb} MB"}, status=413)

    tmp_path = None
    kirim_path = None
    try:
        with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tmp:
            for chunk in upload.chunks():
                tmp.write(chunk)
            tmp_path = tmp.name

        # Kompres otomatis agar muat batas upload API (25 MB)
        kirim_path = tmp_path
        if utils.ukuran_mb(tmp_path) > utils.stt_max_mb():
            try:
                kirim_path = utils.kompres_audio(tmp_path)
            except Exception:
                return JsonResponse(
                    {"detail": "Gagal mengompres audio (ffmpeg)."}, status=500
                )
            if utils.ukuran_mb(kirim_path) > utils.stt_max_mb():
                return JsonResponse(
                    {
                        "detail": (
                            "Audio masih terlalu besar untuk batas API. "
                            "Potong menjadi beberapa bagian."
                        )
                    },
                    status=413,
                )

        t0 = time.time()
        try:
            hasil = providers.transcribe(kirim_path, request.POST.get("bahasa", ""))
        except providers.ProviderError as e:
            return JsonResponse({"detail": str(e)}, status=502)
        waktu_proses = round(time.time() - t0, 1)

        segs = hasil.get("segments") or []
        if segs:
            transkrip = " ".join(
                str(s.get("text", "")).strip()
                for s in segs
                if str(s.get("text", "")).strip()
            )
        else:
            transkrip = str(hasil.get("text", "")).strip()

        if not transkrip:
            return JsonResponse(
                {"detail": "Tidak ada suara yang berhasil dikenali dari audio."},
                status=422,
            )

        return JsonResponse(
            {
                "transkrip": transkrip,
                "bahasa": hasil.get("language") or request.POST.get("bahasa") or "-",
                "durasi": utils.fmt_durasi(hasil.get("duration", 0)),
                "waktu_proses_detik": waktu_proses,
                "ukuran_mb": round(utils.ukuran_mb(kirim_path), 2),
            }
        )
    finally:
        for path in {tmp_path, kirim_path}:
            if path and os.path.exists(path):
                try:
                    os.remove(path)
                except OSError:
                    pass


# ---------------------------------- TTS ----------------------------------
@csrf_exempt
@require_http_methods(["POST"])
def api_tts(request: HttpRequest):
    try:
        data = json.loads(request.body or b"{}")
    except json.JSONDecodeError:
        return JsonResponse({"detail": "Body harus JSON valid"}, status=400)

    teks = str(data.get("text", "")).strip()
    suara = str(data.get("voice", "")).strip() or providers.TTS_DEFAULT_VOICE

    if not teks:
        return JsonResponse({"detail": "Teks masih kosong"}, status=400)
    if len(teks) > 5000:
        return JsonResponse(
            {"detail": "Teks terlalu panjang (maks 5000 karakter)"}, status=400
        )
    if suara not in providers.TTS_VOICES:
        suara = providers.TTS_DEFAULT_VOICE

    t0 = time.time()
    try:
        audio = providers.tts(teks, suara)
    except providers.ProviderError as e:
        return JsonResponse({"detail": str(e)}, status=502)

    response = HttpResponse(audio, content_type="audio/mpeg")
    response["X-Waktu-Proses"] = str(round(time.time() - t0, 1))
    return response
