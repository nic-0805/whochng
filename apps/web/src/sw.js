/**
 * Keeps a copy of the app on the phone, so a one-phone game goes on without internet.
 *
 * Nobody should get stuck on an old version because of it. So the page itself always comes from the
 * network, and the copy is only for when there is none. The page names its scripts and styles by their
 * contents, so those can safely come from the copy first.
 *
 * vite.config.ts fills in the two constants and puts this file next to index.html.
 */
const VERSION = '__VERSION__';
const FILES = ['__FILES__'];

const CACHE = `whochng-${VERSION}`;
/** Bad signal can be worse than none. After this long, open the copy. */
const PATIENCE = 4_000;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
});

self.addEventListener('activate', (event) => {
  const removeOld = async () => {
    for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  };
  event.waitUntil(removeOld());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== 'GET' || origin !== self.location.origin) return;
  if (request.mode === 'navigate') event.respondWith(openPage(request));
  else if (FILES.includes(pathname)) event.respondWith(copyOf(pathname).then((copy) => copy ?? fetch(request)));
  // Everything else, like the rooms, only exists online.
});

async function openPage(request) {
  const fresh = fetch(request);
  const tooLate = new Promise((_, reject) => setTimeout(reject, PATIENCE));
  try {
    return await Promise.race([fresh, tooLate]);
  } catch {
    return (await copyOf('/')) ?? fresh;
  }
}

async function copyOf(path) {
  return (await caches.open(CACHE)).match(path);
}
