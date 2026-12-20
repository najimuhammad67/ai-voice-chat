# 🎙️ ai-voice-chat — 3 Skill AI dalam Satu Aplikasi

Aplikasi web berbasis AI dengan **3 skill**:

| Skill | Fungsi | Layanan gratis |
|---|---|---|
| 🤖 **Chatbot LLM** *(wajib)* | Ngobrol dengan AI, jawaban muncul real-time (streaming) | API Groq (OpenAI-compatible) |
| 🎤 **Audio → Teks** | Upload rekaman → transkripsi teks + bahasa + durasi | Groq Whisper (key yang sama) |
| 🔊 **Teks → Suara** | Masukkan teks → file MP3 (suara Indonesia) | **edge-tts** (tanpa API key) |

- **Backend**: Django 5.2 (LTS) — server-side template, tanpa React/Node
- **Frontend**: Tailwind CSS bergaya shadcn/ui + vanilla JS (chat streaming, tab, player)
- **Deploy**: Docker, **1 container**, port 8000
- **Biaya**: gratis — cukup 1 API key Groq (tanpa kartu kredit)

> Proyek ini dibuat baru. `notulen-rapat-ai` (milik dosen) hanya referensi contoh.

---

## Arsitektur

```
┌─────────────────────────────────────────────────────┐
│  Browser (localhost:8000)                           │
│  index.html — 3 tab, Tailwind (gaya shadcn), JS     │
└──────────────┬──────────────────────────────────────┘
               │ HTTP
┌──────────────▼──────────────────────────────────────┐
│  Container Docker: ai-voice-chat-app                │
│  Django (gunicorn) + WhiteNoise                     │
│   GET  /              → halaman UI                  │
│   GET  /health        → status API                  │
│   POST /api/chat      → streaming NDJSON            │
│   POST /api/transcribe→ audio menjadi teks          │
│   POST /api/tts       → teks menjadi MP3            │
└──────┬──────────────────────┬───────────────────────┘
       │                      │
       ▼                      ▼
  API Groq                edge-tts
  /chat/completions       (server TTS Microsoft,
  /audio/transcriptions    gratis tanpa key)
       │
       ▼
  1 API key gratis (console.groq.com/keys)
```

---

## Cara Menjalankan

### Prasyarat
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) — **atau** Python 3.11+ (mode lokal)
- 1 API key gratis Groq: **https://console.groq.com/keys** (login Google, tanpa kartu kredit)

### Mode 1: Docker (disarankan)

```bash
cd ai-voice-chat

# 1. siapkan konfigurasi
cp .env.example .env
#    Windows: Copy-Item .env.example .env
#    lalu buka .env, isi CHAT_API_KEY dan STT_API_KEY (boleh key Groq yang sama)

# 2. jalankan
docker compose up -d --build

# 3. cek
curl http://localhost:8000/health
```

Buka **http://localhost:8000** — badge kanan atas berubah menjadi **"API terhubung"** jika key sudah benar.

### Mode 2: Tanpa Docker (development)

```bash
cd ai-voice-chat
python -m venv .venv

# Windows:
.venv\Scripts\activate
# Linux/macOS:
source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env        # lalu isi API key
python manage.py runserver 8000
```

Buka **http://localhost:8000**.

---

## Konfigurasi (`.env`)

Semua API memakai pola **OpenAI-compatible** — cukup ubah `*_BASE_URL`, `*_API_KEY`, `*_MODEL`:

| Variabel | Default | Fungsi |
|---|---|---|
| `CHAT_BASE_URL` | `https://api.groq.com/openai/v1` | Endpoint chat LLM |
| `CHAT_API_KEY` | — | Key untuk chat |
| `CHAT_MODEL` | `openai/gpt-oss-120b` | Model chat |
| `STT_BASE_URL` | `https://api.groq.com/openai/v1` | Endpoint transkripsi |
| `STT_API_KEY` | — | Key untuk STT (boleh sama dengan chat) |
| `STT_MODEL` | `whisper-large-v3-turbo` | Model Whisper |
| `STT_MAX_MB` | `24` | Batas upload API; lebih besar → dikompres otomatis |
| `TTS_DEFAULT_VOICE` | `id-ID-GadisNeural` | Suara default edge-tts |
| `MAX_UPLOAD_MB` | `200` | Batas upload aplikasi |
| `SECRET_KEY`, `DEBUG`, `ALLOWED_HOSTS` | — | Pengaturan Django |

### Contoh ganti provider

