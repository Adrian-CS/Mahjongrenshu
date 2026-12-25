// Offline support for the installed PWA. The build (scripts/precache.mjs) adds
// every built asset to PRECACHE and sets VERSION from them.
const VERSION = "v2";
const CACHE = `nanikiru-${VERSION}`;
// The photo model (~470 KB) is fetched only by people who use "Desde foto", then kept in its own cache
// that outlives app updates; it is replaced only when the model itself changes (MODEL_VERSION).
const MODEL_VERSION = "dev";
const MODEL_CACHE = `nanikiru-model-${MODEL_VERSION}`;
const MODEL_FILES = ["/models/tile-model.json", "/models/tile-model.bin"];
const PRECACHE = [
  "/",
  "/manifest.webmanifest",
  "/icon-192.png",
  "/icon-512.png",
  "/tiles/1m.svg",
  "/tiles/1p.svg",
  "/tiles/1s.svg",
  "/tiles/1z.svg",
  "/tiles/2m.svg",
  "/tiles/2p.svg",
  "/tiles/2s.svg",
  "/tiles/2z.svg",
  "/tiles/3m.svg",
  "/tiles/3p.svg",
  "/tiles/3s.svg",
  "/tiles/3z.svg",
  "/tiles/4m.svg",
  "/tiles/4p.svg",
  "/tiles/4s.svg",
  "/tiles/4z.svg",
  "/tiles/5m.svg",
  "/tiles/5p.svg",
  "/tiles/5s.svg",
  "/tiles/5z.svg",
  "/tiles/6m.svg",
  "/tiles/6p.svg",
  "/tiles/6s.svg",
  "/tiles/6z.svg",
  "/tiles/7m.svg",
  "/tiles/7p.svg",
  "/tiles/7s.svg",
  "/tiles/7z.svg",
  "/tiles/8m.svg",
  "/tiles/8p.svg",
  "/tiles/8s.svg",
  "/tiles/9m.svg",
  "/tiles/9p.svg",
  "/tiles/9s.svg",
  "/tiles/front.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then(async (keys) => {
        // Someone who used the photo reader keeps it offline: fetch the new model before dropping the old.
        const hadModel = keys.some((k) => k.startsWith("nanikiru-model-") && k !== MODEL_CACHE);
        if (hadModel && !keys.includes(MODEL_CACHE)) {
          await caches.open(MODEL_CACHE).then((c) => c.addAll(MODEL_FILES)).catch(() => {});
        }
        const keep = (await caches.has(MODEL_CACHE)) ? [CACHE, MODEL_CACHE] : [CACHE];
        // Without the new model (offline update), keep the old one rather than none.
        await Promise.all(keys.filter((k) => !keep.includes(k) && !(k.startsWith("nanikiru-model-") && keep.length === 1)).map((k) => caches.delete(k)));
      })
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  // API responses are live data: never serve them from cache.
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    // Cache first: the app opens at once from this version's shell, with no
    // connection or a weak one (a network-first request can hang for a long
    // time on poor coverage). New deploys don't come through here: every build
    // changes sw.js, the new worker precaches the new shell and its assets
    // together, and the page reloads into it (ServiceWorkerRegister).
    event.respondWith(
      caches
        .open(CACHE)
        .then((cache) => cache.match("/"))
        .then((cached) => cached || fetch(request)),
    );
    return;
  }

  if (MODEL_FILES.includes(url.pathname)) {
    event.respondWith(
      caches.open(MODEL_CACHE).then(async (cache) => {
        const hit = (await cache.match(request)) || (await caches.match(request));
        if (hit) return hit;
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      }),
    );
    return;
  }

  // Static assets (hashed Next.js chunks, tiles, icons): cache first.
  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ||
        fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        }),
    ),
  );
});
