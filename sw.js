/* Service worker for A Secret Place for Us.
   - App files: network first (so updates arrive on the next open), cached copy when offline.
   - Fonts and library scripts: cached after first use.
   - Supabase (login, database, private photos) is NEVER cached or touched here. */
const VERSION = "lpfu-v1";
const SHELL = ["./", "index.html", "offline.html", "styles.css", "intro.css", "scrapbook.css", "bucket.css",
  "config.js", "script.js", "scrapbook.js", "bucket.js", "intro.js", "lock.js", "pwa.js", "proposal.css", "proposal.js", "manifest.webmanifest",
  "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "icons/apple-touch-icon.png"];
const LIBS = ["https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js",
  "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await Promise.all([...SHELL, ...LIBS].map(url => cache.add(url).catch(() => {}))); // one missing file must not block install
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== VERSION) await caches.delete(key);
    await self.clients.claim();
  })());
});

async function networkFirst(req, fallback) {
  const cache = await caches.open(VERSION);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    return (await cache.match(req, { ignoreSearch: true })) || (fallback && (await cache.match(fallback))) || Response.error();
  }
}
async function cacheFirst(req) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(req);
  if (hit) return hit;
  try {
    const res = await fetch(req);
    if (res.ok || res.type === "opaque") cache.put(req, res.clone());
    return res;
  } catch { return Response.error(); }
}

self.addEventListener("fetch", event => {
  const req = event.request, url = new URL(req.url);
  if (req.method !== "GET") return;
  if (url.hostname.endsWith(".supabase.co")) return; // private data and photos: always straight to the network
  if (req.mode === "navigate") { event.respondWith(networkFirst("index.html", "offline.html")); return; }
  if (url.origin === location.origin) { event.respondWith(networkFirst(req)); return; }
  if (LIBS.includes(req.url) || url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") event.respondWith(cacheFirst(req));
});
