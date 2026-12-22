// Skip it! - YT Music Artist Blocker - content script
// Çalan şarkının sanatçısı kara listedeyse otomatik olarak sonraki şarkıya geçer.

(() => {
  "use strict";

  const STORAGE_KEY = "blockedArtists";
  const ENABLED_KEY = "enabled";
  const LANG_KEY = "lang";
  const ALLOW_KEY = "allowManual"; // elle seçilen şarkıyı atlama (varsayılan: açık)
  const MANUAL_WINDOW = 6000; // tıklamadan sonra şarkının gelmesi için tanınan süre (ms)
  const LOG = "[YTM Blocker]";

  const CONFIRM_DELAY = 40; // engelli şarkıyı görünce basmadan önce çok kısa doğrulama (ms)
  const SKIP_TIMEOUT = 8000; // atlamadan sonra şarkı değişmezse yeniden denemeden önce bekleme (ms)

  let blocked = []; // normalize edilmiş isimler
  let enabled = true;
  let lastLoggedKey = "";
  let skipState = null; // { key, at } -> son atlanan şarkı, bilgisi değişene kadar bekle
  let confirmTimer = null;
  let allowManual = true;
  let pick = null; // { at, keyAtClick } -> kullanıcının son elle seçimi
  let allowedKey = ""; // elle seçildiği için atlanmayacak şarkı

  console.log(LOG, "yüklendi");

  // Türkçe karakterleri ve büyük/küçük harf farkını yok sayan normalizasyon
  function normalize(str) {
    return (str || "")
      .toLocaleLowerCase("tr")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/ı/g, "i")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  }

  // Seçilen dili uygula; kayıtlı seçim yoksa tarayıcı dilini kullan
  function applyLang(code) {
    const I = globalThis.SkipI18n;
    if (!I) return;
    I.setLang(I.hasLang(code) ? code : I.detect());
  }

  function setBlocked(list) {
    blocked = (Array.isArray(list) ? list : []).map(normalize).filter(Boolean);
  }

  function loadSettings() {
    chrome.storage.sync.get([STORAGE_KEY, ENABLED_KEY, LANG_KEY, ALLOW_KEY], (res) => {
      applyLang(res[LANG_KEY]);
      setBlocked(res[STORAGE_KEY]);
      enabled = res[ENABLED_KEY] !== false;
      allowManual = res[ALLOW_KEY] !== false;
      console.log(LOG, "ayarlar okundu. Engelli:", blocked, "Açık:", enabled);
      check();
    });
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") return;
    if (changes[STORAGE_KEY]) setBlocked(changes[STORAGE_KEY].newValue);
    if (changes[ENABLED_KEY]) enabled = changes[ENABLED_KEY].newValue !== false;
    if (changes[LANG_KEY]) applyLang(changes[LANG_KEY].newValue);
    if (changes[ALLOW_KEY]) allowManual = changes[ALLOW_KEY].newValue !== false;
    console.log(LOG, "ayarlar güncellendi. Engelli:", blocked, "Açık:", enabled);
    check();
  });

  // Çalan şarkının başlığını ve sanatçı metinlerini oku.
  // Önce oynatıcı çubuğuna bakılır; medya oturumu yalnızca çubuk boşsa yedek olarak kullanılır.
  // (İkisini karıştırmak, biri eski bilgide kalınca yanlış şarkıyı atlatır.)
  function readTrack() {
    const sources = [];
    let title = "";

    const bar = document.querySelector("ytmusic-player-bar");
    if (bar) {
      const titleEl = bar.querySelector(".title");
      if (titleEl) title = (titleEl.textContent || "").trim();

      const bylineEl = bar.querySelector(".byline");
      if (bylineEl) {
        bylineEl.querySelectorAll('a[href*="channel/"]').forEach((a) => {
          sources.push(a.textContent || "");
        });
        sources.push((bylineEl.textContent || "").split("•")[0]);
        const t = bylineEl.getAttribute("title");
        if (t) sources.push(t.split("•")[0]);
      }
    }

    const cleaned = sources.map((s) => s.trim()).filter(Boolean);
    if (cleaned.length) return { title: title.trim(), sources: cleaned };

    try {
      const md = navigator.mediaSession && navigator.mediaSession.metadata;
      if (md) {
        return {
          title: (title || md.title || "").trim(),
          sources: md.artist ? [String(md.artist).trim()] : [],
        };
      }
    } catch (e) {
      /* yok say */
    }
    return { title: title.trim(), sources: [] };
  }

  const SPLIT_RE = /,|&|\bve\b|\band\b|\bx\b|\bft\.?\b|\bfeat\.?\b/i;

  function candidatesFrom(sources) {
    const out = new Set();
    sources.forEach((s) => {
      out.add(normalize(s));
      s.split(SPLIT_RE).forEach((p) => out.add(normalize(p)));
    });
    out.delete("");
    return Array.from(out);
  }

  // Şu an çalan şarkıyı değerlendir
  function evaluate() {
    const track = readTrack();
    if (!track.title && !track.sources.length) return null;
    const cands = candidatesFrom(track.sources);
    const hit = blocked.find((b) => cands.includes(b));
    const key = track.title + "|" + (track.sources[0] || "");
    return { track, cands, hit, key };
  }

  // ---- Elle seçilen şarkı ----
  // Kullanıcı bir şarkı satırına / çal düğmesine / sıradaki bir şarkıya kendisi tıklarsa
  // (güvenilir, yani gerçek bir tıklama), kısa süre içinde başlayan şarkı atlanmaz.
  // "Sonraki / önceki" düğmeleri, medya tuşları ve otomatik geçişler elle seçim sayılmaz.
  const PICK_SEL = [
    "ytmusic-responsive-list-item-renderer",
    "ytmusic-two-row-item-renderer",
    "ytmusic-player-queue-item",
    "ytmusic-playlist-panel-video-renderer",
    "ytmusic-list-item-renderer",
    "ytmusic-play-button-renderer",
    "ytmusic-card-shelf-renderer",
    'a[href*="watch?v="]',
    'a[href*="list="]',
  ].join(",");

  function pathHas(e, test) {
    const path = typeof e.composedPath === "function" ? e.composedPath() : [];
    return path.some((el) => el && el.nodeType === 1 && test(el));
  }

  function onUserAction(e) {
    if (!e.isTrusted) return; // eklentinin kendi tıklaması (btn.click()) sayılmaz
    if (pathHas(e, (el) => el.tagName === "YTMUSIC-PLAYER-BAR")) {
      pick = null; // oynatıcı çubuğu (sonraki/önceki vb.): bu bir şarkı seçimi değil
      return;
    }
    if (pathHas(e, (el) => typeof el.matches === "function" && el.matches(PICK_SEL))) {
      const cur = evaluate();
      pick = { at: Date.now(), keyAtClick: cur ? cur.key : "" };
      check();
    }
  }

  // Engelli sayılıp sayılmayacağına karar verir; elle seçilmişse izin verir ve hatırlar
  function effectiveHit(cur) {
    if (!cur.hit) return false;
    if (!allowManual) return true;
    if (cur.key === allowedKey) return false;
    if (pick && Date.now() - pick.at < MANUAL_WINDOW && cur.key !== pick.keyAtClick) {
      allowedKey = cur.key;
      console.log(LOG, "elle seçildi, atlanmıyor:", cur.track.title);
      return false;
    }
    return true;
  }

  function showToast(text) {
    try {
      const el = document.createElement("div");
      el.textContent = text;
      el.style.cssText =
        "position:fixed;left:16px;bottom:90px;z-index:2147483647;" +
        "background:#212121;color:#fff;padding:10px 14px;border-radius:8px;" +
        "font:13px system-ui,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.5);" +
        "opacity:.95;pointer-events:none;";
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 2500);
    } catch (e) {
      /* yok say */
    }
  }

  function skipTrack() {
    const selectors = [
      "ytmusic-player-bar .next-button",
      "ytmusic-player-bar tp-yt-paper-icon-button.next-button",
      'ytmusic-player-bar [aria-label="Sonraki"]',
      'ytmusic-player-bar [aria-label="Next"]',
    ];
    for (const sel of selectors) {
      const btn = document.querySelector(sel);
      if (btn) {
        btn.click();
        return "buton";
      }
    }
    // Yedek: videoyu sona sar, sıradaki şarkıya kendisi geçer
    const video = document.querySelector("video");
    if (video && isFinite(video.duration) && video.duration > 0) {
      video.currentTime = video.duration;
      return "sona-sar";
    }
    return null;
  }

  function cancelConfirm() {
    if (confirmTimer) {
      clearTimeout(confirmTimer);
      confirmTimer = null;
    }
  }

  function check() {
    if (!enabled) {
      cancelConfirm();
      return;
    }
    const cur = evaluate();
    if (!cur) return;

    if (cur.key !== lastLoggedKey) {
      lastLoggedKey = cur.key;
      console.log(
        LOG,
        "şarkı:", cur.track.title,
        "| sanatçı adayları:", cur.cands,
        cur.hit ? "→ ENGELLİ" : "→ izin var"
      );
    }

    // Az önce atladık: oynatıcı bilgisi değişene kadar (yeni şarkı gelene kadar) tekrar basma
    if (skipState) {
      if (cur.key === skipState.key && Date.now() - skipState.at < SKIP_TIMEOUT) return;
      skipState = null;
    }

    if (!effectiveHit(cur)) {
      cancelConfirm();
      return;
    }

    if (confirmTimer) return; // zaten onay bekleniyor

    // Başlık/sanatçı yarım güncellenmiş olabilir; çok kısa bekleyip hâlâ aynı şarkıysa hemen geç
    const wantedKey = cur.key;
    confirmTimer = setTimeout(() => {
      confirmTimer = null;
      if (!enabled) return;
      const again = evaluate();
      if (!again || again.key !== wantedKey || !effectiveHit(again)) return;

      const how = skipTrack();
      skipState = { key: wantedKey, at: Date.now() };
      console.log(LOG, "atlanıyor (" + how + "):", again.track.title);
      if (how) {
        const name = again.track.sources[0] || again.track.title;
        showToast(globalThis.SkipI18n ? globalThis.SkipI18n.t("toastSkipped", { name }) : "⏭ Skip it! · " + name);
      }
    }, CONFIRM_DELAY);
  }

  function startObserver() {
    const bar = document.querySelector("ytmusic-player-bar");
    if (!bar) {
      setTimeout(startObserver, 1000);
      return;
    }
    const observer = new MutationObserver(() => check()); // değişiklik anında kontrol et
    observer.observe(bar, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
    });
    check();
  }

  // Sayfa dünyasındaki volume-main.js ile konuşur (YouTube Music'in oynatıcısına oradan erişilir)
  function askMainWorld(type, extra) {
    return new Promise((resolve) => {
      const id = Math.random().toString(36).slice(2);
      let timer = null;
      const onMsg = (e) => {
        const d = e.data;
        if (e.source !== window || !d || d.__skipit !== "res" || d.id !== id) return;
        done(d);
      };
      function done(val) {
        clearTimeout(timer);
        window.removeEventListener("message", onMsg);
        resolve(val);
      }
      timer = setTimeout(() => done({ ok: false, error: "zaman aşımı" }), 1500);
      window.addEventListener("message", onMsg);
      window.postMessage(Object.assign({ __skipit: "req", id, type }, extra || {}), "*");
    });
  }

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    // Popup doğrudan arama yapamazsa, aramayı bu sayfa üzerinden yapar
    if (msg && msg.type === "ytm-search" && globalThis.YTMApi) {
      globalThis.YTMApi.searchArtists(msg.query, undefined, msg.lang)
        .then((results) => sendResponse({ ok: true, results }))
        .catch((e) => sendResponse({ ok: false, error: String(e) }));
      return true; // yanıt asenkron
    }
    // Ses okuma / ayarlama
    if (msg && (msg.type === "ytm-get-volume" || msg.type === "ytm-set-volume")) {
      askMainWorld(msg.type === "ytm-get-volume" ? "get" : "set", { volume: msg.volume }).then((r) =>
        sendResponse({ ok: !!r.ok, volume: r.volume, via: r.via, error: r.error })
      );
      return true; // yanıt asenkron
    }
  });

  // Yedek: gecikmeli güncellemeleri yakalamak için düzenli kontrol
  setInterval(check, 500);

  document.addEventListener("click", onUserAction, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Enter") onUserAction(e); }, true);

  // Bir şarkı bağlantısıyla (/watch) açılan sayfa da elle seçim sayılır
  if (location.pathname.indexOf("/watch") === 0) pick = { at: Date.now(), keyAtClick: "" };

  loadSettings();
  startObserver();
})();
