/**
 * Service Worker der Revierkarte.
 * - App-Dateien: Cache „rk-app-vN“ (bei jeder Änderung N hochzählen).
 * - Karten: Cache „rk-karte-vN“ (gefüllt über „Offline laden“ oder beim Anschauen). Neue Kartendaten = N hochzählen
 *   (auch in js/offline.js). Bündel (teil-N.bin) werden per Range gelesen: liegt das Bündel im Cache,
 *   schneidet der Service Worker die Kachel heraus (206), sonst geht die Anfrage ans Netz.
 * - Löscht NUR eigene Caches (Präfix „rk-“). Fremde Apps derselben Adresse bleiben unberührt.
 */
var PREFIX = 'rk-';
var CACHE = PREFIX + 'app-v18';
var KARTE = PREFIX + 'karte-v4';
var APP = ['./', 'index.html', 'config.js', 'manifest.webmanifest', 'css/app.css', 'js/app.js', 'js/offline.js', 'js/buendel.js', 'js/zugang.js', 'js/zoom.js', 'js/anordnen.js',
  'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css', 'icons/icon.svg',
  'fonts/cormorant-600-latin.woff2', 'fonts/cormorant-600-latin-ext.woff2', 'fonts/cormorant-500i-latin.woff2', 'fonts/cormorant-500i-latin-ext.woff2',
  'fonts/inter-latin.woff2', 'fonts/inter-latin-ext.woff2', 'icons/icon-180.png', 'icons/icon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(APP); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf(PREFIX) === 0 && k !== CACHE && k !== KARTE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  var istKarte = url.pathname.indexOf('/daten/') !== -1;
  if (istKarte && req.headers.has('range')) {
    e.respondWith(caches.open(KARTE).then(function (c) {
      return c.match(url.href).then(function (hit) {
        if (!hit) return fetch(req);                   // nicht offline gespeichert: direkt ans Netz
        var m = /bytes=(\d+)-(\d+)?/.exec(req.headers.get('range'));
        return hit.blob().then(function (b) {
          var a = Number(m[1]), z = m[2] != null ? Number(m[2]) + 1 : b.size, teil = b.slice(a, z);
          return new Response(teil, { status: 206, headers: { 'Content-Range': 'bytes ' + a + '-' + (z - 1) + '/' + b.size, 'Content-Length': String(teil.size) } });
        });
      });
    }));
    return;
  }
  if (istKarte) {
    // Karten: aus dem Gerät, sonst laden und merken
    e.respondWith(caches.open(KARTE).then(function (c) {
      return c.match(req).then(function (hit) {
        return hit || fetch(req).then(function (r) { if (r.ok) c.put(req, r.clone()); return r; });
      });
    }));
    return;
  }
  // App-Dateien: sofort aus dem Speicher, im Hintergrund auffrischen
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(req, { ignoreSearch: true }).then(function (hit) {
      var netz = fetch(req).then(function (r) { if (r.ok) c.put(req, r.clone()); return r; }).catch(function () { return hit; });
      return hit || netz;
    });
  }));
});
