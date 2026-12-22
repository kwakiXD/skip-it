// YouTube Music'te sanatçı arama (öneriler için).
// Hem popup'ta hem de music.youtube.com sayfasındaki content script'te kullanılır.

(function (root) {
  "use strict";

  const SEARCH_URL = "https://music.youtube.com/youtubei/v1/search?prettyPrint=false";
  // "Yalnızca sanatçılar" filtresi
  const FILTER_ARTISTS = "EgWKAQIgAWoMEA4QChADEAQQCRAF";
  const MAX_RESULTS = 6;

  // Sunucu çok eski sürüm numaralarını sevmez; dünün tarihini kullan
  function clientVersion() {
    const d = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const p = (n) => String(n).padStart(2, "0");
    return "1." + d.getUTCFullYear() + p(d.getUTCMonth() + 1) + p(d.getUTCDate()) + ".01.00";
  }

  // Yanıtın içinde musicResponsiveListItemRenderer nesnelerini topla
  function collectItems(node, out) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach((n) => collectItems(n, out));
      return;
    }
    if (node.musicResponsiveListItemRenderer) out.push(node.musicResponsiveListItemRenderer);
    for (const k in node) collectItems(node[k], out);
  }

  function pickThumb(item) {
    const thumbs =
      item.thumbnail &&
      item.thumbnail.musicThumbnailRenderer &&
      item.thumbnail.musicThumbnailRenderer.thumbnail &&
      item.thumbnail.musicThumbnailRenderer.thumbnail.thumbnails;
    if (!Array.isArray(thumbs) || !thumbs.length) return "";
    const sorted = thumbs.slice().sort((a, b) => (a.width || 0) - (b.width || 0));
    const found = sorted.find((t) => (t.width || 0) >= 60) || sorted[sorted.length - 1];
    let url = (found && found.url) || "";
    if (url.startsWith("//")) url = "https:" + url;
    return url.startsWith("https://") ? url : "";
  }

  function runsText(col) {
    const runs =
      col &&
      col.musicResponsiveListItemFlexColumnRenderer &&
      col.musicResponsiveListItemFlexColumnRenderer.text &&
      col.musicResponsiveListItemFlexColumnRenderer.text.runs;
    return Array.isArray(runs) ? runs.map((r) => r.text).join("") : "";
  }

  function parseArtists(json) {
    const items = [];
    collectItems(json, items);

    const seen = new Set();
    const results = [];
    for (const it of items) {
      const be = it.navigationEndpoint && it.navigationEndpoint.browseEndpoint;
      if (!be || !be.browseId) continue;

      const cfg =
        be.browseEndpointContextSupportedConfigs &&
        be.browseEndpointContextSupportedConfigs.browseEndpointContextMusicConfig;
      const pageType = cfg && cfg.pageType;
      const isArtist = pageType ? pageType === "MUSIC_PAGE_TYPE_ARTIST" : be.browseId.startsWith("UC");
      if (!isArtist || seen.has(be.browseId)) continue;

      const cols = it.flexColumns || [];
      const name = runsText(cols[0]).trim();
      if (!name) continue;

      seen.add(be.browseId);
      results.push({
        id: be.browseId,
        name,
        info: runsText(cols[1]).trim(),
        thumb: pickThumb(it),
      });
      if (results.length >= MAX_RESULTS) break;
    }
    return results;
  }

  // Arayüz dili -> YouTube Music dil/bölge ayarı
  const HL = { tr: ["tr", "TR"], en: ["en", "US"], de: ["de", "DE"], es: ["es", "ES"], fr: ["fr", "FR"], ru: ["ru", "RU"] };

  async function searchArtists(query, signal, lang) {
    const [hl, gl] = HL[lang] || HL.tr;
    const res = await fetch(SEARCH_URL, {
      method: "POST",
      credentials: "omit",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        context: {
          client: { clientName: "WEB_REMIX", clientVersion: clientVersion(), hl, gl },
        },
        query,
        params: FILTER_ARTISTS,
      }),
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
    return parseArtists(await res.json());
  }

  root.YTMApi = { searchArtists, parseArtists };
})(typeof globalThis !== "undefined" ? globalThis : this);