```env
# Google Gemini (key dari https://aistudio.google.com/apikey)
CHAT_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
CHAT_API_KEY=isi_gemini_key
CHAT_MODEL=isi_nama_model

# Ollama kampus/server lab (tanpa key)
CHAT_BASE_URL=http://IP_SERVER:11434/v1
CHAT_API_KEY=
CHAT_MODEL=qwen2.5:3b
```

---

## API (bisa dipanggil tanpa browser)

```bash
# Chat
curl -N -X POST http://localhost:8000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"messages":[{"role":"user","content":"Halo, siapa kamu?"}]}'

# Transkripsi
curl -X POST http://localhost:8000/api/transcribe \
  -F "file=@rapat.mp3" -F "bahasa=id"

# Text-to-speech
curl -X POST http://localhost:8000/api/tts \
  -H "Content-Type: application/json" \
  -d '{"text":"Halo, ini tes suara.","voice":"id-ID-GadisNeural"}' \
  --output hasil.mp3
```

---

## Struktur Proyek

```
ai-voice-chat/
├── manage.py                  # Django CLI
├── config/                    # pengaturan proyek (settings, urls, wsgi)
├── core/
│   ├── views.py               # 5 endpoint (/, /health, 3 API)
│   ├── providers.py           # panggilan Groq (chat+STT) & edge-tts
│   ├── utils.py               # kompres ffmpeg, validasi, format durasi
│   ├── templates/core/        # base.html + index.html (3 tab)
│   └── static/                # css/app.css (tema shadcn) + js/app.js
├── requirements.txt
├── Dockerfile                 # python:3.11-slim + ffmpeg + gunicorn
├── docker-compose.yml         # 1 container, port 8000, healthcheck
├── .env.example               # template konfigurasi
└── README.md
```

---

## Cara Kerja Tiap Skill

1. **Chat** — riwayat percakapan dikirim dari browser → Django meneruskan ke Groq dengan `stream: true` → jawaban diteruskan per token (NDJS) → JS menampilkan bertambah real-time.
2. **Audio → Teks** — file divalidasi → jika > 25 MB dikompres otomatis ke MP3 mono 16 kHz 32 kbps (ffmpeg, ±14 MB/jam) → dikirim ke Whisper → teks + bahasa + durasi ditampilkan.
3. **Teks → Suara** — teks + pilihan suara dikirim → edge-tts menghasilkan MP3 → diputar di `<audio>` dan bisa diunduh.

**Batas free tier**: saat kuota per menit tercapai (HTTP 429), aplikasi otomatis menunggu dan mengulang (maks `CHAT_MAX_RETRY` kali), sehingga tetap berhasil — hanya lebih lama.

---

## Perintah Berguna

```bash
docker compose ps                 # status container
docker compose logs -f app        # log aplikasi
docker compose down               # stop
docker compose up -d --build      # build ulang setelah kode berubah

python manage.py check            # validasi konfigurasi Django
```

---

## Troubleshooting

| Masalah | Solusi |
|---|---|
| Badge "API key belum diisi" | Isi `CHAT_API_KEY` & `STT_API_KEY` di `.env`, lalu `docker compose up -d` lagi |
| Error 401 dari API | API key salah / kedaluwarsa — buat baru di console.groq.com |
| Error 429 dari API | Kuota free tier habis sementara — tunggu ±1 menit (aplikasi auto-retry) |
| "model not found / decommissioned" | Ganti `CHAT_MODEL`/`STT_MODEL` dengan nama model terbaru di [dokumentasi Groq](https://console.groq.com/docs/models) |
| Chat tidak streaming / error koneksi | Cek `docker compose logs app`; pastikan server punya internet |
| edge-tts error | Layanan Microsoft butuh internet; coba lagi / ganti suara |
| ffmpeg tidak ditemukan (mode lokal) | Install ffmpeg ([ffmpeg.org](https://ffmpeg.org)) atau pakai mode Docker |
| Port 8000 dipakai | Ubah `ports` di `docker-compose.yml` menjadi `"8080:8000"` |
| Akses dari HP/LAN | Set `ALLOWED_HOSTS=localhost,127.0.0.1,IP_KOMPUTER` di `.env` |

---

## Ide Pengembangan (nilai plus)

1. **Riwayat tersimpan** — simpan chat/transkrip ke SQLite + tampil di **Django admin** (`python manage.py migrate` dulu)
2. **Export** transkrip ke `.srt` (subtitle) atau notulen ke DOCX/PDF
3. **Tombol stop** sudah ada; tambah **regenerate** jawaban
4. **Bandwidth** — ukur waktu proses & ukuran request tiap skill untuk laporan
5. **Deploy cloud** (VPS/Cloud Run) dengan HTTPS + secret manager
6. **Perbandingan provider** — Groq vs Gemini vs Ollama untuk kualitas jawaban
