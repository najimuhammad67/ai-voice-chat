"""Utilitas: validasi file, kompresi ffmpeg, format durasi."""
import os
import subprocess

ALLOWED_EXT = {".mp3", ".wav", ".m4a", ".ogg", ".webm", ".mp4", ".flac", ".aac"}


def max_upload_mb() -> float:
    """Batas ukuran file yang diterima aplikasi."""
    try:
        return float(os.environ.get("MAX_UPLOAD_MB", "200"))
    except ValueError:
        return 200.0


def stt_max_mb() -> float:
    """Batas ukuran file yang diterima API STT (Groq free: 25 MB)."""
    try:
        return float(os.environ.get("STT_MAX_MB", "24"))
    except ValueError:
        return 24.0


def ukuran_mb(path: str) -> float:
    return os.path.getsize(path) / (1024 * 1024)


def fmt_durasi(detik: float) -> str:
    m, s = divmod(int(detik or 0), 60)
    h, m = divmod(m, 60)
    return f"{h:02d}:{m:02d}:{s:02d}"


def kompres_audio(path: str) -> str:
    """
    Ubah ke MP3 mono 16 kHz 32 kbps (±14 MB per jam)
    agar muat batas upload API (25 MB ≈ audio ±1,5 jam).
    """
    out = path + ".kecil.mp3"
    subprocess.run(
        [
            "ffmpeg", "-y", "-loglevel", "error",
            "-i", path, "-vn",
            "-ac", "1", "-ar", "16000", "-b:a", "32k",
            out,
        ],
        check=True,
    )
    return out
