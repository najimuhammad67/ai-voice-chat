# LAPORAN PROYEK
## Cloud Computing

**ai-voice-chat: Aplikasi Web dengan Tiga Fitur AI dalam Satu Image Docker**

---

| | |
|---|---|
| **Nama** | Muhammad Najiy Yullah |
| **NPM** | 22670124 |
| **Mata Kuliah** | Cloud Computing |
| **Repositori GitHub** | https://github.com/najimuhammad67/ai-voice-chat |
| **Profil GitHub** | https://github.com/najimuhammad67 |
| **Docker Hub** | https://hub.docker.com/r/najmuhammad67/ai-voice-chat |

---

## 1. Tentang Aplikasi

ai-voice-chat adalah aplikasi web berbasis Django 5.2 yang memiliki tiga fitur AI dalam satu halaman: chatbot dengan jawaban streaming, konversi audio menjadi teks, dan konversi teks menjadi suara. Aplikasi dikemas dalam satu container Docker bersama Gunicorn, ffmpeg, dan seluruh dependensi Python.

| Fitur | Fungsi | Layanan | API key |
|---|---|---|---|
| Chatbot | Tanya jawab dengan jawaban streaming | Groq `openai/gpt-oss-120b` | `CHAT_API_KEY` |
| Audio ke Teks | Mengubah rekaman suara menjadi teks | Groq Whisper `whisper-large-v3-turbo` | `STT_API_KEY` |
| Teks ke Suara | Mengubah teks menjadi berkas MP3 | edge-tts | Tidak perlu |

Bagian depan memakai template Django, Tailwind CSS lewat CDN, dan JavaScript biasa tanpa build tool. Bagian belakang memakai Django, httpx untuk memanggil API Groq, edge-tts untuk membuat suara, WhiteNoise untuk menyajikan berkas statis, dan Gunicorn sebagai server produksi.

## 2. Fitur dan Tampilan

### 2.1 Chatbot

- Jawaban muncul bertahap (streaming) memakai format NDJSON, jadi pengguna tidak perlu menunggu jawaban selesai.
- Jawaban dirender sebagai Markdown sederhana, termasuk blok kode.
- Tombol stop tersedia untuk menghentikan streaming.
- Riwayat percakapan tersimpan di `localStorage` browser dan tampil di sidebar kiri lengkap dengan pencarian.
- Jika API menjawab 429 atau 503, server mencoba ulang otomatis mengikuti `Retry-After` atau backoff eksponensial.

### 2.2 Audio ke Teks

- Berkas dapat dipilih lewat tombol browse atau diseret ke area dropzone.
- Format yang diterima: `.mp3`, `.wav`, `.m4a`, `.ogg`, `.webm`, `.mp4`, `.flac`, dan `.aac`.
- Jika ukuran berkas melebihi `STT_MAX_MB` (default 24 MB), server mengompresnya dengan ffmpeg menjadi MP3 mono 16 kHz 32 kbps.
- Bahasa dapat dipilih otomatis, Indonesia, atau English.
- Hasil menampilkan bahasa, durasi, waktu proses, ukuran berkas, serta tombol salin dan unduh `.txt`.

### 2.3 Teks ke Suara

- Pengguna menulis teks (maksimal 2000 karakter di antarmuka, 5000 karakter di batas server).
- Suara default adalah `id-ID-GadisNeural`.
- Audio dapat diputar langsung di halaman dan diunduh sebagai MP3.

### 2.4 Antarmuka

- Badge di kanan atas menampilkan status layanan: `CONNECTED`, `NO KEY`, atau `OFFLINE`. Status diperiksa ulang setiap 60 detik.
- Tema gelap menjadi bawaan dan bisa diganti ke tema terang.
- Pada layar kecil, sidebar berubah menjadi drawer.

### 2.5 Tampilan

![Tampilan tab Chatbot](docs/img/01-chat.png)

*Gambar 1. Tab Chatbot setelah menjawab pertanyaan. Badge CONNECTED tampil di kanan atas dan riwayat percakapan muncul di sidebar kiri.*

