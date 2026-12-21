# LAPORAN TUGAS AKHIR
## Cloud Computing

**ai-voice-chat: Aplikasi Web dengan Tiga Fitur AI dalam Satu Image Docker**

---

| | |
|---|---|
| **Nama** | Muhammad Najiy Yullah |
| **NPM** | 22670124 |
| **Mata Kuliah** | Cloud Computing |
| **Jenis Penilaian** | Tugas Akhir (Proyek Akhir) |
| **Tanggal** | 21 Desember 2026 |
| **Repositori GitHub** | https://github.com/najimuhammad67/ai-voice-chat |
| **Profil GitHub** | https://github.com/najimuhammad67 |
| **Docker Hub** | https://hub.docker.com/r/najmuhammad67/ai-voice-chat |

---

## Daftar Isi

1. [Pendahuluan](#1-pendahuluan)
2. [Landasan Teori](#2-landasan-teori)
3. [Alat dan Bahan](#3-alat-dan-bahan)
4. [Arsitektur Solusi](#4-arsitektur-solusi)
5. [Fitur Aplikasi](#5-fitur-aplikasi)
6. [Endpoint dan Alur Data](#6-endpoint-dan-alur-data)
7. [Implementasi Docker](#7-implementasi-docker)
8. [Publikasi ke Docker Hub](#8-publikasi-ke-docker-hub)
9. [Pengujian](#9-pengujian)
10. [Cara Menjalankan](#10-cara-menjalankan)
11. [Kesimpulan dan Saran](#11-kesimpulan-dan-saran)
12. [Lampiran](#12-lampiran)

---

## 1. Pendahuluan

### 1.1 Latar Belakang

Aplikasi berbasis AI saat ini umumnya terdiri dari beberapa komponen yang berbeda: antarmuka web, server aplikasi, pemanggilan API model bahasa, pemrosesan audio, dan pembuatan suara. Setiap komponen memiliki dependensi sendiri, misalnya pustaka Python dengan versi tertentu, program eksternal seperti ffmpeg, serta kunci API yang tidak boleh ikut tersimpan di dalam kode. Jika semua dependensi tersebut dipasang manual di setiap komputer atau server, hasilnya sering berbeda dan proses pemasangan memakan waktu.

Docker menyelesaikan masalah tersebut dengan mengemas aplikasi beserta seluruh dependensinya ke dalam satu image. Image yang sama dapat dijalankan di laptop pengembang, komputer penguji, maupun server produksi tanpa perlu memasang ulang Python, ffmpeg, atau pustaka lain. Pada tugas akhir ini dibuat aplikasi **ai-voice-chat**, yaitu aplikasi web yang memiliki tiga fitur AI dalam satu halaman: chatbot dengan jawaban streaming, konversi audio menjadi teks, dan konversi teks menjadi suara. Aplikasi kemudian dikemas menjadi satu image Docker dan dipublikasikan ke Docker Hub agar dapat ditarik dan dijalankan oleh siapa saja.

### 1.2 Tujuan

1. Membangun aplikasi web dengan tiga fitur AI yang berjalan penuh di sisi server dan dapat digunakan dari browser.
2. Mengemas aplikasi menjadi satu image Docker yang berisi seluruh dependensi, termasuk ffmpeg dan server produksi Gunicorn.
3. Menerapkan praktik dasar container: user non-root, healthcheck, konfigurasi rahasia melalui environment variable, dan `.dockerignore`.
4. Mempublikasikan image ke Docker Hub dengan tag versi dan tag `latest`.
5. Menguji image hasil publikasi dengan cara menarik ulang image tersebut dari Docker Hub, lalu menjalankan dan memeriksa semua endpoint.

### 1.3 Batasan Masalah

- Aplikasi berjalan dalam satu container dan memakai SQLite hanya sebagai konfigurasi bawaan Django. Fitur utama tidak menyimpan data ke basis data. Riwayat percakapan chatbot disimpan di `localStorage` browser, sedangkan transkrip dan audio hanya ada selama halaman terbuka.
- Kunci API Groq tidak dimasukkan ke dalam image. Kunci dibaca dari file `.env` saat container dijalankan.
- Layanan AI membutuhkan koneksi internet karena panggilan chat, transkripsi, dan text-to-speech diteruskan ke layanan luar.
- Pengujian dilakukan di satu mesin dengan Docker Desktop di Windows. Orkestrasi tingkat lanjut seperti Kubernetes dan domain HTTPS belum termasuk dalam lingkup tugas ini.
- Mode lokal tanpa Docker tetap tersedia, tetapi membutuhkan Python 3.11 atau lebih baru dan ffmpeg yang terpasang di komputer.

---

## 2. Landasan Teori

### 2.1 Cloud Computing dan Container

Cloud computing adalah model layanan komputasi yang disediakan melalui jaringan dan dapat diakses sesuai kebutuhan. Salah satu bentuk penerapannya adalah layanan yang dikemas dalam container agar mudah dipindahkan antar lingkungan. Perbedaan utama container dan virtual machine terlihat pada tabel berikut.

| Aspek | Virtual Machine | Container |
|---|---|---|
| Isolasi | Virtualisasi perangkat keras | Virtualisasi tingkat sistem operasi |
| Kernel | Memiliki kernel sendiri | Berbagi kernel host |
| Ukuran | Beberapa GB | Puluhan sampai ratusan MB |
| Waktu start | Puluhan detik | Umumnya di bawah beberapa detik |
| Portabilitas | Tergantung hypervisor | Konsisten selama Docker tersedia |

### 2.2 Docker

Beberapa objek Docker yang dipakai dalam proyek ini:

- **Image**: template read-only berisi kode aplikasi, pustaka, dan program sistem yang dibutuhkan.
- **Container**: proses yang berjalan dari sebuah image.
- **Dockerfile**: berkas instruksi untuk membangun image.
- **Registry**: tempat menyimpan image. Docker Hub adalah registry publik yang dipakai pada laporan ini.
- **Docker Compose**: alat untuk mendefinisikan dan menjalankan container melalui satu berkas YAML.
- **Port mapping**: menghubungkan port host ke port container, contohnya `8000:8000`.
- **Healthcheck**: perintah berkala untuk menilai apakah container masih sehat.
- **Layer caching**: Docker menyimpan hasil setiap instruksi Dockerfile. Jika urutan instruksi disusun dengan benar, build ulang menjadi lebih cepat.
- **`.dockerignore`**: daftar berkas dan folder yang tidak dikirim ke proses build.

### 2.3 Layanan AI yang Dipakai

- **LLM API dengan format OpenAI-compatible**: chat dikirim ke endpoint `/chat/completions` dengan `stream: true`. Pada proyek ini layanan yang dipakai adalah Groq dengan model `openai/gpt-oss-120b`. Karena formatnya OpenAI-compatible, alamat dan nama model dapat diganti lewat file `.env`.
- **Speech-to-Text**: file audio dikirim ke endpoint `/audio/transcriptions` dengan model Whisper `whisper-large-v3-turbo`.
- **Text-to-Speech**: memakai pustaka `edge-tts` yang menghasilkan berkas MP3 dari teks tanpa membutuhkan API key.
- **ffmpeg**: mengubah audio berukuran besar menjadi MP3 mono 16 kHz 32 kbps agar muat batas unggah API.

### 2.4 Django, Gunicorn, dan WhiteNoise

Django 5.2 dipakai sebagai kerangka kerja web karena menyediakan routing, sistem template, dan pengelolaan berkas statis. Di lingkungan produksi, Django dijalankan dengan Gunicorn sebagai WSGI server. Berkas statis seperti CSS dan JavaScript dikumpulkan dengan perintah `collectstatic`, lalu disajikan oleh WhiteNoise sehingga tidak diperlukan web server terpisah di dalam container.

Chat streaming memakai format NDJSON (newline-delimited JSON). Setiap baris respons adalah satu objek JSON, misalnya `{"delta": "teks"}` untuk potongan jawaban, `{"done": true}` saat selesai, dan `{"error": "pesan"}` jika terjadi kesalahan.

---

## 3. Alat dan Bahan

| Komponen | Keterangan |
|---|---|
| Sistem operasi | Windows 11 |
| Docker | Docker Desktop 29.8.2, container `linux/amd64` |
| Image dasar | `python:3.11-slim` |
| Bahasa dan framework | Python 3.11, Django 5.2 |
| Pustaka Python | httpx, edge-tts, whitenoise, gunicorn, python-dotenv |
| Program sistem di image | ffmpeg, curl |
| Frontend | Template Django, Tailwind CSS 3.4.16 via CDN, vanilla JavaScript |
| Layanan AI | Groq (`openai/gpt-oss-120b` dan `whisper-large-v3-turbo`), edge-tts |
| Alat uji | curl, Microsoft Edge headless, PowerShell |
| Registry | Docker Hub, akun `najmuhammad67` |
| Version control | Git dan GitHub |

Dependensi Python tercatat di `requirements.txt`:

```text
Django>=5.2,<6.0
httpx>=0.27
edge-tts>=7.0
whitenoise>=6.7
gunicorn>=22.0
python-dotenv>=1.0
```

---

## 4. Arsitektur Solusi

Aplikasi berjalan sebagai satu container yang mengekspos port 8000 ke host. Browser mengakses halaman web dan endpoint API pada container tersebut. Dari dalam container, Django meneruskan permintaan ke layanan luar sesuai jenis fiturnya.

```text
          Browser (desktop / mobile)
                     |
                     | HTTP  http://localhost:8000
                     v
 +-----------------------------------------------------------+
 | Docker host (Docker Desktop / WSL2)                       |
 |                                                           |
 |   +---------------------------------------------------+   |
 |   | Container: ai-voice-chat-app                      |   |
 |   | Image: najmuhammad67/ai-voice-chat:v1             |   |
 |   |                                                   |   |
 |   | Gunicorn 0.0.0.0:8000 (2 worker, 4 thread)        |   |
 |   | Django 5.2 + WhiteNoise (user: appuser)           |   |
 |   +---------+-------------------------+---------------+   |
 +-------------|-------------------------|-------------------+
               |                         |
               | HTTPS                   | HTTPS
               v                         v
        API Groq                    edge-tts
        - /chat/completions         (layanan suara Microsoft)
        - /audio/transcriptions
               ^
               |
        API key dari .env (environment variable saat runtime)
```

| Bagian | Tanggung jawab |
|---|---|
| Browser | Menampilkan tiga tab, mengirim permintaan ke endpoint, menyimpan riwayat chat di `localStorage` |
| Gunicorn | Menjalankan aplikasi Django dengan 2 worker dan 4 thread per worker |
| Django (`core/views.py`) | Validasi input, memanggil provider, mengembalikan respons JSON, NDJSON, atau MP3 |
| `core/providers.py` | Komunikasi dengan API chat, Whisper, dan edge-tts |
| `core/utils.py` | Validasi ekstensi, batas ukuran, kompresi audio dengan ffmpeg, format durasi |
| WhiteNoise | Menyajikan berkas statis hasil `collectstatic` |
| Groq API | Menghasilkan jawaban chat dan transkripsi audio |
| edge-tts | Menghasilkan audio MP3 dari teks |

Alur data untuk satu permintaan chat:

1. Browser mengirim `POST /api/chat` berisi daftar pesan.
2. Django memvalidasi JSON dan membatasi riwayat menjadi 30 pesan terakhir dengan panjang maksimal 4000 karakter per pesan.
3. `providers.chat_stream()` memanggil Groq dengan `stream: true`.
4. Setiap potongan jawaban dari Groq diubah menjadi baris NDJSON `{"delta": "..."}` dan langsung dikirim ke browser.
5. Browser membaca respons dengan `ReadableStream`, menampilkan potongan demi potongan, lalu menyimpan percakapan ke `localStorage` setelah selesai.

---

## 5. Fitur Aplikasi

### 5.1 Ringkasan Tiga Fitur

| Tab | Fungsi | Layanan | API key |
|---|---|---|---|
| Chatbot | Tanya jawab dengan jawaban streaming | Groq `openai/gpt-oss-120b` | `CHAT_API_KEY` |
| Audio ke Teks | Mengubah rekaman suara menjadi teks | Groq Whisper `whisper-large-v3-turbo` | `STT_API_KEY` |
| Teks ke Suara | Mengubah teks menjadi berkas MP3 | edge-tts | Tidak perlu |

### 5.2 Chatbot

- Halaman awal menampilkan tiga contoh pertanyaan yang bisa langsung diklik.
- Jawaban muncul bertahap (streaming) karena respons dikirim per potongan, bukan menunggu jawaban selesai.
- Jawaban dirender sebagai Markdown sederhana, termasuk blok kode.
- Tombol stop tersedia untuk menghentikan streaming yang sedang berjalan.
- Tombol hapus mengosongkan percakapan, tetapi percakapan sebelumnya tetap tersimpan di daftar riwayat.
- Sidebar kiri menampilkan riwayat percakapan yang tersimpan di `localStorage`, dilengkapi pencarian berdasarkan judul atau isi pesan.
- Setiap percakapan baru otomatis diberi judul dari pesan pertama pengguna.

### 5.3 Audio ke Teks

- Pengguna dapat memilih berkas lewat tombol browse atau menyeret berkas ke area dropzone.
- Format yang diterima: `.mp3`, `.wav`, `.m4a`, `.ogg`, `.webm`, `.mp4`, `.flac`, dan `.aac`.
- Batas ukuran unggahan aplikasi diatur lewat `MAX_UPLOAD_MB` (default 200 MB).
- Jika ukuran berkas melebihi `STT_MAX_MB` (default 24 MB), server mengompresnya dulu dengan ffmpeg menjadi MP3 mono 16 kHz 32 kbps.
- Pilihan bahasa: deteksi otomatis, Indonesia, atau English.
- Hasil menampilkan metadata bahasa, durasi, waktu proses, ukuran berkas, serta tombol salin dan unduh transkrip dalam format `.txt`.

### 5.4 Teks ke Suara

- Pengguna menulis teks (maksimal 2000 karakter di antarmuka, 5000 karakter di batas server).
- Suara dapat dipilih dari daftar yang tersedia di antarmuka. Suara default adalah `id-ID-GadisNeural`.
- Setelah proses selesai, audio dapat diputar langsung di halaman dan diunduh sebagai berkas MP3.

### 5.5 Antarmuka dan Status Layanan

- Badge di pojok kanan atas menampilkan status layanan: `CONNECTED` jika kunci chat dan STT sudah terbaca, `NO KEY` jika belum, dan `OFFLINE` jika `/health` tidak dapat dihubungi. Status diperiksa ulang setiap 60 detik.
- Tema gelap menjadi bawaan dan dapat diganti ke tema terang. Pilihan tema disimpan di `localStorage`.
- Notifikasi singkat (toast) muncul setelah aksi seperti menyalin transkrip atau membuat suara.
- Pada layar kecil, sidebar berubah menjadi drawer dan tata letak menyesuaikan lebar layar.

### 5.6 Tampilan

![Tampilan tab Chatbot](docs/img/01-chat.png)

*Gambar 1. Tab Chatbot setelah menjawab pertanyaan. Badge CONNECTED tampil di kanan atas dan riwayat percakapan muncul di sidebar kiri.*

![Tampilan tab Audio ke Teks](docs/img/02-transcribe.png)

*Gambar 2. Hasil transkripsi berkas contoh-audio.mp3: bahasa Indonesian, durasi 00:00:05, waktu proses 1.4 detik.*

![Tampilan tab Teks ke Suara](docs/img/03-tts.png)

*Gambar 3. Hasil pembuatan suara beserta pemutar audio dan tombol unduh.*

![Tampilan mobile](docs/img/04-mobile-chat.png)

*Gambar 4. Tampilan tab Chatbot pada lebar layar 390 piksel.*

---

## 6. Endpoint dan Alur Data

### 6.1 Daftar Endpoint

| Endpoint | Metode | Konten yang dikirim | Respons |
|---|---|---|---|
| `/` | GET | - | Halaman HTML tiga tab |
| `/health` | GET | - | JSON status konfigurasi API |
| `/api/chat` | POST | JSON `{"messages": [...]}` | NDJSON streaming |
| `/api/transcribe` | POST | `multipart/form-data` berisi `file` dan `bahasa` | JSON hasil transkripsi |
| `/api/tts` | POST | JSON `{"text": "...", "voice": "..."}` | Berkas `audio/mpeg` |

Contoh respons `/health` saat kunci API sudah terisi:

```json
{
  "app": "ok",
  "chat": {
    "configured": true,
    "base_url": "https://api.groq.com/openai/v1",
    "model": "openai/gpt-oss-120b"
  },
  "stt": {
    "configured": true,
    "base_url": "https://api.groq.com/openai/v1",
    "model": "whisper-large-v3-turbo"
  },
  "tts": {
    "engine": "edge-tts",
    "configured": true
  }
}
```

### 6.2 Protokol Streaming Chat

Respons `/api/chat` memakai tipe konten `application/x-ndjson` dengan header `X-Accel-Buffering: no` agar tidak ditahan oleh reverse proxy. Setiap baris adalah satu objek JSON:

```json
{"delta": "Cloud"}
{"delta": " computing"}
{"delta": " adalah"}
{"done": true}
```

Jika gagal, server mengirim `{"error": "pesan kesalahan"}`. Pada `providers.chat_stream()` terdapat pengulangan otomatis ketika API menjawab 429 (kuota per menit habis) atau 503 (server sibuk). Jeda mengikuti header `Retry-After` jika ada, atau backoff eksponensial dengan batas 60 detik. Jumlah percobaan diatur oleh `CHAT_MAX_RETRY` dengan default 6.

### 6.3 Kode Status Penting

| Kode | Makna di aplikasi |
|---|---|
| 400 | Input tidak valid, misalnya JSON rusak, teks kosong, atau format berkas tidak didukung |
| 413 | Berkas melebihi batas ukuran |
| 422 | Audio tidak mengandung suara yang bisa dikenali |
| 500 | API key belum diisi atau ffmpeg gagal |
| 502 | Layanan AI mengembalikan kesalahan |

### 6.4 Alur Transkripsi

1. Browser mengirim berkas melalui `FormData` ke `/api/transcribe`.
2. Server memeriksa ekstensi berkas dan batas ukuran.
3. Berkas disimpan sementara di folder temp container.
4. Jika ukuran berkas lebih dari `STT_MAX_MB`, ffmpeg mengompresnya menjadi MP3 mono 16 kHz 32 kbps.
5. Berkas dikirim ke endpoint `/audio/transcriptions` milik Groq dengan model `whisper-large-v3-turbo` dan format `verbose_json`.
6. Server menggabungkan potongan teks dari `segments`, lalu mengembalikan JSON berisi `transkrip`, `bahasa`, `durasi`, `waktu_proses_detik`, dan `ukuran_mb`.
7. Berkas sementara dihapus di blok `finally`, baik proses berhasil maupun gagal.

### 6.5 Variabel Lingkungan

Nilai berikut dibaca dari file `.env` saat pengembangan lokal atau dari environment variable container saat dijalankan dengan Docker.

| Variabel | Default | Fungsi |
|---|---|---|
| `CHAT_BASE_URL` | `https://api.groq.com/openai/v1` | Alamat endpoint chat |
| `CHAT_API_KEY` | kosong | API key untuk chat |
| `CHAT_MODEL` | `openai/gpt-oss-120b` | Nama model chat |
| `CHAT_MAX_RETRY` | `6` | Jumlah percobaan ulang saat terkena 429 atau 503 |
| `STT_BASE_URL` | `https://api.groq.com/openai/v1` | Alamat endpoint transkripsi |
| `STT_API_KEY` | kosong | API key untuk transkripsi |
| `STT_MODEL` | `whisper-large-v3-turbo` | Nama model Whisper |
| `STT_MAX_MB` | `24` | Batas ukuran berkas yang dikirim ke API STT |
| `TTS_DEFAULT_VOICE` | `id-ID-GadisNeural` | Suara default edge-tts |
| `SECRET_KEY` | nilai dev bawaan | Kunci rahasia Django |
| `DEBUG` | `true` | Mode debug Django |
| `ALLOWED_HOSTS` | `localhost,127.0.0.1` | Daftar host yang diizinkan |
| `MAX_UPLOAD_MB` | `200` | Batas ukuran unggahan aplikasi |

Daftar suara TTS yang diterima server ada di `TTS_VOICES` pada `core/providers.py`, yaitu `id-ID-GadisNeural`, `id-ID-ArdiNeural`, `en-US-JennyNeural`, dan `en-US-GuyNeural`.

---

## 7. Implementasi Docker

### 7.1 Dockerfile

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

### 7.2 Penjelasan Dockerfile

| Instruksi | Penjelasan |
|---|---|
| `FROM python:3.11-slim` | Image dasar Debian slim dengan Python 3.11, ukurannya lebih kecil daripada image Python lengkap |
| `ENV` | Mencegah penulisan berkas bytecode, memaksa output log langsung keluar, dan mematikan cache pip agar image tidak menyimpan berkas unduhan pip |
| `WORKDIR /app` | Semua perintah berikutnya berjalan di direktori `/app` |
| `apt-get install ffmpeg curl` | ffmpeg diperlukan untuk kompresi audio, curl dipakai healthcheck container. Daftar paket apt langsung dihapus setelah pemasangan |
| `COPY requirements.txt` lalu `pip install` | Dependensi dipasang lebih dulu sebelum kode disalin, sehingga layer ini hanya dibangun ulang jika `requirements.txt` berubah |
| `COPY . .` | Menyalin kode proyek. Berkas yang tercantum di `.dockerignore` tidak ikut tersalin |
| `collectstatic --noinput` | Mengumpulkan 129 berkas statis ke `/app/staticfiles` untuk disajikan WhiteNoise |
| `useradd -m appuser` dan `USER appuser` | Proses berjalan sebagai user biasa (UID 1000), bukan root |
| `EXPOSE 8000` | Menandai port yang dipakai aplikasi di dalam container |
| `CMD gunicorn ...` | Menjalankan aplikasi dengan 2 worker dan 4 thread, timeout 600 detik agar unggahan audio besar tidak terputus, dan log akses dikirim ke stdout container |

### 7.3 Docker Compose

Berkas `docker-compose.yml` yang dipakai pada proses deploy:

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

Penjelasan singkat:

- `build: .` dan `image: najmuhammad67/ai-voice-chat:latest` membuat hasil build langsung memakai nama image yang akan dipublikasikan, jadi tidak perlu memberi tag manual.
- `ports: "8000:8000"` menghubungkan port 8000 host ke port 8000 container.
- `env_file` membaca `.env` saat container dijalankan. Jika `.env` tidak ada, container tetap bisa start dan `/health` akan menunjukkan API belum terkonfigurasi. Nilai `DEBUG` dan `ALLOWED_HOSTS` di bagian `environment` menimpa nilai dari `.env` selama container berjalan.
- `restart: unless-stopped` membuat container otomatis hidup kembali setelah crash atau setelah Docker Desktop dinyalakan.
- `healthcheck` memanggil `/health` setiap 30 detik dengan masa tunggu awal 15 detik.

### 7.4 `.dockerignore`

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

Berkas `.env` dan `db.sqlite3` tidak ikut ke dalam image. Folder `staticfiles/` juga tidak dikirim karena akan dibuat ulang di dalam image oleh `collectstatic`. Dengan cara ini image tidak membawa kunci API maupun data lokal.

### 7.5 Praktik Baik yang Diterapkan

| Praktik | Penerapan | Manfaat |
|---|---|---|
| Layer caching | `requirements.txt` disalin sebelum kode | Build ulang lebih cepat saat hanya kode yang berubah |
| User non-root | `USER appuser` | Proses tidak berjalan sebagai root di dalam container |
| Rahasia tidak masuk image | `.env` ada di `.dockerignore`, kunci diberikan saat runtime | Kunci API tidak ikut terunggah ke Docker Hub |
| Daftar paket apt dibersihkan | `rm -rf /var/lib/apt/lists/*` | Menghindari berkas indeks paket yang tidak perlu |
| Healthcheck | Endpoint `/health` dipanggil berkala | Status container terbaca `healthy` atau `unhealthy` |
| Berkas statis dikumpulkan saat build | `collectstatic --noinput` | CSS dan JS siap disajikan WhiteNoise tanpa langkah manual |
| Log ke stdout | `--access-logfile -` | Log dapat dilihat dengan `docker compose logs` |

---

## 8. Publikasi ke Docker Hub

### 8.1 Image yang Dipublikasikan

| Item | Nilai |
|---|---|
| Repositori | https://hub.docker.com/r/najmuhammad67/ai-voice-chat |
| Tag | `v1` dan `latest` |
| Digest | `sha256:6a0642657053e6756b41804c56d4bdc28276274c81ba160c5d9dfef2f4379642` |
| Ukuran di disk lokal | 918 MB |
| Platform | `linux/amd64` |
| Kode sumber | https://github.com/najimuhammad67/ai-voice-chat |

Ukuran image cukup besar karena ffmpeg dan pustaka multimedia yang dibutuhkan untuk kompresi audio ikut terpasang. Kedua tag menunjuk ke image yang sama.

### 8.2 Langkah Build dan Push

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

Hasil build menunjukkan 129 berkas statis berhasil dikumpulkan dan image diberi nama `docker.io/najmuhammad67/ai-voice-chat:latest`. Push kedua tag selesai tanpa error.

### 8.3 Verifikasi Image di Docker Hub

Setelah push, image lokal dihapus lalu ditarik ulang dari Docker Hub untuk memastikan image yang tersimpan di registry benar-benar dapat dijalankan.

```powershell
docker compose down
docker rmi najmuhammad67/ai-voice-chat:v1 najmuhammad67/ai-voice-chat:latest
docker pull najmuhammad67/ai-voice-chat:v1
docker pull najmuhammad67/ai-voice-chat:latest
docker compose up -d --no-build
```

Hasilnya kedua tag berhasil ditarik, image ID sama dengan hasil build (`6a0642657053`), dan container kembali berstatus `Up (healthy)`.

---

## 9. Pengujian

### 9.1 Lingkungan Pengujian

- Windows 11 dengan Docker Desktop 29.8.2, container `linux/amd64`.
- Image `najmuhammad67/ai-voice-chat:v1` (918 MB) yang ditarik dari Docker Hub.
- Pengujian API memakai `curl.exe` di PowerShell.
- Pengujian antarmuka memakai Microsoft Edge headless dengan lebar 1440 x 1000 piksel dan 390 x 844 piksel.
- File uji transkripsi `contoh-audio.mp3` (30.816 byte) adalah hasil dari fitur Teks ke Suara aplikasi sendiri.

### 9.2 Hasil Pengujian Fungsional dan Deploy

| No | Skenario | Ekspektasi | Hasil |
|---|---|---|---|
| 1 | `docker compose build` | Image terbentuk dengan tag yang benar | Berhasil, 129 berkas statis dikumpulkan, image `najmuhammad67/ai-voice-chat:latest` dan `v1` berukuran 918 MB |
| 2 | Periksa isi image | `.env` dan `db.sqlite3` tidak ada | Lolos, kedua berkas tidak ditemukan, proses berjalan sebagai `appuser` UID 1000 |
| 3 | `docker compose up -d` | Container berjalan dan sehat | Status `Up (healthy)` |
| 4 | `GET /health` | Status aplikasi dan API terbaca | `app: ok`, `chat.configured: true`, `stt.configured: true`, `tts.engine: edge-tts` |
| 5 | `GET /` | Halaman utama tampil | HTTP 200 |
| 6 | `POST /api/chat` dengan pertanyaan singkat | Jawaban streaming berupa NDJSON | 43 baris `delta` diterima, jawaban selesai dengan baik |
| 7 | `POST /api/tts` dengan teks "Halo, ini tes suara dari aplikasi ai voice chat." | Berkas MP3 terbentuk | 30.816 byte, header `FF F3 64` (MP3) |
| 8 | `POST /api/transcribe` memakai berkas hasil TTS | Teks berhasil dikenali | Transkrip "Halo, ini tes suara dari aplikasi iFirstChat.", bahasa Indonesian, durasi 00:00:05, ukuran 0.03 MB, waktu proses 0.7 sampai 1.4 detik |
| 9 | Push ke Docker Hub | Tag `v1` dan `latest` terunggah | Berhasil, keduanya menunjuk digest `sha256:6a0642...9642` |
| 10 | Hapus image lokal lalu `docker pull` | Image dapat ditarik ulang | Berhasil, image ID `6a0642657053` sama dengan hasil build |
| 11 | Jalankan container dari image hasil pull | Container sehat dan UI dapat dibuka | `Up (healthy)`, `/health` terkonfigurasi, UI HTTP 200 |
| 12 | Uji antarmuka di browser | Ketiga tab berfungsi | Chat menjawab streaming, transkripsi menampilkan hasil, TTS menghasilkan audio 6 detik yang dapat diputar |

Catatan untuk nomor 8: Whisper menuliskan "ai voice chat" sebagai "iFirstChat" pada rekaman suara sintetis yang singkat. Hasil tersebut adalah keluaran asli model dan tetap dianggap berhasil karena isi kalimat dikenali dengan benar.

### 9.3 Pengujian Antarmuka

| Aspek | Hasil |
|---|---|
| Lebar desktop 1440 piksel | Sidebar, tab, dan panel tampil sesuai rancangan |
| Lebar mobile 390 piksel | Sidebar berubah menjadi drawer, tab tetap dapat dipilih, tidak ada scroll horizontal |
| Badge status | Berubah dari `CHECKING` menjadi `CONNECTED` setelah `/health` dijawab |
| Riwayat percakapan | Percakapan yang selesai muncul di sidebar dan tersimpan setelah halaman dimuat ulang |
| Tema | Tombol tema mengganti tampilan gelap dan terang, pilihan tersimpan di `localStorage` |

### 9.4 Kendala dan Solusi

1. **Permintaan chat pertama gagal karena DNS.** Sesaat setelah container dibuat, permintaan chat pertama menghasilkan pesan "Gagal terhubung ke API LLM: [Errno -2] Name or service not known". Setelah dicek, `api.groq.com` sudah dapat di-resolve dari dalam container (172.64.149.20) dan permintaan ulang berhasil. Hal ini terjadi karena jaringan container belum siap pada detik pertama. Untuk kondisi serupa di server, container cukup dijalankan ulang atau permintaan diulang.
2. **Penulisan JSON di PowerShell.** Perintah `curl.exe` dengan JSON yang ditulis langsung di argumen PowerShell terpotong tanda kutipnya sehingga server menjawab "Body harus JSON valid". Pengujian kemudian memakai berkas body (`--data-binary "@body.json"`) dan berjalan normal. Ini masalah cara pengujian, bukan masalah aplikasi.
3. **Ukuran image 918 MB.** Sebagian besar ukuran berasal dari ffmpeg dan dependensinya. Untuk kebutuhan tugas ini ukuran tersebut masih wajar. Jika ingin lebih kecil, ffmpeg dapat dipasang di tahap terpisah atau diganti build ffmpeg minimal.
4. **Daftar suara di antarmuka dan backend sedikit berbeda.** Antarmuka menampilkan pilihan `id-ID-Neural2-HD` dan `en-US-AriaNeural`, sedangkan `TTS_VOICES` di `core/providers.py` berisi `id-ID-GadisNeural`, `id-ID-ArdiNeural`, `en-US-JennyNeural`, dan `en-US-GuyNeural`. Jika memilih suara yang tidak ada di daftar server, permintaan tetap diproses dengan suara default. Daftar tersebut sebaiknya disamakan pada pengembangan berikutnya.
5. **Container dibuat ulang saat konfigurasi berubah.** Ketika `docker-compose.yml` diubah untuk menambahkan nama image, `docker compose up -d` otomatis membuat ulang container. Ini perilaku normal Compose dan tidak menghilangkan image yang sudah dibangun.

---

## 10. Cara Menjalankan

### 10.1 Prasyarat

- Docker Desktop sudah terpasang dan berjalan.
- Kunci API Groq gratis dari https://console.groq.com/keys.
- Untuk mode lokal tanpa Docker: Python 3.11 atau lebih baru dan ffmpeg.

### 10.2 Mengambil Kode dari GitHub

```powershell
git clone https://github.com/najimuhammad67/ai-voice-chat.git
cd ai-voice-chat
Copy-Item .env.example .env
```

Buka file `.env`, lalu isi `CHAT_API_KEY` dan `STT_API_KEY` dengan kunci Groq. Keduanya boleh memakai kunci yang sama. Ganti juga `SECRET_KEY` dengan string acak.

### 10.3 Menjalankan dengan Docker Compose (build dari kode sumber)

```powershell
docker compose up -d --build
docker compose ps
curl http://localhost:8000/health
```

Buka http://localhost:8000 di browser. Menghentikan container dengan `docker compose down`, dan melihat log dengan `docker compose logs -f app`.

### 10.4 Menjalankan Image dari Docker Hub

Jika ingin langsung memakai image yang sudah dipublikasikan:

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

File `.env` harus tersedia di komputer atau server yang menjalankan container karena kunci API tidak disimpan di dalam image. Jika aplikasi diakses dari komputer lain dalam jaringan yang sama, tambahkan IP komputer tersebut ke `ALLOWED_HOSTS`.

### 10.5 Mode Lokal Tanpa Docker

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
python manage.py runserver 8000
```

Pada mode ini ffmpeg harus terpasang di komputer dan tersedia di `PATH`.

---

## 11. Kesimpulan dan Saran

### 11.1 Kesimpulan

1. Aplikasi ai-voice-chat berhasil dibangun dengan Django 5.2 dan memiliki tiga fitur AI yang berjalan: chatbot streaming, transkripsi audio, dan text-to-speech.
2. Aplikasi dikemas menjadi satu image Docker berbasis `python:3.11-slim` yang sudah membawa ffmpeg, dependensi Python, berkas statis, dan Gunicorn. Container berjalan sebagai user non-root `appuser`.
3. Berkas rahasia seperti `.env` dan basis data lokal tidak ikut masuk ke image karena tercantum di `.dockerignore`. Kunci API diberikan saat container dijalankan.
4. Image berhasil dipublikasikan ke Docker Hub dengan tag `v1` dan `latest`. Image yang ditarik ulang dari Docker Hub memiliki digest yang sama dengan hasil build dan berjalan sehat.
5. Seluruh skenario pengujian utama berhasil: status healthcheck, halaman utama, streaming chat, transkripsi, pembuatan suara, push, pull bersih, dan tampilan desktop maupun mobile.

### 11.2 Saran Pengembangan

- Menyamakan daftar suara di antarmuka dengan `TTS_VOICES` di backend.
- Memakai multi-stage build atau ffmpeg minimal agar ukuran image lebih kecil.
- Menyimpan riwayat chat dan transkrip di server (SQLite atau PostgreSQL) agar dapat dibuka dari perangkat lain.
- Menambahkan ekspor transkrip ke `.srt` atau `.docx`.
- Menambahkan reverse proxy seperti Nginx atau Caddy untuk HTTPS di lingkungan produksi.
- Membuat alur CI/CD dengan GitHub Actions agar setiap push ke repositori otomatis membangun dan mengunggah image baru.
- Menambahkan build multi-arsitektur dengan `docker buildx` jika image akan dijalankan di server ARM.
- Menambahkan rate limit sederhana pada endpoint API agar kuota layanan AI lebih terkendali.

---

## 12. Lampiran

### 12.1 Struktur Proyek

```text
ai-voice-chat/
├── config/
│   ├── settings.py          # Pengaturan Django, WhiteNoise, pemuatan .env
│   ├── urls.py              # Routing 5 endpoint
│   ├── wsgi.py              # Titik masuk Gunicorn
│   └── asgi.py
├── core/
│   ├── views.py             # Handler halaman dan API
│   ├── providers.py         # Panggilan Groq dan edge-tts
│   ├── utils.py             # Validasi unggahan dan kompresi ffmpeg
│   ├── templates/core/
│   │   ├── base.html        # Kerangka halaman, header, sidebar
│   │   └── index.html       # Tiga tab fitur
│   └── static/
│       ├── css/app.css      # Tema dan komponen
│       └── js/app.js        # Interaksi frontend
├── docs/img/                # Tangkapan layar laporan
├── Dockerfile
├── docker-compose.yml
├── .dockerignore
├── .env.example
├── requirements.txt
├── manage.py
├── README.md
└── LAPORAN-AKHIR.md
```

### 12.2 Jumlah Baris Kode

| Berkas | Baris |
|---|---|
| `manage.py` | 19 |
| `config/settings.py` | 91 |
| `config/urls.py` | 12 |
| `config/wsgi.py` | 8 |
| `config/asgi.py` | 8 |
| `core/views.py` | 204 |
| `core/providers.py` | 175 |
| `core/utils.py` | 49 |
| `core/apps.py` | 7 |
| `core/templates/core/base.html` | 139 |
| `core/templates/core/index.html` | 163 |
| `core/static/js/app.js` | 685 |
| `core/static/css/app.css` | 1062 |
| `Dockerfile` | 30 |
| `docker-compose.yml` | 26 |
| `.dockerignore` | 10 |
| `requirements.txt` | 6 |
| `.env.example` | 43 |

Total berkas Python di `manage.py`, `config/`, dan `core/` adalah 573 baris.

### 12.3 Ringkasan Perintah

| Kebutuhan | Perintah |
|---|---|
| Clone repositori | `git clone https://github.com/najimuhammad67/ai-voice-chat.git` |
| Build image | `docker compose build` |
| Jalankan dengan Compose | `docker compose up -d --build` |
| Lihat status container | `docker compose ps` |
| Lihat log | `docker compose logs -f app` |
| Hentikan container | `docker compose down` |
| Tarik image dari Docker Hub | `docker pull najmuhammad67/ai-voice-chat:latest` |
| Push tag versi | `docker push najmuhammad67/ai-voice-chat:v1` |
| Cek kesehatan | `curl http://localhost:8000/health` |

### 12.4 Tautan

- Repositori GitHub: https://github.com/najimuhammad67/ai-voice-chat
- Profil GitHub: https://github.com/najimuhammad67
- Docker Hub: https://hub.docker.com/r/najmuhammad67/ai-voice-chat
- Groq Console: https://console.groq.com/keys
