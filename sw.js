/* Pencraft service worker
   - The file list comes from js/manifest.js (single source of truth, shared with js/boot.js).
   - The cache name includes the manifest version: bump `version` there on every deploy.
     Because JS now lives in separate files served cache-first, an unchanged cache name would
     keep serving stale code forever. A new version installs a fresh cache and deletes the old. */
importScripts("./js/manifest.js");

const M = self.PENCRAFT_MANIFEST;
const CACHE_NAME = "pencraft-" + M.version;

const FILES_TO_CACHE = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./js/manifest.js",
  "./js/boot.js",
  ...M.css.map((f) => "./" + f),
  ...M.js.map((f) => "./" + f)
];

// Install
self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      // cache:'reload' bypasses the browser's HTTP cache. A host that sends max-age (e.g. GitHub Pages: 10 min)
      // would otherwise hand the *previous* deploy's files to the new service worker, so updates never arrived.
      return Promise.all(FILES_TO_CACHE.map((url) => cache.add(new Request(url, { cache: "reload" }))));
    })
  );
});

// Activate
self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches.keys().then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
    ])
  );
});

// Fetch
self.addEventListener("fetch", (event) => {
  const request = event.request;

  // Only cache GET requests
  if (request.method !== "GET") return;

  // For page navigation:
  // Try network first, fallback to cache.
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request, { cache: "no-cache" });   // always revalidate the page itself
          const copy = response.clone();

          event.waitUntil(
            caches.open(CACHE_NAME).then((cache) => cache.put("./index.html", copy))
          );
          return response;
        } catch {
          const cached = await caches.match("./index.html");
          return cached || Response.error();
        }
      })()
    );
    return;
  }

  // For all other files:
  // Cache first, then network.
  event.respondWith(
    (async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      const copy = response.clone();
      // Same fix as above — guarantee this write actually completes.
      event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy))
      );
      return response;
    })()
  );
});
