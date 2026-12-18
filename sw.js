// Mulighetsstudie: appen kan installeres og starter selv uten nett (sist lagrede versjon).
// Nettverket først for appens egne filer, så nye versjoner kommer med en gang. Kartdata hentes alltid fra nettet.
const CACHE = "mulighetsstudie-v1";
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png"];
const LIBS = /^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|fonts\.(googleapis|gstatic)\.com)\//;
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url), own = u.origin === location.origin;
  if (own) {
    e.respondWith(
      fetch(r)
        .then((res) => {
          if (res.ok) {
            const cl = res.clone();
            caches.open(CACHE).then((c) => c.put(r, cl));
          }
          return res;
        })
        .catch(() => caches.match(r, { ignoreSearch: !0 }).then((m) => m || caches.match("./index.html"))),
    );
  } else if (LIBS.test(r.url)) {
    e.respondWith(caches.match(r).then((m) => m || fetch(r).then((res) => {
          if (res.ok || res.type === "opaque") {
            const cl = res.clone();
            caches.open(CACHE).then((c) => c.put(r, cl));
          }
          return res;
        })));
  }
});
