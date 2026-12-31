// L'app si apre anche senza rete e si aggiorna da sola: prima la rete, poi la copia. GitHub non passa di qui.
const PREFISSO = "pingpong-app-", CACHE = `${PREFISSO}v15`;
const FILE = ["./", "css/app.css", "js/app.js", "js/calc.js", "js/repo.js", "js/disegni.js", "manifest.webmanifest", "icons/fiche-rossa-192.png",
  "fonts/archivo-latin.woff2"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILE.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));
// sullo stesso dominio ci sono altre app, con le loro copie: si tocca solo il proprio prefisso
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith(PREFISSO) && x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  const chiave = e.request.mode === "navigate" ? "./" : e.request;
  e.respondWith(fetch(e.request.mode === "navigate" ? e.request : new Request(e.request, { cache: "no-cache" })).then((r) => {
    if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(chiave, c)).catch(() => {}); }
    return r;
  }).catch(async () => (await (await caches.open(CACHE)).match(chiave)) || Response.error()));
});
