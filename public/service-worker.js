const CACHE_NAME = 'text-app-v1';
const urlsToCache = [
  '/',
  '/index.html',
  '/vite.svg'
];

self.addEventListener('install', (event) => {
  // @ts-ignore
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(urlsToCache))
  );
});

self.addEventListener('fetch', (event) => {
  // @ts-ignore
  event.respondWith(
    caches.match(event.request)
      .then((response) => response || fetch(event.request))
  );
});

// For background notifications (simplified)
self.addEventListener('push', (event) => {
  // @ts-ignore
  const data = event.data ? event.data.json() : {};
  const title = data.title || 'New Message';
  const options = {
    body: data.body || 'You have a new message',
    icon: '/vite.svg',
    badge: '/vite.svg'
  };

  // @ts-ignore
  event.waitUntil(self.registration.showNotification(title, options));
});
