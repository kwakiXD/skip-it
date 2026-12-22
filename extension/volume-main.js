// Skip it! - ses kontrolü (sayfanın kendi dünyasında çalışır, "world": "MAIN").
// YouTube Music'in oynatıcı ve ses çubuğu nesnelerine ancak buradan erişilebilir.
// content.js ile window.postMessage üzerinden konuşur.

(() => {
  "use strict";

  const clamp = (n) => Math.max(1, Math.min(100, Math.round(n)));

  function getSlider() {
    return document.querySelector("ytmusic-player-bar #volume-slider") || document.querySelector("#volume-slider");
  }

  function getPlayer() {
    const p = document.getElementById("movie_player");
    return p && typeof p.setVolume === "function" ? p : null;
  }

  function getVideo() {
    return document.querySelector("video");
  }

  function readVolume() {
    const p = getPlayer();
    if (p && typeof p.getVolume === "function") {
      const v = Number(p.getVolume());
      if (isFinite(v)) return { volume: Math.round(v), via: "player" };
    }
    const s = getSlider();
    if (s && isFinite(Number(s.value))) return { volume: Math.round(Number(s.value)), via: "slider" };
    const vid = getVideo();
    if (vid && isFinite(vid.volume)) return { volume: Math.round(vid.volume * 100), via: "video" };
    return null;
  }

  function applyVolume(target) {
    const n = clamp(target);
    const used = [];

    // 1) YouTube Music'in kendi ses çubuğu: arayüz de güncellenir
    const s = getSlider();
    if (s) {
      try {
        s.value = n;
        s.dispatchEvent(new Event("immediate-value-change", { bubbles: true, composed: true }));
        s.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
        used.push("slider");
      } catch (e) {
        /* sıradakini dene */
      }
    }

    // 2) Oynatıcı API'si: ses gerçekten bu değere ayarlansın
    const p = getPlayer();
    if (p) {
      try {
        if (typeof p.isMuted === "function" && p.isMuted() && typeof p.unMute === "function") p.unMute();
        p.setVolume(n);
        used.push("player");
      } catch (e) {
        /* sıradakini dene */
      }
    }

    // 3) Gerçek ses çıkışını da eşitle: sessiz kalmış olabilir
    const vid = getVideo();
    if (vid) {
      try {
        if (!used.length) {
          vid.volume = n / 100; // son çare: oynatıcı nesnesi yoksa doğrudan video öğesi
          used.push("video");
        } else if (vid.volume === 0) {
          vid.volume = n / 100;
        }
        if (vid.muted) vid.muted = false;
      } catch (e) {
        /* yok say */
      }
    }
    return { n, used };
  }

  // ---- Sessiz kalma hatasına karşı otomatik onarım ----
  // Belirti: ses çubuğu bir değer gösterir ve sessizde değildir, ama gerçek ses (video) 0 ya da
  // sessizdedir. Elle yapılan çözüm "sesi bir yukarı, sonra geri" olduğu için aynısını uygular.
  // Kullanıcının bilerek yaptığı sessize alma (oynatıcı sessiz diyorsa) veya ses 0 ayarı dokunulmaz.
  const HEAL_AFTER = 1500; // sorun bu kadar süre sürerse müdahale et (geçici durumlarda karışma)
  const HEAL_GAP = 4000; // iki müdahale arasındaki en kısa süre
  let mismatchSince = 0;
  let lastHealAt = 0;
  let healFails = 0;
  let healPausedUntil = 0;

  function silentMismatch() {
    const p = getPlayer();
    const vid = getVideo();
    if (!p || !vid || typeof p.getVolume !== "function") return null;
    const vol = Math.round(Number(p.getVolume()));
    if (!isFinite(vol) || vol <= 0) return null; // ses zaten 0: kullanıcının tercihi
    if (typeof p.isMuted === "function" && p.isMuted()) return null; // bilerek sessize alınmış
    if (vid.muted || vid.volume === 0) return { vol };
    return null;
  }

  function healTick() {
    const now = Date.now();
    const m = silentMismatch();
    if (!m) {
      mismatchSince = 0;
      healFails = 0;
      return;
    }
    if (!mismatchSince) mismatchSince = now;
    if (now - mismatchSince < HEAL_AFTER) return;
    if (now < healPausedUntil || now - lastHealAt < HEAL_GAP) return;

    lastHealAt = now;
    const p = getPlayer();
    const vid = getVideo();
    const v = clamp(m.vol);
    const nudge = v >= 100 ? v - 1 : v + 1;
    try {
      vid.muted = false;
      p.setVolume(nudge);
      setTimeout(() => {
        try {
          p.setVolume(v);
          if (vid.volume === 0) vid.volume = v / 100;
          if (vid.muted) vid.muted = false;
        } catch (e) {
          /* yok say */
        }
      }, 60);
      console.log("[YTM Blocker] ses sessiz kalmıştı, onarıldı:", v);
    } catch (e) {
      /* yok say */
    }

    // Düzelmiyorsa tekrar tekrar uğraşma
    setTimeout(() => {
      if (silentMismatch()) {
        healFails++;
        if (healFails >= 3) {
          healPausedUntil = Date.now() + 30000;
          healFails = 0;
        }
      } else {
        healFails = 0;
      }
    }, 500);
  }

  setInterval(healTick, 500);

  function reply(id, payload) {
    window.postMessage(Object.assign({ __skipit: "res", id }, payload), "*");
  }

  window.addEventListener("message", (e) => {
    const d = e.data;
    if (e.source !== window || !d || d.__skipit !== "req" || typeof d.id !== "string") return;

    if (d.type === "get") {
      const r = readVolume();
      reply(d.id, r ? { ok: true, volume: r.volume, via: r.via } : { ok: false, error: "ses bulunamadı" });
    } else if (d.type === "set") {
      const v = Number(d.volume);
      if (!isFinite(v)) {
        reply(d.id, { ok: false, error: "geçersiz değer" });
        return;
      }
      const { used } = applyVolume(v);
      if (!used.length) {
        reply(d.id, { ok: false, error: "ses ayarlanamadı" });
        return;
      }
      // Arayüz güncellemeleri asenkron olabilir; kısa süre sonra gerçek değeri geri oku
      setTimeout(() => {
        const r = readVolume();
        reply(d.id, { ok: true, volume: r ? r.volume : clamp(v), via: used.join("+") });
      }, 80);
    }
  });
})();
