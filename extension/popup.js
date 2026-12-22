const STORAGE_KEY = "blockedArtists"; // sync: ["Gojira", ...]
const META_KEY = "artistMeta"; // local: { "Gojira": "https://...jpg" }
const ENABLED_KEY = "enabled";
const LANG_KEY = "lang"; // sync: "tr" | "en" | ...
const ALLOW_KEY = "allowManual"; // sync: true/false (varsayılan true)

const t = (key, params) => SkipI18n.t(key, params);

const form = document.getElementById("add-form");
const input = document.getElementById("artist-input");
const listEl = document.getElementById("list");
const emptyEl = document.getElementById("empty");
const countEl = document.getElementById("count");
const msgEl = document.getElementById("msg");
const enabledEl = document.getElementById("enabled");
const clearBtn = document.getElementById("clear");
const sugEl = document.getElementById("suggestions");
const langBtn = document.getElementById("lang-btn");
const langFlag = document.getElementById("lang-flag");
const langMenu = document.getElementById("lang-menu");

let artists = [];
let meta = {};

// ---------- yardımcılar ----------

function normalize(str) {
  return (str || "")
    .toLocaleLowerCase("tr")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function isListed(name) {
  const n = normalize(name);
  return artists.some((a) => normalize(a) === n);
}

function saveArtists() {
  chrome.storage.sync.set({ [STORAGE_KEY]: artists });
}
function saveMeta() {
  chrome.storage.local.set({ [META_KEY]: meta });
}

let msgTimer;
function showMsg(text) {
  msgEl.textContent = text;
  clearTimeout(msgTimer);
  if (text) msgTimer = setTimeout(() => { msgEl.textContent = ""; }, 3000);
}

function makeAvatar(name, thumb, cls) {
  if (thumb) {
    const img = document.createElement("img");
    img.className = "avatar" + (cls ? " " + cls : "");
    img.src = thumb;
    img.alt = "";
    img.referrerPolicy = "no-referrer";
    img.addEventListener("error", () => {
      img.replaceWith(makeAvatar(name, "", cls));
    });
    return img;
  }
  const div = document.createElement("div");
  div.className = "avatar" + (cls ? " " + cls : "");
  div.textContent = (name || "?").trim().charAt(0).toUpperCase();
  return div;
}

// ---------- dil ----------

function applyI18n() {
  document.documentElement.lang = SkipI18n.getLang();
  document.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => { el.placeholder = t(el.dataset.i18nPlaceholder); });
  document.querySelectorAll("[data-i18n-title]").forEach((el) => { el.title = t(el.dataset.i18nTitle); });
  document.querySelectorAll("[data-i18n-aria]").forEach((el) => { el.setAttribute("aria-label", t(el.dataset.i18nAria)); });
  render();
  renderSuggestions();
  renderVolNote();
  renderLangMenu();
}

function renderLangMenu() {
  const cur = SkipI18n.getLang();
  const curInfo = SkipI18n.LANGS.find((l) => l.code === cur) || SkipI18n.LANGS[0];
  langFlag.src = curInfo.flag;

  langMenu.innerHTML = "";
  SkipI18n.LANGS.forEach((l) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "lang-item" + (l.code === cur ? " current" : "");
    b.setAttribute("role", "menuitemradio");
    b.setAttribute("aria-checked", String(l.code === cur));

    const img = document.createElement("img");
    img.className = "flag";
    img.src = l.flag;
    img.alt = "";

    const name = document.createElement("span");
    name.className = "lang-name";
    name.textContent = l.name;

    const check = document.createElement("span");
    check.className = "check";
    check.textContent = l.code === cur ? "✓" : "";

    b.append(img, name, check);
    b.addEventListener("click", () => setLanguage(l.code));
    langMenu.appendChild(b);
  });
}

function toggleLangMenu(open) {
  const show = open === undefined ? langMenu.hidden : open;
  langMenu.hidden = !show;
  langBtn.setAttribute("aria-expanded", String(show));
}

function setLanguage(code) {
  if (!SkipI18n.hasLang(code)) return;
  SkipI18n.setLang(code);
  chrome.storage.sync.set({ [LANG_KEY]: code });
  cache.clear(); // öneriler seçilen dilde yeniden gelsin
  hideSuggestions();
  toggleLangMenu(false);
  applyI18n();
  const q = input.value.trim();
  if (q.length >= 2) runSearch(q);
}

langBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  toggleLangMenu();
});
document.addEventListener("click", (e) => {
  if (!langMenu.hidden && !langMenu.contains(e.target) && e.target !== langBtn) toggleLangMenu(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !langMenu.hidden) toggleLangMenu(false);
});

// ---------- kara liste ----------

function addArtist(name, thumb) {
  name = (name || "").trim();
  if (!name) return false;
  if (isListed(name)) {
    showMsg(t("alreadyListed"));
    return false;
  }
  artists.push(name);
  if (thumb) meta[name] = thumb;
  saveArtists();
  saveMeta();
  render();
  return true;
}

function removeArtist(i) {
  const [removed] = artists.splice(i, 1);
  delete meta[removed];
  saveArtists();
  saveMeta();
  render();
  renderSuggestions(); // "Listede" etiketlerini güncelle
}

