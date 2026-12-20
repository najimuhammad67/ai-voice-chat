"""Routing utama: halaman UI + 3 endpoint API skill."""
from django.urls import path

from core import views

urlpatterns = [
    path("", views.index, name="index"),
    path("health", views.health, name="health"),
    path("api/chat", views.api_chat, name="api_chat"),
    path("api/transcribe", views.api_transcribe, name="api_transcribe"),
    path("api/tts", views.api_tts, name="api_tts"),
]
