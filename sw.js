// Service worker: permite instalar la web y abrirla sin conexión.
// Estrategia: primero la red (así las cartas nuevas llegan siempre) y,
// si no hay conexión, lo último que se guardó.
const CACHE = 'correo-bei-v15';
const CORE = [
  './', 'index.html', 'css/style.css', 'css/diseno.css', 'css/personaliza.css',
  'js/config.js', 'js/api.js', 'js/letters-data.js', 'js/special-data.js', 'js/sonido.js', 'js/script.js', 'js/mascota.js', 'js/mascota-svg.js',
  'assets/favicon.svg', 'assets/icons/icon-192.png', 'assets/icons/icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.pathname.startsWith('/api/') || url.pathname === '/admin') return; // lo privado nunca pasa por la caché
  const sameOrigin = url.origin === location.origin;
  const isFont = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!sameOrigin && !isFont) return;

  const isImage = /\.(png|jpe?g|webp|svg|gif)$/i.test(url.pathname);
  if (isImage || isFont){
    // fotos y fuentes: primero lo guardado (pesan mucho)
    e.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(res => {
        if (res && (res.ok || res.type === 'opaque')){
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
        }
        return res;
      }))
    );
    return;
  }

  e.respondWith(
    fetch(req).then(res => {
      if (res && res.ok){
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
      }
      return res;
    }).catch(() => caches.match(req).then(hit => hit || caches.match('index.html')))
  );
});

/* Avisos: el servidor manda un empujón sin texto y aquí se muestra el aviso */
self.addEventListener('push', e => {
  e.waitUntil(self.registration.showNotification('El correo de Bei', {
    body: 'Tienes algo nuevo en tu buzón 💌',
    icon: 'assets/icons/icon-192.png',
    badge: 'assets/icons/icon-192.png',
    tag: 'correo-bei-nuevo',
    renotify: true
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) { if ('focus' in c) return c.focus(); }
    return clients.openWindow('./');
  }));
});