function render() {
  listEl.innerHTML = "";
  artists.forEach((name, i) => {
    const li = document.createElement("li");
    const span = document.createElement("span");
    span.className = "name";
    span.textContent = name;
    const btn = document.createElement("button");
    btn.textContent = "×";
    btn.title = t("remove");
    btn.setAttribute("aria-label", t("remove") + ": " + name);
    btn.addEventListener("click", () => removeArtist(i));
    li.append(makeAvatar(name, meta[name]), span, btn);
    listEl.appendChild(li);
  });
  emptyEl.style.display = artists.length ? "none" : "block";
  clearBtn.style.display = artists.length ? "inline" : "none";
  countEl.textContent = artists.length ? t("count", { n: artists.length }) : "";
}

// ---------- akıllı arama ----------

let results = [];
let activeIdx = -1;
let sugState = "idle"; // idle | loading | ok | empty | error
let reqId = 0;
let debounceTimer;
let abortCtl = null;
const cache = new Map();

function hideSuggestions() {
  sugState = "idle";
  results = [];
  activeIdx = -1;
  sugEl.hidden = true;
  sugEl.innerHTML = "";
  input.setAttribute("aria-expanded", "false");
}

function statusRow(text) {
  const p = document.createElement("div");
  p.className = "sg-status";
  p.textContent = text;
  return p;
}

function renderSuggestions() {
  if (sugState === "idle") return;
  sugEl.hidden = false;
  input.setAttribute("aria-expanded", "true");
  sugEl.innerHTML = "";

  if (sugState === "loading") { sugEl.appendChild(statusRow(t("searching"))); return; }
  if (sugState === "empty") { sugEl.appendChild(statusRow(t("noResults"))); return; }
  if (sugState === "error") { sugEl.appendChild(statusRow(t("searchError"))); return; }

  results.forEach((r, i) => {
    const listed = isListed(r.name);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "sg-item" + (i === activeIdx ? " active" : "");
    btn.setAttribute("role", "option");
    btn.disabled = listed;

    const text = document.createElement("div");
    text.className = "sg-text";
    const nm = document.createElement("span");
    nm.className = "sg-name";
    nm.textContent = r.name;
    text.appendChild(nm);
    if (r.info) {
      const inf = document.createElement("span");
      inf.className = "sg-info";
      inf.textContent = r.info;
      text.appendChild(inf);
    }

    const tag = document.createElement("span");
    tag.className = "sg-tag";
    tag.textContent = listed ? t("listed") : t("addTag");

    btn.append(makeAvatar(r.name, r.thumb), text, tag);
    btn.addEventListener("mousedown", (e) => e.preventDefault()); // input odağı kaybolmasın
    btn.addEventListener("click", () => pick(i));
    sugEl.appendChild(btn);
  });
}

function pick(i) {
  const r = results[i];
  if (!r || isListed(r.name)) return;
  if (addArtist(r.name, r.thumb)) {
    input.value = "";
    hideSuggestions();
    input.focus();
  }
}

// Doğrudan dene; olmazsa açık bir YouTube Music sekmesi üzerinden dene
async function fetchSuggestions(query, signal) {
  const lang = SkipI18n.getLang();
  try {
    return await YTMApi.searchArtists(query, signal, lang);
  } catch (err) {
    if (err && err.name === "AbortError") throw err;
    const tabs = await chrome.tabs.query({ url: "https://music.youtube.com/*" });
    for (const tab of tabs) {
      try {
        const res = await chrome.tabs.sendMessage(tab.id, { type: "ytm-search", query, lang });
        if (res && res.ok) return res.results;
      } catch (e) {
        /* sekmede content script yok, sıradakini dene */
      }
    }
    throw err;
  }
}

async function runSearch(query) {
  const key = normalize(query);
  if (cache.has(key)) {
    results = cache.get(key);
    sugState = results.length ? "ok" : "empty";
    activeIdx = -1;
    renderSuggestions();
    return;
  }

  const id = ++reqId;
  if (abortCtl) abortCtl.abort();
  abortCtl = new AbortController();

  sugState = "loading";
  renderSuggestions();

  try {
    const res = await fetchSuggestions(query, abortCtl.signal);
    if (id !== reqId) return;
    cache.set(key, res);
    results = res;
    sugState = res.length ? "ok" : "empty";
    activeIdx = -1;
  } catch (err) {
    if (id !== reqId || (err && err.name === "AbortError")) return;
    results = [];
    sugState = "error";
  }
  renderSuggestions();
}

input.addEventListener("input", () => {
  clearTimeout(debounceTimer);
  const q = input.value.trim();
  if (q.length < 2) {
    reqId++;
    if (abortCtl) abortCtl.abort();
    hideSuggestions();
    return;
  }
  debounceTimer = setTimeout(() => runSearch(q), 250);
});

