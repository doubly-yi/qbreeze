import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { syncWorker } from '../src/worker.ts'

test('iOS install has local standalone metadata, icons in real PNG sizes, and a relative scope', () => {
  const html = readFileSync('index.html', 'utf8')
  assert.match(html, /name="apple-mobile-web-app-capable" content="yes"/)
  assert.match(html, /name="apple-mobile-web-app-status-bar-style" content="default"/)
  assert.match(html, /name="viewport"[^>]+viewport-fit=cover/)
  assert.match(html, /rel="apple-touch-icon" href="\.\/apple-touch-icon\.png"/)
  const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'))
  assert.match(html, /<title>微风<\/title>/)
  assert.match(html, /name="apple-mobile-web-app-title" content="微风"/)
  assert.equal(manifest.name, '微风')
  assert.equal(manifest.short_name, '微风')
  assert.equal(manifest.display, 'standalone')
  assert.equal(manifest.scope, './')
  assert.equal(manifest.start_url, './')
  for (const [file, pixels] of [
    ['apple-touch-icon.png', 180],
    ['icon-192.png', 192],
    ['icon-512.png', 512],
  ] as const) {
    const png = readFileSync('public/' + file)
    assert.equal(png.readUInt32BE(16), pixels)
    assert.equal(png.readUInt32BE(20), pixels)
  }
  assert.equal(
    manifest.icons.some((v: { purpose: string }) => v.purpose === 'maskable'),
    true,
  )
})
test('service worker never intercepts API, foreign URLs, query strings or mutations, and network wins on navigation', async () => {
  const events: Record<string, (e: any) => void> = {}
  const cacheNames: string[] = []
  const shell = new Response('offline')
  const script = readFileSync('scripts/sw.js', 'utf8')
    .replace('__STATIC_ASSETS__', JSON.stringify(['index.html', 'assets/app.js', 'icon.svg']))
    .replace('__REVISION__', 'test')
  const scope = 'https://example.test/nested/'
  let online = true
  const env = {
    URL,
    Request,
    Response,
    self: {
      registration: { scope },
      addEventListener: (k: string, f: () => void) => (events[k] = f),
      clients: { claim: () => {} },
      skipWaiting: () => {},
    },
    caches: {
      open: async (k: string) => {
        cacheNames.push(k)
        return { match: () => shell }
      },
      match: () => shell,
    },
    fetch: async () => {
      if (!online) throw new Error('offline')
      return new Response('live')
    },
  }
  runInNewContext(script, env)
  function ask(path: string, method = 'GET', mode = 'cors') {
    let intercepted: Promise<Response> | undefined
    events.fetch({
      request: { method, mode, url: new URL(path, scope).href },
      respondWith: (r: Promise<Response>) => (intercepted = r),
    })
    return intercepted
  }
  for (const path of [
    'api/v2/sync/maindata',
    'api/v2/torrents/export?hash=x',
    'trackers.json',
    './?magnet=a',
    'other',
    'https://other.test/nested/assets/app.js',
  ]) {
    assert.equal(ask(path), undefined)
  }
  assert.equal(ask('assets/app.js', 'POST'), undefined)
  assert.equal(ask('api/v2/app/preferences', 'GET', 'navigate'), undefined)
  assert.equal(ask('?login=1', 'GET', 'navigate'), undefined)
  assert.equal(await (await ask('./', 'GET', 'navigate'))?.text(), 'live')
  online = false
  assert.equal(await (await ask('./', 'GET', 'navigate'))?.text(), 'offline')
})

test('an authenticated launch checks an existing worker, leaving other scopes and pending installs alone', async () => {
  const root = 'https://example.test/qb/'
  const calls: string[] = []
  const current = {
    scope: root,
    active: { scriptURL: root + 'sw.js' },
    update: async () => calls.push('update'),
  }
  let registration: unknown
  const workers = {
    getRegistration: async () => registration,
    register: async (url: string, options: RegistrationOptions) => {
      assert.equal(new URL(url, root).href, root + 'sw.js')
      assert.equal(new URL(options.scope!, root).href, root)
      assert.equal(options.updateViaCache, 'none')
      calls.push('register')
    },
  } as unknown as ServiceWorkerContainer

  for (const existing of [
    undefined,
    { ...current, scope: 'https://example.test/' },
    { ...current, active: { scriptURL: root + 'other.js' } },
    current,
    { ...current, installing: {} },
    { ...current, waiting: {} },
  ]) {
    registration = existing
    await syncWorker(workers, root + 'index.html')
  }
  assert.deepEqual(calls, ['register', 'register', 'register', 'update'])
})
