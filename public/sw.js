const SHELL_CACHE = 'stillform-shell-v3';
const RUNTIME_CACHE = 'stillform-runtime-v3';
const FONT_CACHE = 'stillform-fonts-v1';
const MODEL_CACHE = 'stillform-models-v1';

const KEEP_CACHES = new Set([SHELL_CACHE, RUNTIME_CACHE, FONT_CACHE, MODEL_CACHE]);

const BASE_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './favicon.svg',
];

async function precacheFromManifest(onProgress) {
  const cache = await caches.open(SHELL_CACHE);
  let urls = [...BASE_SHELL];

  try {
    const resp = await fetch('./precache-manifest.json', { cache: 'no-store' });
    if (resp.ok) {
      const data = await resp.json();
      if (Array.isArray(data?.assets)) {
        // Cache app shell, JS, CSS, and images automatically; skip 30MB WASM unless requested separately
        const core = data.assets.filter((u) => !String(u).endsWith('.wasm'));
        urls = Array.from(new Set([...BASE_SHELL, ...core]));
      }
    }
  } catch {
    // Dev mode or offline: fall back to BASE_SHELL
  }

  let cached = 0;
  let processed = 0;
  const total = urls.length;
  for (const url of urls) {
    try {
      const existing = await cache.match(url);
      if (existing) {
        cached++;
      } else {
        const res = await fetch(url, { credentials: 'same-origin' });
        if (res.ok) {
          await cache.put(url, res);
          cached++;
        }
      }
    } catch {
      // Skip unreachable asset gracefully so offline install still succeeds
    }
    processed++;
    if (onProgress) onProgress(processed, total);
  }
  return { cached, total };
}

self.addEventListener('install', (event) => {
  event.waitUntil(precacheFromManifest().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !KEEP_CACHES.has(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  const type = event.data?.type;
  if (type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (type === 'PRECACHE_ALL') {
    const port = event.ports?.[0];
    event.waitUntil(
      precacheFromManifest((cached, total) => {
        if (port) port.postMessage({ cached, total, done: false });
      }).then((summary) => {
        if (port) port.postMessage({ ...summary, done: true });
      }),
    );
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Cache Google Fonts stylesheets & font files for crisp offline typography
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.open(FONT_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const network = fetch(request)
          .then((res) => {
            if (res.ok) cache.put(request, res.clone());
            return res;
          })
          .catch(() => cached);
        return cached || network;
      }),
    );
    return;
  }

  // Serve cached optional face_landmarker.task offline if downloaded by user
  if (url.pathname.endsWith('face_landmarker.task')) {
    event.respondWith(
      caches.open(MODEL_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        return fetch(request);
      }),
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Navigation requests: network-first, fall back to cached app shell
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((c) => c.put('./index.html', copy));
          }
          return response;
        })
        .catch(async () => (await caches.match('./index.html')) || (await caches.match('./'))),
    );
    return;
  }

  // Hashed static assets & images: cache-first, falling back to network + runtime cache
  event.respondWith(
    caches.match(request).then(async (cached) => {
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response.ok && (url.pathname.includes('/assets/') || url.pathname.endsWith('.png') || url.pathname.endsWith('.jpg') || url.pathname.endsWith('.svg') || url.pathname.endsWith('.wasm') || url.pathname.endsWith('.js'))) {
          const copy = response.clone();
          caches.open(RUNTIME_CACHE).then((c) => c.put(request, copy));
        }
        return response;
      } catch {
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      }
    }),
  );
});