![Tampilan tab Audio ke Teks](docs/img/02-transcribe.png)

*Gambar 2. Hasil transkripsi berkas contoh-audio.mp3: bahasa Indonesian, durasi 00:00:05, waktu proses 1.4 detik.*

![Tampilan tab Teks ke Suara](docs/img/03-tts.png)

*Gambar 3. Hasil pembuatan suara beserta pemutar audio dan tombol unduh.*

![Tampilan mobile](docs/img/04-mobile-chat.png)

*Gambar 4. Tampilan tab Chatbot pada lebar layar 390 piksel.*

## 3. Endpoint

| Endpoint | Metode | Konten yang dikirim | Respons |
|---|---|---|---|
| `/` | GET | - | Halaman HTML tiga tab |
| `/health` | GET | - | JSON status konfigurasi API |
| `/api/chat` | POST | JSON `{"messages": [...]}` | NDJSON streaming |
| `/api/transcribe` | POST | `multipart/form-data` berisi `file` dan `bahasa` | JSON hasil transkripsi |
| `/api/tts` | POST | JSON `{"text": "...", "voice": "..."}` | Berkas `audio/mpeg` |

Respons `/api/chat` berisi satu objek JSON per baris: `{"delta": "..."}` untuk potongan jawaban, `{"done": true}` saat selesai, dan `{"error": "..."}` jika gagal. Endpoint `/health` mengembalikan status `app`, `chat`, `stt`, dan `tts` dalam format JSON.

Kode status yang dipakai: `400` untuk input tidak valid, `413` untuk berkas terlalu besar, `422` untuk audio tanpa suara yang dikenali, `500` untuk API key kosong atau ffmpeg gagal, dan `502` untuk kesalahan dari layanan AI.

## 4. Docker

### 4.1 Dockerfile

```dockerfile
# ================= ai-voice-chat - image produksi =================
# Python 3.11 + ffmpeg + gunicorn. Tanpa Node.js (frontend template Django).
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# ffmpeg untuk kompres audio & curl untuk healthcheck container
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg curl \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install -r requirements.txt

COPY . .

# Kumpulkan file statis (CSS/JS) untuk disajikan WhiteNoise
RUN python manage.py collectstatic --noinput

RUN useradd -m appuser && chown -R appuser /app
USER appuser

EXPOSE 8000

# 2 worker x 4 thread: streaming chat tetap lancar, request lain tidak menunggu
CMD ["gunicorn", "config.wsgi:application", "--bind", "0.0.0.0:8000", \
     "--workers", "2", "--threads", "4", "--timeout", "600", "--access-logfile", "-"]
```

### 4.2 Docker Compose

```yaml
# ================= ai-voice-chat (mode produksi) =================
# 1 container: Django + gunicorn + WhiteNoise (menyajikan CSS/JS)
#
#   cp .env.example .env      # lalu isi API key Groq
#   docker compose up -d --build
#   buka http://localhost:8000
services:
  app:
    build: .
    image: najmuhammad67/ai-voice-chat:latest
    container_name: ai-voice-chat-app
    ports:
      - "8000:8000"
    env_file:
      - path: .env
        required: false      # tanpa .env pun bisa jalan (key kosong -> /health memberi tahu)
    environment:
      - DEBUG=false
      - ALLOWED_HOSTS=localhost,127.0.0.1
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "curl", "-fsS", "http://localhost:8000/health"]
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 15s
```

### 4.3 `.dockerignore`

```text
.env
.venv/
venv/
__pycache__/
*.pyc
db.sqlite3
staticfiles/
.git/
.gitignore
README.md
```

### 4.4 Penjelasan Singkat

