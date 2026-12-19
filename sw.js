/* ROVIC® — Service Worker
 * - Precachea el "shell" de la tienda y del panel (carga rápida + instalación nativa).
 * - HTML: red primero, caché si no hay conexión.
 * - CSS/JS/íconos/fuentes/imágenes de Cloudinary: caché primero y se actualiza en segundo plano.
 * - Firestore, Auth y cualquier POST nunca se interceptan.
 * IMPORTANTE: cada vez que cambies CSS/JS y vuelvas a desplegar, subí el número de VERSION. */
const VERSION = 'rovic-v4';
const STATIC = `${VERSION}-static`;
const RUNTIME = `${VERSION}-runtime`;

const PRECACHE = [
  '/', '/admin',
  '/css/variables.css', '/css/store.css', '/css/admin.css',
  '/js/firebase-config.js', '/js/store.js', '/js/admin.js', '/js/install-app.js',
  '/manifest-store.json', '/manifest-admin.json',
  '/icons/store-192.png', '/icons/store-512.png',
  '/icons/admin-192.png', '/icons/admin-512.png'
];

const CDN_HOSTS = ['res.cloudinary.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(STATIC);
    // allSettled: si algún recurso falla (ej. /admin en local), igual se instala
    await Promise.allSettled(PRECACHE.map((url) => cache.add(new Request(url, { cache: 'reload' }))));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (req.mode === 'navigate') {
    event.respondWith(networkFirst(req, url));
    return;
  }

  const sameOrigin = url.origin === self.location.origin;
  const isCdn = CDN_HOSTS.includes(url.hostname);
  const isFirebaseSdk = url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/');
  if (sameOrigin || isCdn || isFirebaseSdk) {
    event.respondWith(staleWhileRevalidate(req));
  }
});

function pageKey(url) {
  if (url.pathname.startsWith('/admin')) return '/admin';
  return '/';
}

async function networkFirst(req, url) {
  const cache = await caches.open(STATIC);
  try {
    const res = await fetch(req);
    if (res.ok && !res.redirected) cache.put(pageKey(url), res.clone());
    return res;
  } catch (err) {
    return (await cache.match(pageKey(url))) || Response.error();
  }
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(req.url.startsWith(self.location.origin) ? STATIC : RUNTIME);
  const cached = await cache.match(req);
  const network = fetch(req)
    .then((res) => {
      if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
      return res;
    })
    .catch(() => cached);
  return cached || network;
}
