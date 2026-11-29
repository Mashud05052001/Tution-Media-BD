/*
 * TuitionBD service worker.
 *
 * Makes the app installable and lets it open with no connection:
 *  - Page loads (navigations): network first, so a deploy is picked up on the
 *    next visit; when offline, the last cached app shell is served instead and
 *    the React router takes it from there.
 *  - /assets/*: Vite's content-hashed bundles never change under one name,
 *    so they are served from cache once fetched.
 *  - Icons and the manifest: from cache, refreshed in the background.
 *  - Everything else, including every API call (another origin), is left to
 *    the network untouched — live data is never served from a cache.
 *
 * Bump VERSION to drop the old shell cache on the next activation.
 */

const VERSION = 'v2'
const SHELL = `tbd-shell-${VERSION}`
const ASSETS = 'tbd-assets'
const MAX_ASSETS = 150

const PRECACHE = ['/', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png']

/** Every built bundle (written by vite.config.ts), so pages never visited
 *  online still open offline. A failure here must not block install. */
async function precacheBundles() {
  try {
    const list = await fetch('/precache.json', { cache: 'no-store' }).then((r) => r.json())
    const cache = await caches.open(ASSETS)
    await Promise.all(
      list.map((url) =>
        cache.match(url).then((hit) => hit || cache.add(url).catch(() => undefined)),
      ),
    )
    // Drop bundles from earlier deploys; their names never come back.
    const keep = new Set(list.map((u) => new URL(u, self.location.origin).href))
    for (const req of await cache.keys()) if (!keep.has(req.url)) await cache.delete(req)
  } catch {
    /* offline or no list — runtime caching still covers visited pages */
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) => cache.addAll(PRECACHE))
      .then(precacheBundles)
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('tbd-shell-') && k !== SHELL)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName)
  const keys = await cache.keys()
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i])
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Page loads: network first, cached shell when offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone()
            caches.open(SHELL).then((c) => c.put('/', copy))
          }
          return response
        })
        .catch(() => caches.match('/', { cacheName: SHELL }).then((r) => r || Response.error())),
    )
    return
  }

  // Hashed bundles: cache first.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone()
              caches
                .open(ASSETS)
                .then((c) => c.put(request, copy))
                .then(() => trim(ASSETS, MAX_ASSETS))
            }
            return response
          }),
      ),
    )
    return
  }

  // Icons, manifest, favicon: stale while revalidate.
  if (url.pathname.startsWith('/icons/') || /\.(webmanifest|svg|png|ico)$/.test(url.pathname)) {
    event.respondWith(
      caches.open(SHELL).then((cache) =>
        cache.match(request).then((hit) => {
          const fresh = fetch(request)
            .then((response) => {
              if (response.ok) cache.put(request, response.clone())
              return response
            })
            .catch(() => hit)
          return hit || fresh
        }),
      ),
    )
  }
})
