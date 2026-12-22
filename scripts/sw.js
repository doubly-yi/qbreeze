/* This allowlist is replaced at build time. Never cache API responses or runtime HTML. */
const scope = self.registration.scope
const prefix = 'qbreeze:' + new URL(scope).pathname + ':'
const cacheName = prefix + '__REVISION__'
const files = __STATIC_ASSETS__
const assets = new Set(files.map((file) => new URL(file, scope).href))
const index = new URL('index.html', scope).href

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName)
      await Promise.all(
        [...assets].map(async (url) => {
          const res = await fetch(url, { cache: 'no-store', redirect: 'error', credentials: 'same-origin' })
          if (!res.ok || res.redirected) throw new Error('Static file unavailable')
          if (url === index) {
            const html = await res.clone().text()
            const script = files.find((file) => file.endsWith('.js'))
            if (!script || !html.includes(script) || !html.includes('<title>qBreeze</title>')) {
              throw new Error('Unexpected application shell')
            }
          } else if (res.headers.get('Content-Type')?.includes('text/html')) {
            throw new Error('Unexpected redirect')
          }
          await cache.put(url, res)
        }),
      )
      await self.skipWaiting()
    })(),
  )
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(
        keys.filter((k) => k.startsWith(prefix) && k !== cacheName).map((k) => caches.delete(k)),
      )
      await self.clients.claim()
    })(),
  )
})
self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = request.url
  if (request.mode === 'navigate') {
    if (url !== scope && url !== index) return
    event.respondWith(
      fetch(request).catch(async (error) => {
        const fallback = await (await caches.open(cacheName)).match(index)
        if (fallback) return fallback
        throw error
      }),
    )
    return
  }
  if (!assets.has(url) || url === index) return
  event.respondWith(
    (async () => {
      const cached = await (await caches.open(cacheName)).match(url)
      return cached || fetch(request)
    })(),
  )
})