- Image dasar `python:3.11-slim` dipilih agar ukurannya lebih kecil. ffmpeg dipasang untuk kompresi audio dan curl untuk healthcheck.
- `requirements.txt` disalin sebelum kode supaya layer dependensi hanya dibangun ulang saat daftar pustaka berubah.
- `collectstatic --noinput` mengumpulkan 129 berkas statis ke `/app/staticfiles` untuk disajikan WhiteNoise.
- Container berjalan sebagai user non-root `appuser` (UID 1000).
- Gunicorn dijalankan dengan 2 worker dan 4 thread, timeout 600 detik, dan log akses ke stdout.
- `.env` dan `db.sqlite3` tidak ikut ke image karena tercantum di `.dockerignore`. Kunci API diberikan lewat environment variable saat container dijalankan.
- Bagian `environment` di Compose menimpa nilai `DEBUG` dan `ALLOWED_HOSTS` dari `.env` selama container berjalan.

## 5. Deploy ke Docker Hub

| Item | Nilai |
|---|---|
| Repositori | https://hub.docker.com/r/najmuhammad67/ai-voice-chat |
| Tag | `v1` dan `latest` |
| Digest | `sha256:6a0642657053e6756b41804c56d4bdc28276274c81ba160c5d9dfef2f4379642` |
| Ukuran di disk lokal | 918 MB |
| Platform | `linux/amd64` |

Langkah build dan push:

```powershell
# 1. Build image (nama image diambil dari docker-compose.yml)
docker compose build

# 2. Tag versi
docker tag najmuhammad67/ai-voice-chat:latest najmuhammad67/ai-voice-chat:v1

# 3. Login ke Docker Hub (jika belum)
docker login

# 4. Push kedua tag
docker push najmuhammad67/ai-voice-chat:v1
docker push najmuhammad67/ai-voice-chat:latest
```

Hasil build menunjukkan 129 berkas statis berhasil dikumpulkan. Setelah push, image lokal dihapus lalu ditarik ulang untuk memastikan image di registry benar-benar bisa dijalankan:

```powershell
docker compose down
docker rmi najmuhammad67/ai-voice-chat:v1 najmuhammad67/ai-voice-chat:latest
docker pull najmuhammad67/ai-voice-chat:v1
docker pull najmuhammad67/ai-voice-chat:latest
docker compose up -d --no-build
```

Kedua tag berhasil ditarik, image ID sama dengan hasil build (`6a0642657053`), dan container kembali berstatus `Up (healthy)`.

## 6. Hasil Pengujian

Pengujian dilakukan di Windows 11 dengan Docker Desktop 29.8.2 (container `linux/amd64`), memakai image `najmuhammad67/ai-voice-chat:v1` yang ditarik dari Docker Hub. API diuji dengan `curl.exe` di PowerShell, antarmuka diuji dengan Microsoft Edge headless pada lebar 1440 x 1000 piksel dan 390 x 844 piksel.

| No | Skenario | Hasil |
|---|---|---|
| 1 | `docker compose build` | Berhasil, 129 berkas statis dikumpulkan, image `v1` dan `latest` berukuran 918 MB |
| 2 | Periksa isi image | `.env` dan `db.sqlite3` tidak ada, proses berjalan sebagai `appuser` UID 1000 |
| 3 | `docker compose up -d` | Container berstatus `Up (healthy)` |
| 4 | `GET /health` | `app: ok`, `chat.configured: true`, `stt.configured: true`, `tts.engine: edge-tts` |
| 5 | `GET /` | HTTP 200 |
| 6 | `POST /api/chat` dengan pertanyaan singkat | 43 baris `delta` NDJSON diterima, jawaban selesai dengan baik |
| 7 | `POST /api/tts` dengan kalimat uji | Berkas MP3 30.816 byte, header `FF F3 64` |
| 8 | `POST /api/transcribe` memakai berkas hasil TTS | Transkrip "Halo, ini tes suara dari aplikasi iFirstChat.", bahasa Indonesian, durasi 00:00:05, ukuran 0.03 MB, waktu proses 0.7 sampai 1.4 detik |
| 9 | Push ke Docker Hub | Tag `v1` dan `latest` terunggah, keduanya menunjuk digest `sha256:6a0642...9642` |
| 10 | Hapus image lokal lalu `docker pull` | Berhasil, image ID `6a0642657053` sama dengan hasil build |
| 11 | Jalankan container dari image hasil pull | `Up (healthy)`, `/health` terkonfigurasi, UI HTTP 200 |
| 12 | Uji antarmuka di browser | Chat menjawab streaming, transkripsi menampilkan hasil, TTS menghasilkan audio 6 detik yang bisa diputar |

