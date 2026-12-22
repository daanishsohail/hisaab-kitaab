// App ki files offline ke liye. Naya version pehle network se, warna cache se.
const CACHE = "hisaab-v4";
const FILES = ["./", "style.css", "app.js", "store.js", "scene.js", "config.js", "manifest.webmanifest", "icons/icon-192.png",
  "vendor/three.module.min.js", "vendor/RoomEnvironment.js", "vendor/supabase.js", "vendor/saira.woff2"];
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" }))))); });
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  // Sirf apne purane cache hatao; isi domain par doosri apps bhi hain.
  for (const k of await caches.keys()) if (k.startsWith("hisaab-") && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (e.request.url.includes("/vendor/")) { const hit = await cache.match(e.request); if (hit) return hit; }
    try {
      const res = await fetch(e.request.url, { cache: "no-cache" }); // purani file na atke
      if (res.ok) cache.put(e.request, res.clone());
      return res;
    } catch {
      return (await cache.match(e.request, { ignoreSearch: true })) || (e.request.mode === "navigate" ? cache.match("./") : Response.error());
    }
  })());
});
