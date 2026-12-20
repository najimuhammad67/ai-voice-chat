/* ============================================================
   ai-voice-chat — interaktivitas frontend (vanilla JS)
   Fitur: sidebar riwayat (localStorage + search), ganti tab,
   tema gelap, cek /health (berkala), chat streaming + markdown,
   dropzone transkripsi, text-to-speech, toast.
   ============================================================ */
(function () {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);

  /* ------------------------------ Util ------------------------------ */
  function toast(pesan, tipe = "info") {
    const root = $("#toast-root");
    if (!root) return;
    const el = document.createElement("div");
    // CSS memakai kelas .ok / .err — petakan tipe lama ke kelas baru
    const kelas = tipe === "success" ? "ok" : tipe === "error" || tipe === "warning" ? "err" : "";
    el.className = "toast" + (kelas ? " " + kelas : "");
    el.textContent = pesan;
    root.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity .25s";
      setTimeout(() => el.remove(), 300);
    }, 3800);
  }

  function setBtnLoading(btn, teks) {
    if (!btn.dataset.html) btn.dataset.html = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span>' + teks;
  }

  function resetBtn(btn, teks) {
    btn.disabled = false;
    btn.innerHTML = teks || btn.dataset.html || "";
  }

  function unduh(nama, isi) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([isi], { type: "text/plain;charset=utf-8" }));
    a.download = nama;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  /* =================================================================
     SIDEBAR — buka/tutup (desktop: kolom · mobile: drawer + backdrop)
     ================================================================= */
  const sidebarToggle = $("#sidebar-toggle");
  const sidebarClose = $("#sidebar-close");
  const sidebarBackdrop = $("#sidebar-backdrop");
  const mqMobile = window.matchMedia("(max-width: 767px)");

  function setSidebar(buka, simpan = true) {
    document.body.classList.toggle("sidebar-open", buka);
    if (simpan) localStorage.setItem("avc-sidebar", buka ? "1" : "0");
    // Fokus ke chat saat drawer ditutup agar tidak ada fokus tersembunyi
    if (!buka && mqMobile.matches) $("#sidebar-toggle")?.focus();
  }

  // State awal: preferensi tersimpan, else terbuka di desktop / tertutup di mobile
  (function initSidebar() {
    const pref = localStorage.getItem("avc-sidebar");
    const awal = pref !== null ? pref === "1" : !mqMobile.matches;
    setSidebar(awal, false);
  })();

  sidebarToggle?.addEventListener("click", () => {
    setSidebar(!document.body.classList.contains("sidebar-open"));
  });
  sidebarClose?.addEventListener("click", () => setSidebar(false));
  sidebarBackdrop?.addEventListener("click", () => setSidebar(false));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && document.body.classList.contains("sidebar-open")) setSidebar(false);
  });
  // Jika user melebar/kecilkan jendola melewati breakpoint, tutup drawer di mobile
  mqMobile.addEventListener("change", (e) => {
    if (e.matches) setSidebar(false, false);
    else setSidebar(true, false);
  });

  /* =================================================================
     RIWAYAT CHAT — localStorage (tanpa grouping tanggal)
     ================================================================= */
  const CHATS_KEY = "avc-chats";
  const historyList = $("#history-list");
  const chatSearch = $("#chat-search");

  function muatChats() {
    try {
      const data = JSON.parse(localStorage.getItem(CHATS_KEY));
      return Array.isArray(data) ? data : [];
    } catch (e) {
      return [];
    }
  }

  let chats = muatChats();          // [{id, title, messages:[{role,content}], createdAt}]
  let currentId = null;             // sesi yang sedang tampil

  function simpanChats() {
    try {
      localStorage.setItem(CHATS_KEY, JSON.stringify(chats));
    } catch (e) {
      toast("Penyimpanan penuh — riwayat lama dibuang", "warning");
      chats = chats.slice(0, 20);
      try { localStorage.setItem(CHATS_KEY, JSON.stringify(chats)); } catch (e2) { /* abaikan */ }
    }
    renderHistory();
  }

  function renderHistory() {
    if (!historyList) return;
    const q = (chatSearch?.value || "").trim().toLowerCase();

    // Filter: judul ATAU isi pesan mengandung kata kunci
    const hasil = chats.filter((c) => {
      if (!q) return true;
      if (c.title.toLowerCase().includes(q)) return true;
      return c.messages.some((m) => (m.content || "").toLowerCase().includes(q));
    });

    historyList.innerHTML = "";

    if (!hasil.length) {
      const p = document.createElement("p");
      p.className = "history-empty";
      p.textContent = chats.length ? "Tidak ada yang cocok" : "Belum ada percakapan";
      historyList.appendChild(p);
      return;
    }

    hasil.forEach((c) => {
      const item = document.createElement("div");
      item.className = "history-item" + (c.id === currentId ? " is-active" : "");
      item.setAttribute("role", "listitem");

      const open = document.createElement("button");
      open.type = "button";
      open.className = "history-open";
      open.innerHTML =
        '<svg class="icon"><use href="#i-chat"/></svg><span class="history-title"></span>';
      open.querySelector(".history-title").textContent = c.title;
      open.title = c.title;
      open.addEventListener("click", () => bukaSesi(c.id));

      const del = document.createElement("button");
      del.type = "button";
      del.className = "history-del";
      del.title = "Hapus percakapan";
      del.setAttribute("aria-label", "Hapus percakapan: " + c.title);
      del.innerHTML = '<svg class="icon"><use href="#i-trash"/></svg>';
      del.addEventListener("click", (e) => {
        e.stopPropagation();
        hapusSesi(c.id);
      });

      item.appendChild(open);
      item.appendChild(del);
      historyList.appendChild(item);
    });
  }

  function buatSesiBaru() {
    // Simpan sesi lama dulu (kalau ada isi)
    if (riwayat.length) simpanSesi();
    currentId = null;
    riwayat = [];
    kosongkanChat();
    setSidebar(false);
    chatInput?.focus();
  }

  function bukaSesi(id) {
    const c = chats.find((x) => x.id === id);
    if (!c) return;
    if (sedangKirim && controller) controller.abort();

    currentId = id;
    riwayat = c.messages.map((m) => ({ ...m }));
    kosongkanChat();

    riwayat.forEach((m) => {
      const body = tambahBubble(m.role, "");
      if (m.role === "user") body.textContent = m.content;
      else renderMarkdown(body, m.content);
    });

    renderHistory();
    setSidebar(false);
    chatMsgs.scrollTop = chatMsgs.scrollHeight;
  }

  function hapusSesi(id) {
    chats = chats.filter((c) => c.id !== id);
    if (currentId === id) {
      currentId = null;
      // Tampilan tetap, tapi tidak lagi terikat ke record yang dihapus
    }
    simpanChats();
    toast("Percakapan dihapus", "info");
  }

  // Simpan/update sesi aktif ke daftar (judul = 40 char pertama pesan user)
  function simpanSesi() {
    if (!riwayat.length) return;
    const pertama = riwayat.find((m) => m.role === "user");
    const title = ((pertama?.content || "Percakapan").trim().slice(0, 40)) || "Percakapan";
    const payload = { title, messages: riwayat.map((m) => ({ ...m })) };

    const idx = chats.findIndex((c) => c.id === currentId);
    if (idx >= 0) {
      chats[idx] = { ...chats[idx], ...payload, createdAt: Date.now() };
      // pindahkan ke atas daftar (terbaru dulu)
      const [aktif] = chats.splice(idx, 1);
      chats.unshift(aktif);
    } else {
      currentId = "c-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      chats.unshift({ id: currentId, createdAt: Date.now(), ...payload });
      if (chats.length > 100) chats = chats.slice(0, 100);
    }
    simpanChats();
  }

  chatSearch?.addEventListener("input", renderHistory);
  $("#new-chat")?.addEventListener("click", buatSesiBaru);

  /* =================================================================
     MARKDOWN MINI — escape dulu (anti-XSS) lalu render ringan
     ================================================================= */
  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function renderMarkdown(el, src) {
    src = src || "";

    // 1. Angkat code block ```…``` ke placeholder (di-escape saat balik)
    const blocks = [];
    let teks = src.replace(/```[a-zA-Z]*\n?([\s\S]*?)```/g, (m, isi) => {
      blocks.push(isi.replace(/\n$/, ""));
      return "\u0000BLOCK" + (blocks.length - 1) + "\u0000";
    });

    // 2. Escape SELURUHH teks — konten user tidak pernah jadi HTML mentah
    teks = escapeHtml(teks);

    // 3. Inline formatting
    teks = teks
      .replace(/`([^`\n]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/__([^_]+)__/g, "<strong>$1</strong>")
      .replace(/(^|[\s(])\*([^*\n]+)\*/g, "$1<em>$2</em>")
      .replace(/~~([^~\n]+)~~/g, "<del>$1</del>")
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

    // 4. Heading & rule
    teks = teks
      .replace(/^### (.+)$/gm, "<h3>$1</h3>")
      .replace(/^## (.+)$/gm, "<h2>$1</h2>")
      .replace(/^# (.+)$/gm, "<h1>$1</h1>")
      .replace(/^(-{3,}|\*{3,})$/gm, "<hr>");

    // 5. List (titik/strip/nomor) — per blok baris berurutan
    teks = teks.replace(/(?:^|\n)((?:[-*] .*(?:\n|$))+)/g, (m, blok) => {
      const items = blok.trim().split("\n")
        .map((l) => "<li>" + l.replace(/^[-*] /, "") + "</li>").join("");
      return "\n<ul>" + items + "</ul>";
    });
    teks = teks.replace(/(?:^|\n)((?:\d+\. .*(?:\n|$))+)/g, (m, blok) => {
      const items = blok.trim().split("\n")
        .map((l) => "<li>" + l.replace(/^\d+\. /, "") + "</li>").join("");
      return "\n<ol>" + items + "</ol>";
    });

    // 6. Blockquote
    teks = teks.replace(/(?:^|\n)((?:&gt; .*(?:\n|$))+)/g, (m, blok) => {
      const isi = blok.trim().split("\n")
        .map((l) => l.replace(/^&gt; ?/, "")).join("<br>");
      return "\n<blockquote>" + isi + "</blockquote>";
    });

    // 7. Sisanya = paragraf (baris kosong = pemisah)
    const keluar = [];
    let para = [];
    const flush = () => {
      if (para.length) { keluar.push("<p>" + para.join("<br>") + "</p>"); para = []; }
    };
    teks.split("\n").forEach((baris) => {
      const t = baris.trim();
      if (!t) { flush(); return; }
      if (/^<(h\d|ul|ol|blockquote|hr|pre)/.test(t)) { flush(); keluar.push(t); return; }
      para.push(t);
    });
    flush();

    // 8. Kembalikan code block (escape kontennya)
    let html = keluar.join("\n");
    html = html.replace(/\u0000BLOCK(\d+)\u0000/g, (m, i) =>
      "<pre><code>" + escapeHtml(blocks[+i]) + "</code></pre>");

    el.innerHTML = html;
  }

  /* --------------------------- Ganti tab ---------------------------- */
  document.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((b) => {
        b.classList.remove("is-active");
        b.setAttribute("aria-selected", "false");
      });
      btn.classList.add("is-active");
      btn.setAttribute("aria-selected", "true");
      document.querySelectorAll(".panel").forEach((p) => { p.hidden = true; });
      const panel = $("#panel-" + btn.dataset.tab);
      if (panel) panel.hidden = false;
    });
  });

  /* --------------------------- Tema gelap --------------------------- */
  const themeBtn = $("#theme-toggle");
  const themeIcon = $("#theme-icon");
  function syncTheme() {
    if (!themeIcon) return;
    const gelap = document.documentElement.classList.contains("dark");
    themeIcon.querySelector("use")?.setAttribute("href", gelap ? "#i-moon" : "#i-sun");
  }
  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      const gelap = document.documentElement.classList.toggle("dark");
      document.documentElement.classList.toggle("light", !gelap);
      localStorage.setItem("theme", gelap ? "dark" : "light");
      syncTheme();
    });
    syncTheme();
  }

  /* ------------------------- Status API (/health) ------------------- */
  const badge = $("#health-badge");
  const badgeText = $("#health-text");

  function setBadge(status, teks, judul) {
    if (!badge || !badgeText) return;
    badge.className = "status-pill" + (status ? " " + status : "");
    badgeText.textContent = teks;
    badge.title = judul || "";
  }

  async function cekHealth() {
    if (!badge) return;
    try {
      const r = await fetch("/health", { cache: "no-store" });
      const d = await r.json();
      if (d.chat?.configured && d.stt?.configured) {
        setBadge("ok", "CONNECTED", `chat: ${d.chat.model}\nstt: ${d.stt.model}\ntts: ${d.tts.engine}`);
      } else {
        setBadge("err", "NO KEY", "Isi CHAT_API_KEY & STT_API_KEY di file .env lalu jalankan ulang container.");
      }
    } catch (e) {
      setBadge("err", "OFFLINE", String(e));
    }
  }

  cekHealth();
  setInterval(cekHealth, 60000);                          // re-check tiap 60 detik
  document.addEventListener("visibilitychange", () => {   // saat tab kembali aktif
    if (!document.hidden) cekHealth();
  });

  /* ============================== CHAT ============================== */
  const chatForm = $("#chat-form");
  const chatInput = $("#chat-input");
  const chatMsgs = $("#chat-messages");
  const chatSend = $("#chat-send");
  const chatStop = $("#chat-stop");
  const chatClear = $("#chat-clear");
  const chatEmptyTpl = $("#chat-empty") ? $("#chat-empty").cloneNode(true) : null;

  let riwayat = [];
  let controller = null;
  let sedangKirim = false;

  function kosongkanChat() {
    chatMsgs.innerHTML = "";
    if (chatEmptyTpl) chatMsgs.appendChild(chatEmptyTpl.cloneNode(true));
  }

  function autoGrow() {
    chatInput.style.height = "auto";
    chatInput.style.height = Math.min(chatInput.scrollHeight, 150) + "px";
  }
  chatInput.addEventListener("input", autoGrow);
  chatInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      chatForm.requestSubmit();
    }
  });

  // Bubble: user = pill kanan (plain), AI = teks kaya rata kiri
  function tambahBubble(peran, teks) {
    const kosong = $("#chat-empty");
    if (kosong) kosong.remove();

    const row = document.createElement("div");
    row.className = "msg " + peran;

    if (peran === "user") {
      const bubble = document.createElement("div");
      bubble.className = "msg-bubble";
      bubble.textContent = teks || "";
      row.appendChild(bubble);
      chatMsgs.appendChild(row);
      chatMsgs.scrollTop = chatMsgs.scrollHeight;
      return bubble;
    }

    const body = document.createElement("div");
    body.className = "msg-body";
    row.appendChild(body);
    chatMsgs.appendChild(row);
    chatMsgs.scrollTop = chatMsgs.scrollHeight;
    return body;
  }

  async function kirimPesan(teks) {
    teks = (teks || "").trim();
    if (sedangKirim || !teks) return;

    sedangKirim = true;
    chatSend.disabled = true;
    chatStop.classList.remove("is-hidden");

    tambahBubble("user", teks);
    riwayat.push({ role: "user", content: teks });

    const body = tambahBubble("assistant", "");
    const typing = document.createElement("div");
    typing.className = "typing";
    typing.innerHTML = "<span></span><span></span><span></span>";
    body.appendChild(typing);

    let isi = "";                 // teks mentah jawaban (untuk markdown + riwayat)
    controller = new AbortController();
    try {
      const r = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: riwayat }),
        signal: controller.signal,
      });

      if (!r.ok || !r.body) {
        let detail = "HTTP " + r.status;
        try { detail = (await r.json()).detail || detail; } catch (e) { /* abaikan */ }
        throw new Error(detail);
      }

      const reader = r.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let adaIsi = false;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let idx;
        while ((idx = buffer.indexOf("\n")) >= 0) {
          const baris = buffer.slice(0, idx).trim();
          buffer = buffer.slice(idx + 1);
          if (!baris) continue;

          let obj;
          try { obj = JSON.parse(baris); } catch (e) { continue; }

          if (obj.error) throw new Error(obj.error);
          if (obj.delta) {
            isi += obj.delta;
            if (!adaIsi) { adaIsi = true; }
            renderMarkdown(body, isi);
            chatMsgs.scrollTop = chatMsgs.scrollHeight;
          }
        }
      }

      if (!adaIsi) {
        body.textContent = "Tidak ada jawaban dari model.";
        isi = body.textContent;
      }
      riwayat.push({ role: "assistant", content: isi });
      simpanSesi();               // auto-save ke riwayat setelah balasan selesai
    } catch (err) {
      if (err.name === "AbortError") {
        if (!isi) {
          body.textContent = "…dihentikan";
          isi = body.textContent;
        } else {
          renderMarkdown(body, isi);
        }
        riwayat.push({ role: "assistant", content: isi || "…" });
        simpanSesi();
        toast("Streaming dihentikan", "info");
      } else {
        body.parentElement.classList.add("is-error");
        body.textContent = "⚠ " + err.message;
        riwayat.pop(); // buang pesan user agar bisa dikirim ulang
        toast(err.message, "error");
      }
    } finally {
      sedangKirim = false;
      controller = null;
      chatSend.disabled = false;
      chatStop.classList.add("is-hidden");
      chatInput.focus();
    }
  }

  chatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const teks = chatInput.value;
    if (!sedangKirim) {
      chatInput.value = "";
      autoGrow();
    }
    kirimPesan(teks);
  });

  chatStop.addEventListener("click", () => { if (controller) controller.abort(); });

  chatClear.addEventListener("click", () => {
    if (sedangKirim && controller) controller.abort();
    if (riwayat.length) simpanSesi();   // simpan dulu sebelum dibersihkan
    currentId = null;
    riwayat = [];
    kosongkanChat();
    toast("Percakapan dibersihkan — tersimpan di riwayat", "info");
  });

  // Delegation: starter prompt (aman setelah empty-state di-clone ulang)
  chatMsgs.addEventListener("click", (e) => {
    const starter = e.target.closest(".starter");
    if (starter) kirimPesan(starter.textContent);
  });

  renderHistory();   // render riwayat tersimpan saat load

  /* =========================== TRANSCRIBE =========================== */
  const trForm = $("#transcribe-form");
  const trBtn = $("#transcribe-submit");
  const trResult = $("#transcribe-result");
  const fileInput = $("#file-input");
  const dropzone = $("#dropzone");
  const fileInfo = $("#file-info");
  let transkripTersimpan = "";

  function tampilkanFile(file) {
    if (!file) {
      dropzone.classList.remove("has-file");
      fileInfo.textContent = "";
      return;
    }
    const mb = (file.size / (1024 * 1024)).toFixed(2);
    dropzone.classList.add("has-file");
    fileInfo.textContent = `FILE: ${file.name.toUpperCase()} · ${mb} MB`;
  }

  $("#browse-btn").addEventListener("click", (e) => {
    e.stopPropagation();
    fileInput.click();
  });
  dropzone.addEventListener("click", (e) => {
    if (e.target.closest("#browse-btn")) return;
    fileInput.click();
  });
  fileInput.addEventListener("change", () => tampilkanFile(fileInput.files[0]));

  ["dragenter", "dragover"].forEach ((ev) =>
    dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.add("dragover"); }));
  ["dragleave", "drop"].forEach((ev) =>
    dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.remove("dragover"); }));
  dropzone.addEventListener("drop", (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    const dt = new DataTransfer();
    dt.items.add(file);
    fileInput.files = dt.files;
    tampilkanFile(file);
  });

  trForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!fileInput.files[0]) {
      toast("Pilih file audio dulu", "warning");
      return;
    }

    setBtnLoading(trBtn, "Mengirim…");
    trResult.hidden = true;
    try {
      const r = await fetch("/api/transcribe", { method: "POST", body: new FormData(trForm) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.detail || "HTTP " + r.status);

      transkripTersimpan = d.transkrip;
      $("#transcribe-text").textContent = d.transkrip;
      $("#transcribe-meta").innerHTML =
        `LANG <b>${d.bahasa}</b>` +
        ` · DUR <b>${d.durasi}</b>` +
        ` · TIME <b>${d.waktu_proses_detik}s</b>` +
        ` · SIZE <b>${d.ukuran_mb}MB</b>`;
      trResult.hidden = false;
      toast("Transkripsi selesai", "success");
    } catch (err) {
      toast(err.message, "error");
    } finally {
      resetBtn(trBtn);
    }
  });

  $("#copy-transcript").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(transkripTersimpan);
      toast("Disalin ke papan klip", "success");
    } catch (e) {
      toast("Gagal menyalin", "error");
    }
  });

  $("#download-transcript").addEventListener("click", () => {
    if (transkripTersimpan) unduh("transkrip.txt", transkripTersimpan);
  });

  /* ============================== TTS =============================== */
  const ttsForm = $("#tts-form");
  const ttsBtn = $("#tts-submit");
  const ttsText = $("#tts-text");

  ttsText.addEventListener("input", () => {
    $("#tts-count").textContent = String(ttsText.value.length);
  });

  ttsForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const teks = ttsText.value.trim();
    if (!teks) {
      toast("Tulis teks dulu", "warning");
      return;
    }

    setBtnLoading(ttsBtn, "Membuat suara…");
    $("#tts-result").hidden = true;
    try {
      const r = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: teks, voice: $("#tts-voice").value }),
      });
      if (!r.ok) {
        let detail = "HTTP " + r.status;
        try { detail = (await r.json()).detail || detail; } catch (e2) { /* abaikan */ }
        throw new Error(detail);
      }

      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const audio = $("#tts-audio");
      if (audio.dataset.url) URL.revokeObjectURL(audio.dataset.url);
      audio.src = url;
      audio.dataset.url = url;

      $("#tts-download").href = url;
      $("#tts-result").hidden = false;
      toast("Suara berhasil dibuat", "success");
    } catch (err) {
      toast(err.message, "error");
    } finally {
      resetBtn(ttsBtn);
    }
  });
})();
