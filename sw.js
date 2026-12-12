/**
 * @file sw.js
 * @role ATHENAEUM 分割版マルチファイル対応 Service Worker（GitHub Pages サブパス対応）
 * @maintenance CSS/JSファイルを追加・削除・更新したら必ず CACHE_NAME の版番号と PRECACHE_URLS を同時更新すること
 */
const CACHE_NAME = "athenaeum-split-v1";
const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon.svg",
  "./css/01-themes.css",
  "./css/02-typography-styles.css",
  "./css/03-header-nav.css",
  "./css/04-folio-frames.css",
  "./css/05-components-rooms.css",
  "./css/06-archetypes.css",
  "./css/07-visuals-responsive.css",
  "./js/engines/ai-engine.js",
  "./js/engines/art-engine.js",
  "./js/core/terrain.js",
  "./js/core/data-starter.js",
  "./js/core/storage.js",
  "./js/core/state-utils.js",
  "./js/core/ornaments.js",
  "./js/services/search.js",
  "./js/services/ai-router.js",
  "./js/services/discovery.js",
  "./js/ui/appearance.js",
  "./js/ui/porticus-map.js",
  "./js/ui/porticus-bird3d.js",
  "./js/ui/porticus-folio.js",
  "./js/ui/quaestiones.js",
  "./js/ui/scriptorium.js",
  "./js/ui/itinerarium.js",
  "./js/ui/exlibris-share.js",
  "./js/ui/tabularium.js",
  "./js/app-init.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      // 任意ファイル（icon等）が未配置でもインストール失敗させないため allSettled を使用
      await Promise.allSettled(
        PRECACHE_URLS.map((url) =>
          cache.add(new Request(url, { cache: "reload" })).catch(() => null)
        )
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  // 外部API・フォント・DEMタイル・PD図版はSWキャッシュ対象外（ブラウザ/アプリ側キャッシュに委ねる）
  if (url.origin !== self.location.origin) return;

  // HTML画面遷移はネット優先（更新反映を早める）、オフライン時のみキャッシュへ戻す
  if (req.mode === "navigate" || req.destination === "document") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put("./index.html", copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match("./index.html")))
    );
    return;
  }

  // 同一オリジンの CSS / JS / アイコンは Stale-While-Revalidate
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
