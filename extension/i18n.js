// Skip it! - çok dilli metinler. Hem popup'ta hem de sayfadaki content script'te kullanılır.

(function (root) {
  "use strict";

  const LANGS = [
    { code: "tr", name: "Türkçe", flag: "flags/tr.svg" },
    { code: "en", name: "English", flag: "flags/en.svg" },
    { code: "de", name: "Deutsch", flag: "flags/de.svg" },
    { code: "es", name: "Español", flag: "flags/es.svg" },
    { code: "fr", name: "Français", flag: "flags/fr.svg" },
    { code: "ru", name: "Русский", flag: "flags/ru.svg" },
  ];

  const STR = {
    tr: {
      toggleTitle: "Uzantıyı aç / kapat",
      langTitle: "Dil",
      allowManual: "Elle açtığım şarkıyı atlama",
      allowManualHint: "Engelli bir sanatçının şarkısını sen açarsan atlanmaz. Karışık çalmada veya otomatik geçişte çıkarsa yine atlanır.",
      searchPlaceholder: "Sanatçı ara (örn. Gojira)",
      add: "Ekle",
      volumeTitle: "Ses",
      volumeAria: "YouTube Music ses seviyesi",
      blocklist: "Kara liste",
      empty: "Kara listen boş. Atlanmasını istediğin sanatçıları ara ve ekle.",
      clearAll: "Tümünü temizle",
      count: "Engelli: {n}",
      remove: "Kaldır",
      alreadyListed: "Bu sanatçı zaten listede.",
      searching: "Aranıyor…",
      noResults: "Eşleşen sanatçı bulunamadı. Adı yazıp Ekle'ye basabilirsin.",
      searchError: "Öneriler alınamadı. Adı elle yazıp Ekle'ye basabilirsin.",
      listed: "Listede",
      addTag: "+ Ekle",
      confirmClear: "Kara listedeki tüm sanatçılar silinsin mi?",
      volNoTab: "Ses ayarı için music.youtube.com sekmesi açık olmalı.",
      volUnreadable: "Ses okunamadı. YouTube Music sekmesini yenilemeyi dene (F5).",
      volRefresh: "YouTube Music sekmesini yenile (F5), sonra tekrar aç.",
      volSetFail: "Ses ayarlanamadı. Sekmeyi yenilemeyi dene (F5).",
      volMismatch: "YouTube Music sesi tam bu değere ayarlamadı (şu an: {v}).",
      volUnreachable: "YouTube Music sekmesine ulaşılamadı. Sekmeyi yenile (F5).",
      toastSkipped: "⏭ Skip it! · Atlandı: {name}",
    },
    en: {
      toggleTitle: "Turn the extension on / off",
      langTitle: "Language",
      allowManual: "Don't skip songs I pick",
      allowManualHint: "If you start a blocked artist's song yourself, it won't be skipped. Songs that come up in shuffle or autoplay are still skipped.",
      searchPlaceholder: "Search artist (e.g. Gojira)",
      add: "Add",
      volumeTitle: "Volume",
      volumeAria: "YouTube Music volume",
      blocklist: "Blocklist",
      empty: "Your blocklist is empty. Search for artists you want skipped and add them.",
      clearAll: "Clear all",
      count: "Blocked: {n}",
      remove: "Remove",
      alreadyListed: "This artist is already on the list.",
      searching: "Searching…",
      noResults: "No matching artist found. You can type the name and press Add.",
      searchError: "Couldn't load suggestions. You can type the name and press Add.",
      listed: "Listed",
      addTag: "+ Add",
      confirmClear: "Remove all artists from the blocklist?",
      volNoTab: "A music.youtube.com tab must be open to adjust the volume.",
      volUnreadable: "Couldn't read the volume. Try refreshing the YouTube Music tab (F5).",
      volRefresh: "Refresh the YouTube Music tab (F5), then reopen this popup.",
      volSetFail: "Couldn't set the volume. Try refreshing the tab (F5).",
      volMismatch: "YouTube Music didn't set the volume to exactly this value (now: {v}).",
      volUnreachable: "Couldn't reach the YouTube Music tab. Refresh it (F5).",
      toastSkipped: "⏭ Skip it! · Skipped: {name}",
    },
    de: {
      toggleTitle: "Erweiterung ein-/ausschalten",
      langTitle: "Sprache",
      allowManual: "Selbst gewählte Songs nicht überspringen",
      allowManualHint: "Wenn du einen Song eines gesperrten Künstlers selbst startest, wird er nicht übersprungen. Songs aus Shuffle oder Autoplay werden weiterhin übersprungen.",
      searchPlaceholder: "Künstler suchen (z. B. Gojira)",
      add: "Hinzufügen",
      volumeTitle: "Lautstärke",
      volumeAria: "Lautstärke von YouTube Music",
      blocklist: "Sperrliste",
      empty: "Deine Sperrliste ist leer. Suche Künstler, die übersprungen werden sollen, und füge sie hinzu.",
      clearAll: "Alle entfernen",
      count: "Gesperrt: {n}",
      remove: "Entfernen",
      alreadyListed: "Dieser Künstler steht bereits auf der Liste.",
      searching: "Suche läuft…",
      noResults: "Kein passender Künstler gefunden. Du kannst den Namen eintippen und auf „Hinzufügen“ drücken.",
      searchError: "Vorschläge konnten nicht geladen werden. Du kannst den Namen eintippen und auf „Hinzufügen“ drücken.",
      listed: "Auf der Liste",
      addTag: "+ Hinzufügen",
      confirmClear: "Alle Künstler aus der Sperrliste entfernen?",
      volNoTab: "Zum Einstellen der Lautstärke muss ein music.youtube.com-Tab geöffnet sein.",
      volUnreadable: "Lautstärke konnte nicht gelesen werden. Lade den YouTube-Music-Tab neu (F5).",
      volRefresh: "Lade den YouTube-Music-Tab neu (F5) und öffne dieses Fenster erneut.",
      volSetFail: "Lautstärke konnte nicht eingestellt werden. Lade den Tab neu (F5).",
      volMismatch: "YouTube Music hat die Lautstärke nicht genau so übernommen (aktuell: {v}).",
      volUnreachable: "YouTube-Music-Tab nicht erreichbar. Lade ihn neu (F5).",
      toastSkipped: "⏭ Skip it! · Übersprungen: {name}",
    },
    es: {
      toggleTitle: "Activar / desactivar la extensión",
      langTitle: "Idioma",
      allowManual: "No omitir lo que yo elija",
      allowManualHint: "Si inicias tú mismo una canción de un artista bloqueado, no se omitirá. Las que aparezcan en aleatorio o reproducción automática se seguirán omitiendo.",
      searchPlaceholder: "Buscar artista (p. ej., Gojira)",
      add: "Añadir",
      volumeTitle: "Volumen",
      volumeAria: "Volumen de YouTube Music",
      blocklist: "Lista de bloqueo",
      empty: "Tu lista de bloqueo está vacía. Busca los artistas que quieres omitir y añádelos.",
      clearAll: "Borrar todo",
      count: "Bloqueados: {n}",
      remove: "Quitar",
      alreadyListed: "Este artista ya está en la lista.",
      searching: "Buscando…",
      noResults: "No se encontró ningún artista. Puedes escribir el nombre y pulsar Añadir.",
      searchError: "No se pudieron cargar las sugerencias. Puedes escribir el nombre y pulsar Añadir.",
      listed: "En la lista",
      addTag: "+ Añadir",
      confirmClear: "¿Quitar todos los artistas de la lista de bloqueo?",
      volNoTab: "Para ajustar el volumen debe haber una pestaña de music.youtube.com abierta.",
      volUnreadable: "No se pudo leer el volumen. Prueba a recargar la pestaña de YouTube Music (F5).",
      volRefresh: "Recarga la pestaña de YouTube Music (F5) y vuelve a abrir esta ventana.",
      volSetFail: "No se pudo ajustar el volumen. Prueba a recargar la pestaña (F5).",
      volMismatch: "YouTube Music no aplicó exactamente este volumen (ahora: {v}).",
      volUnreachable: "No se pudo acceder a la pestaña de YouTube Music. Recárgala (F5).",
      toastSkipped: "⏭ Skip it! · Omitido: {name}",
    },
    fr: {
      toggleTitle: "Activer / désactiver l’extension",
      langTitle: "Langue",
      allowManual: "Ne pas ignorer mes choix",
      allowManualHint: "Si tu lances toi-même un titre d’un artiste bloqué, il ne sera pas ignoré. Ceux qui arrivent en lecture aléatoire ou automatique le seront toujours.",
      searchPlaceholder: "Rechercher un artiste (ex. Gojira)",
      add: "Ajouter",
      volumeTitle: "Volume",
      volumeAria: "Volume de YouTube Music",
      blocklist: "Liste de blocage",
      empty: "Ta liste de blocage est vide. Recherche les artistes à ignorer et ajoute-les.",
      clearAll: "Tout effacer",
      count: "Bloqués : {n}",
      remove: "Retirer",
      alreadyListed: "Cet artiste est déjà dans la liste.",
      searching: "Recherche…",
      noResults: "Aucun artiste correspondant. Tu peux saisir le nom et appuyer sur Ajouter.",
      searchError: "Impossible de charger les suggestions. Tu peux saisir le nom et appuyer sur Ajouter.",
      listed: "Dans la liste",
      addTag: "+ Ajouter",
      confirmClear: "Retirer tous les artistes de la liste de blocage ?",
      volNoTab: "Un onglet music.youtube.com doit être ouvert pour régler le volume.",
      volUnreadable: "Impossible de lire le volume. Essaie d’actualiser l’onglet YouTube Music (F5).",
      volRefresh: "Actualise l’onglet YouTube Music (F5), puis rouvre cette fenêtre.",
      volSetFail: "Impossible de régler le volume. Essaie d’actualiser l’onglet (F5).",
      volMismatch: "YouTube Music n’a pas appliqué exactement ce volume (actuel : {v}).",
      volUnreachable: "Impossible de joindre l’onglet YouTube Music. Actualise-le (F5).",
      toastSkipped: "⏭ Skip it! · Ignoré : {name}",
    },
    ru: {
      toggleTitle: "Включить / выключить расширение",
      langTitle: "Язык",
      allowManual: "Не пропускать выбранное мной",
      allowManualHint: "Если вы сами запустите песню заблокированного исполнителя, она не будет пропущена. Песни из случайного воспроизведения или автовоспроизведения по-прежнему пропускаются.",
      searchPlaceholder: "Поиск исполнителя (напр., Gojira)",
      add: "Добавить",
      volumeTitle: "Громкость",
      volumeAria: "Громкость YouTube Music",
      blocklist: "Чёрный список",
      empty: "Чёрный список пуст. Найдите исполнителей, которых нужно пропускать, и добавьте их.",
      clearAll: "Очистить всё",
      count: "Заблокировано: {n}",
      remove: "Удалить",
      alreadyListed: "Этот исполнитель уже в списке.",
      searching: "Поиск…",
      noResults: "Подходящих исполнителей не найдено. Можно ввести имя и нажать «Добавить».",
      searchError: "Не удалось загрузить подсказки. Можно ввести имя и нажать «Добавить».",
      listed: "В списке",
      addTag: "+ Добавить",
      confirmClear: "Удалить всех исполнителей из чёрного списка?",
      volNoTab: "Для настройки громкости должна быть открыта вкладка music.youtube.com.",
      volUnreadable: "Не удалось получить громкость. Обновите вкладку YouTube Music (F5).",
      volRefresh: "Обновите вкладку YouTube Music (F5) и откройте это окно снова.",
      volSetFail: "Не удалось изменить громкость. Обновите вкладку (F5).",
      volMismatch: "YouTube Music не установил именно это значение громкости (сейчас: {v}).",
      volUnreachable: "Не удалось связаться со вкладкой YouTube Music. Обновите её (F5).",
      toastSkipped: "⏭ Skip it! · Пропущено: {name}",
    },
  };

  let current = "en";

  function hasLang(code) {
    return typeof code === "string" && Object.prototype.hasOwnProperty.call(STR, code);
  }

  // Tarayıcı dilinden varsayılanı seç; desteklenmiyorsa İngilizce
  function detect() {
    let l = "";
    try {
      l =
        (typeof chrome !== "undefined" && chrome.i18n && chrome.i18n.getUILanguage && chrome.i18n.getUILanguage()) ||
        (typeof navigator !== "undefined" && navigator.language) ||
        "";
    } catch (e) {
      l = "";
    }
    l = String(l).toLowerCase().slice(0, 2);
    return hasLang(l) ? l : "en";
  }

  function setLang(code) {
    current = hasLang(code) ? code : "en";
  }

  function t(key, params) {
    let s = (STR[current] && STR[current][key]) || STR.en[key] || key;
    if (params) {
      Object.keys(params).forEach((k) => {
        s = s.split("{" + k + "}").join(String(params[k]));
      });
    }
    return s;
  }

  root.SkipI18n = { LANGS, t, setLang, detect, hasLang, getLang: () => current };
})(typeof globalThis !== "undefined" ? globalThis : this);
