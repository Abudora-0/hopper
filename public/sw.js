// Keeps the app shell available, so a tab opened while Hopper is closed shows
// a friendly page instead of a browser error. The API is never cached.
const CACHE = "hopper-shell-v1";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;

  // Fingerprinted build files never change: cache first.
  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(caches.match(request).then((hit) => hit ?? fetchAndKeep(request, request)));
    return;
  }
  // Everything else: network first, cached copy when Hopper is not running.
  const key = request.mode === "navigate" ? "/" : request;
  event.respondWith(fetchAndKeep(request, key).catch(() => caches.match(key)));
});

async function fetchAndKeep(request, key) {
  const res = await fetch(request);
  if (res.ok) {
    const cache = await caches.open(CACHE);
    await cache.put(key, res.clone());
  }
  return res;
}
