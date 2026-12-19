// Offline support: app files are cached, data is fetched fresh when online (falls back to cache offline).
const CACHE = "owpa-v20";
const SHELL = ["./", "index.html", "style.css?v=20", "app.js?v=20", "engine.js?v=20", "analysis.js?v=20", "fx.js?v=20", "select.js?v=20", "kit.js?v=20", "auth.js?v=20", "config.js?v=20", "brand/mark.svg",
  "data/ow-data.json", "data/map-images.json", "data/wiki-matchups.json", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return; // portraits and map art go straight to the network
  const fresh = url.pathname.includes("/data/") || url.pathname.endsWith("/config.js") || e.request.mode === "navigate"; // config.js can change without a version bump
  if (fresh) {
    // config.js skips the browser's HTTP cache too, so a new key or URL shows up on the next load.
    const req = url.pathname.endsWith("/config.js") ? new Request(e.request, { cache: "no-store" }) : e.request;
    e.respondWith(fetch(req).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: false }).then((r) => r || caches.match("index.html"))));
  } else {
    e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return res; })));
  }
});
