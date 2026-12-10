// Minimaler Service Worker: App-Hülle offline verfügbar, Daten immer frisch.
const CACHE = 'regenzeit-v81';  // bei jeder Änderung erhöhen, zusammen mit APP_VERSION in app.js
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'radar.js', 'sprueche.js', 'sprueche-platt.js', 'sprueche-bairisch.js', 'sprueche-wienerisch.js', 'sprueche-schwyzerdeutsch.js', 'window-rain.js', 'wetter-symbol.js', 'pollen.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-180.png', 'icons/favicon-64.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Nur eigene Dateien: network-first (keine veralteten Versionen), Cache als Fallback.
// cache: 'no-cache' – GitHub Pages erlaubt Browsern 10 Min Zwischenspeicher; so wird stets beim Server
// nachgefragt (unverändert: kurze 304-Antwort), und eine neue Version greift beim nächsten Öffnen.
// Radar-, Karten- und Geodaten werden nie abgefangen.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('index.html')))
  );
});

// Hintergrund-Push vom Cloudflare Worker
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data && e.data.text() }; }
  e.waitUntil(
    self.registration.showNotification(d.title || 'Regenzeit', {
      body: d.body || '',
      tag: d.tag || 'rain',
      icon: 'icons/icon-192.png',
      badge: 'icons/icon-192.png',
    })
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const c = list[0];
      return c ? c.focus() : self.clients.openWindow('./');
    })
  );
});
