// The production build injects the exact asset list and a per-release cache key.
const BASE = new URL(self.registration.scope).pathname.replace(/\/$/, '');
const CACHE_PREFIX = 'learning-tracker-shell-' + (BASE ? BASE + '-' : '');
const CACHE_NAME = CACHE_PREFIX + '__RELEASE__';
const PRECACHE_ASSETS = [
  BASE + '/index.html', BASE + '/manifest.json', BASE + '/favicon.svg',
  BASE + '/icons/icon-192.svg', BASE + '/icons/icon-512.svg', BASE + '/icons/icon-maskable.svg',
  /* BUILD_ASSETS */
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache =>
    cache.addAll(PRECACHE_ASSETS.map(path => new Request(path, { cache: 'reload' })))));
});

// Wait for old tabs to close before replacing the shell they depend on.
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => (key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME) ||
      key === 'learning-tracker-v1.0.0').map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(BASE + '/') ||
      request.headers.has('authorization') || /^\/(api|\.netlify|pair|connect|telemetry|__)(\/|$)/.test(url.pathname.slice(BASE.length))) return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => {
      const cache = await caches.open(CACHE_NAME);
      return (await cache.match(BASE + '/index.html')) || Response.error();
    }));
  } else if (!url.search && PRECACHE_ASSETS.includes(url.pathname)) {
    event.respondWith(caches.open(CACHE_NAME).then(async cache =>
      (await cache.match(request)) || fetch(request)));
  }
});

// 4. WEB PUSH NOTIFICATION HANDLER
self.addEventListener('push', (event) => {
  let data = {};
  if (event.data) {
    try {
      data = event.data.json();
    } catch (_) {
      data = { title: 'Learning Tracker', body: event.data.text() };
    }
  }

  const title = data.title || 'Revision Reminder | Learning Tracker';
  const options = {
    body: data.body || 'A completed topic is due for spaced revision.',
    icon: BASE + '/icons/icon-192.svg',
    badge: BASE + '/favicon.svg',
    data: {
      url: data.url || BASE + '/'
    }
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

// 5. NOTIFICATION CLICK ROUTING
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const destination = new URL(event.notification.data?.url || '/', self.location.origin);
  if (destination.origin !== self.location.origin || !destination.pathname.startsWith(BASE + '/')) return;
  const targetUrl = destination.href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url === targetUrl && 'focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
