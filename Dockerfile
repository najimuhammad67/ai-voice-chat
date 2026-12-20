# ================= ai-voice-chat — image produksi =================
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
