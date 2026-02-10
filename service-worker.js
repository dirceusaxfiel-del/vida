/* service-worker.js */
const CACHE_NAME = "vigiai-orai-v1";

/* App Shell para uso offline básico */
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./service-worker.js",
  "./icon-512.png",
  "./icon-512-maskable.png"
];

/* Hosts das APIs do Evangelho (network-first) */
const API_HOSTS = [
  "liturgiadiaria.site",
  "liturgia.up.railway.app",
  "api-liturgia-diaria.vercel.app"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => k !== CACHE_NAME && caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Network-first para as APIs do Evangelho
  if (API_HOSTS.includes(url.host)) {
    event.respondWith(networkFirst(req));
    return;
  }

  // Navegação (HTML): cache-first
  if (req.mode === "navigate" || (req.method === "GET" && req.headers.get("accept")?.includes("text/html"))) {
    event.respondWith(cacheFirst(req));
    return;
  }

  // Estáticos: cache-first com atualização em BG
  event.respondWith(cacheFirst(req, { backgroundUpdate: true }));
});

async function networkFirst(request) {
  try {
    const fresh = await fetch(request);
    const cache = await caches.open(CACHE_NAME);
    cache.put(request, fresh.clone());
    return fresh;
  } catch (err) {
    const cacheMatch = await caches.match(request);
    if (cacheMatch) return cacheMatch;
    if (request.headers.get("accept")?.includes("application/json")) {
      return new Response(JSON.stringify({ error: "offline", message: "Sem conexão. Tente novamente mais tarde." }), {
        headers: { "Content-Type": "application/json" }, status: 503
      });
    }
    return new Response("Offline. Tente novamente quando houver conexão.", { status: 503 });
  }
}

async function cacheFirst(request, { backgroundUpdate = false } = {}) {
  const cached = await caches.match(request);
  if (cached) {
    if (backgroundUpdate) {
      fetch(request).then(async (fresh) => {
        const cache = await caches.open(CACHE_NAME);
        cache.put(request, fresh);
      }).catch(() => {});
    }
    return cached;
  }
  const fresh = await fetch(request);
  const cache = await caches.open(CACHE_NAME);
  cache.put(request, fresh.clone());
  return fresh;
}