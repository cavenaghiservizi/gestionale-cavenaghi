/* Service worker: tiene in memoria i file dell'app per aprirla senza rete.
 * Cambiare VERSIONE a ogni rilascio per far scaricare i file nuovi. */
var VERSIONE = 'gc-0.3.2';
var FILE = ['./', 'index.html', 'style.css', 'calcoli.js', 'dati-utili.js', 'app.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/logo-documenti.jpg'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSIONE).then(function (c) { return c.addAll(FILE); }).then(function () {
    return self.skipWaiting();
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (chiavi) {
    return Promise.all(chiavi.filter(function (k) { return k !== VERSIONE; }).map(function (k) {
      return caches.delete(k);
    }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  // Solo i file dell'app; le chiamate al foglio Google passano sempre dalla rete.
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request).then(function (r) {
      if (r.ok) {
        var copia = r.clone();
        caches.open(VERSIONE).then(function (c) { c.put(e.request, copia); });
      }
      return r;
    }).catch(function () {
      return caches.match(e.request, { ignoreSearch: true }).then(function (r) {
        return r || caches.match('index.html');
      });
    })
  );
});