Catatan untuk nomor 8: Whisper menuliskan "ai voice chat" sebagai "iFirstChat" pada rekaman suara sintetis yang singkat. Itu keluaran asli model dan kalimat tetap dikenali dengan benar.

## 7. Cara Menjalankan

### 7.1 Prasyarat

- Docker Desktop sudah terpasang dan berjalan.
- Kunci API Groq gratis dari https://console.groq.com/keys.
- Untuk mode lokal tanpa Docker: Python 3.11 atau lebih baru dan ffmpeg.

### 7.2 Clone Repositori dan Isi `.env`

```powershell
git clone https://github.com/najimuhammad67/ai-voice-chat.git
cd ai-voice-chat
Copy-Item .env.example .env
```

Buka `.env`, isi `CHAT_API_KEY` dan `STT_API_KEY` dengan kunci Groq (boleh kunci yang sama), lalu ganti `SECRET_KEY` dengan string acak.

### 7.3 Jalankan dengan Docker Compose

```powershell
docker compose up -d --build
docker compose ps
curl http://localhost:8000/health
```

Buka http://localhost:8000 di browser. Hentikan dengan `docker compose down`, lihat log dengan `docker compose logs -f app`.

### 7.4 Jalankan Image dari Docker Hub

```powershell
docker pull najmuhammad67/ai-voice-chat:latest

docker run -d --name ai-voice-chat-app ^
  -p 8000:8000 ^
  --env-file .env ^
  -e DEBUG=false ^
  -e ALLOWED_HOSTS=localhost,127.0.0.1 ^
  --restart unless-stopped ^
  najmuhammad67/ai-voice-chat:latest
```

File `.env` harus ada di komputer atau server yang menjalankan container karena kunci API tidak disimpan di dalam image. Jika aplikasi diakses dari komputer lain dalam jaringan yang sama, tambahkan IP komputer tersebut ke `ALLOWED_HOSTS`.

### 7.5 Mode Lokal Tanpa Docker

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
python manage.py runserver 8000
```

Pada mode ini ffmpeg harus terpasang di komputer dan tersedia di `PATH`.

## 8. Catatan

- Permintaan chat pertama sesaat setelah container dibuat sempat gagal dengan pesan "Gagal terhubung ke API LLM: [Errno -2] Name or service not known". Setelah dicek, `api.groq.com` sudah bisa di-resolve dari dalam container dan permintaan ulang berhasil. Jaringan container memang belum siap pada detik pertama.
- Pengujian dengan `curl.exe` di PowerShell sempat gagal karena tanda kutip JSON terpotong. Pengujian kemudian memakai berkas body (`--data-binary "@body.json"`) dan berjalan normal.
- Ukuran image 918 MB sebagian besar berasal dari ffmpeg dan dependensinya. Untuk kebutuhan proyek ini ukuran tersebut masih wajar.
- Antarmuka menampilkan pilihan suara `id-ID-Neural2-HD` dan `en-US-AriaNeural`, sedangkan daftar `TTS_VOICES` di `core/providers.py` berisi `id-ID-GadisNeural`, `id-ID-ArdiNeural`, `en-US-JennyNeural`, dan `en-US-GuyNeural`. Jika memilih suara yang tidak ada di daftar server, permintaan tetap diproses dengan suara default.

## Tautan

- Repositori GitHub: https://github.com/najimuhammad67/ai-voice-chat
- Profil GitHub: https://github.com/najimuhammad67
- Docker Hub: https://hub.docker.com/r/najmuhammad67/ai-voice-chat
- Groq Console: https://console.groq.com/keys
