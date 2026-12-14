const APP_CACHE = 'horagai-bay-shell-v1';
const IMAGE_CACHE = 'horagai-bay-images-v1';

const APP_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './styles/base.css',
  './styles/layout.css',
  './styles/components.css',
  './styles/screens.css',
  './vendor/zip.js',
  './vendor/chart.js',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './src/core/app.js',
  './src/core/router.js',
  './src/core/settings.js',
  './src/core/state.js',
  './src/database/database.js',
  './src/database/schema.js',
  './src/database/storage.js',
  './src/database/backup.js',
  './src/database/restore.js',
  './src/database/trash.js',
  './src/import/zip-reader.js',
  './src/import/json-parser.js',
  './src/import/duplicate-check.js',
  './src/import/import-manager.js',
  './src/import/import-resume.js',
  './src/battle/battle-list.js',
  './src/battle/battle-detail.js',
  './src/battle/battle-player.js',
  './src/battle/battle-filter.js',
  './src/salmon/salmon-list.js',
  './src/salmon/salmon-detail.js',
  './src/salmon/salmon-wave.js',
  './src/salmon/salmon-player.js',
  './src/analysis/battle-analysis.js',
  './src/analysis/salmon-analysis.js',
  './src/analysis/statistics.js',
  './src/analysis/charts.js',
  './src/analysis/ranking.js',
  './src/images/image-cache.js',
  './src/images/image-loader.js',
  './src/settings/settings-screen.js',
  './src/settings/data-management.js',
  './src/settings/trash-screen.js',
  './src/settings/app-info.js',
  './src/ui/header.js',
  './src/ui/navigation.js',
  './src/ui/modal.js',
  './src/ui/toast.js',
  './src/ui/player-panel.js',
  './src/ui/loading.js',
  './src/ui/icons.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP_CACHE).then((cache) => cache.addAll(APP_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== APP_CACHE && k !== IMAGE_CACHE).map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(APP_CACHE).then((c) => c.put(req, clone));
          }
          return res;
        }).catch(() => caches.match('./index.html'));
      })
    );
    return;
  }

  // External images: cache-first fallback for offline viewing
  if (req.destination === 'image' || /\.(png|jpe?g|webp|gif|svg)(\?|$)/i.test(url.pathname)) {
    event.respondWith(
      caches.open(IMAGE_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        try {
          const res = await fetch(req);
          if (res && (res.ok || res.type === 'opaque')) {
            cache.put(req, res.clone());
          }
          return res;
        } catch {
          return new Response('', { status: 404, statusText: 'Offline' });
        }
      })
    );
  }
});