input.addEventListener("keydown", (e) => {
  const open = sugState === "ok" && results.length;
  if (e.key === "ArrowDown" && open) {
    e.preventDefault();
    activeIdx = (activeIdx + 1) % results.length;
    renderSuggestions();
  } else if (e.key === "ArrowUp" && open) {
    e.preventDefault();
    activeIdx = (activeIdx - 1 + results.length) % results.length;
    renderSuggestions();
  } else if (e.key === "Enter" && open && activeIdx >= 0) {
    e.preventDefault();
    pick(activeIdx);
  } else if (e.key === "Escape" && sugState !== "idle") {
    e.preventDefault();
    hideSuggestions();
  }
});

document.addEventListener("click", (e) => {
  if (!sugEl.contains(e.target) && e.target !== input) hideSuggestions();
});

// ---------- form / ayarlar ----------

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const name = input.value.trim();
  if (!name) return;
  // Yazılan ad bir önerinin adıyla birebir aynıysa fotoğrafını da al
  const match = results.find((r) => normalize(r.name) === normalize(name));
  if (addArtist(match ? match.name : name, match ? match.thumb : "")) {
    input.value = "";
    hideSuggestions();
    input.focus();
  }
});

enabledEl.addEventListener("change", () => {
  chrome.storage.sync.set({ [ENABLED_KEY]: enabledEl.checked });
});

const allowEl = document.getElementById("allow-manual");
allowEl.addEventListener("change", () => {
  chrome.storage.sync.set({ [ALLOW_KEY]: allowEl.checked });
});

clearBtn.addEventListener("click", () => {
  if (confirm(t("confirmClear"))) {
    artists = [];
    meta = {};
    saveArtists();
    saveMeta();
    render();
    renderSuggestions();
  }
});

// ---------- ses ayarı ----------

const volEl = document.getElementById("vol");
const volVal = document.getElementById("vol-value");
const volNote = document.getElementById("vol-note");
let volTabId = null;
let volBusy = false;
let volPending = null;
let volNoteState = { key: null, params: null };

// Not, dil değişince yeniden çevrilebilsin diye anahtar olarak saklanır
function setVolNote(key, params) {
  volNoteState = { key: key || null, params: params || null };
  renderVolNote();
}
function renderVolNote() {
  volNote.textContent = volNoteState.key ? t(volNoteState.key, volNoteState.params) : "";
}

// Çalan (sesli) YouTube Music sekmesini tercih et, yoksa etkin olanı, yoksa ilkini al
async function findYtmTab() {
  const tabs = await chrome.tabs.query({ url: "https://music.youtube.com/*" });
  if (!tabs.length) return null;
  return tabs.find((t) => t.audible) || tabs.find((t) => t.active) || tabs[0];
}

function showVol(v) {
  const n = Math.max(0, Math.min(100, Math.round(v)));
  volVal.textContent = String(n);
  volEl.value = String(Math.max(1, n));
}

async function initVolume() {
  volEl.disabled = true;
  let tab = null;
  try {
    tab = await findYtmTab();
  } catch (e) {
    tab = null;
  }
  if (!tab) {
    volVal.textContent = "–";
    setVolNote("volNoTab");
    return;
  }
  volTabId = tab.id;
  try {
    const res = await chrome.tabs.sendMessage(tab.id, { type: "ytm-get-volume" });
    if (res && res.ok && typeof res.volume === "number") {
      showVol(res.volume);
      volEl.disabled = false;
      setVolNote(null);
    } else {
      volVal.textContent = "–";
      setVolNote("volUnreadable");
    }
  } catch (e) {
    volVal.textContent = "–";
    setVolNote("volRefresh");
  }
}

// Çubuk sürüklenirken istekleri sıraya al: her seferinde yalnızca en son değer gönderilir
async function flushVolume() {
  if (volBusy) return;
  volBusy = true;
  try {
    while (volPending !== null) {
      const v = volPending;
      volPending = null;
      const res = await chrome.tabs.sendMessage(volTabId, { type: "ytm-set-volume", volume: v });
      if (!res || !res.ok) {
        setVolNote("volSetFail");
      } else if (volPending === null && typeof res.volume === "number" && Math.abs(res.volume - v) > 1) {
        setVolNote("volMismatch", { v: res.volume });
      } else {
        setVolNote(null);
      }
    }
  } catch (e) {
    setVolNote("volUnreachable");
  }
  volBusy = false;
}

volEl.addEventListener("input", () => {
  const v = Number(volEl.value);
  volVal.textContent = String(v);
  volPending = v;
  flushVolume();
});

// ---------- başlangıç ----------

initVolume();

chrome.storage.sync.get([STORAGE_KEY, ENABLED_KEY, LANG_KEY, ALLOW_KEY], (res) => {
  SkipI18n.setLang(SkipI18n.hasLang(res[LANG_KEY]) ? res[LANG_KEY] : SkipI18n.detect());
  artists = Array.isArray(res[STORAGE_KEY]) ? res[STORAGE_KEY] : [];
  enabledEl.checked = res[ENABLED_KEY] !== false;
  allowEl.checked = res[ALLOW_KEY] !== false;
  chrome.storage.local.get([META_KEY], (loc) => {
    meta = loc[META_KEY] && typeof loc[META_KEY] === "object" ? loc[META_KEY] : {};
    applyI18n();
  });
});
