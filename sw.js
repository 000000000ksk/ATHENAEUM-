/**
 * @file sw.js
 * @role ATHENAEUM フラット配置マルチファイル対応 Service Worker（GitHub Pages サブパス対応・更新通知連携）
 * @maintenance CSS/JSファイルを追加・削除・更新したら必ず CACHE_NAME の版番号と PRECACHE_URLS を同時更新すること
 */
const CACHE_NAME = "athenaeum-split-v43";
const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon.svg",
  "./01-themes.css",
  "./02-typography-styles.css",
  "./03-header-nav.css",
  "./04-folio-frames.css",
  "./05-components-rooms.css",
  "./06-archetypes.css",
  "./07-visuals-responsive.css",
  "./ai-engine.js",
  "./art-engine.js",
  "./sound-engine.js",
  "./sync-engine.js",
  "./terrain.js",
  "./data-starter.js",
  "./storage.js",
  "./state-utils.js",
  "./ornaments.js",
  "./search.js",
  "./ai-router.js",
  "./discovery.js",
  "./appearance.js",
  "./porticus-map.js",
  "./porticus-bird3d.js",
  "./porticus-folio.js",
  "./quaestiones.js",
  "./scriptorium.js",
  "./itinerarium.js",
  "./exlibris-share.js",
  "./tabularium.js",
  "./app-init.js"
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
    })
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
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
