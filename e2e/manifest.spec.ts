import { test, expect } from '@playwright/test'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

// A reverse proxy may require its session cookie for static files as well as the API.
// Exercise the browser's manifest loader. A plain fetch alone can hide this failure.
test('反向代理要求登录时，浏览器能带着同源会话读取主屏幕清单', async ({ browserName, page, request }) => {
  const html = await (await request.get('/')).text()
  const manifest = await (await request.get('/manifest.webmanifest')).text()
  const link = html.match(/<link\b[^>]*\brel="manifest"[^>]*>/)?.[0]
  expect(link).toBeTruthy()
  const accesses: number[] = []
  const server = createServer((req, res) => {
    if (req.url === '/ui/') {
      res.writeHead(200, {
        'Content-Type': 'text/html',
        'Set-Cookie': 'demoProxy=active; HttpOnly; Path=/ui/; SameSite=Lax',
      })
      res.end(`<!doctype html><html><head>${link}</head><body>qBreeze</body></html>`)
      return
    }
    if (req.url === '/ui/manifest.webmanifest') {
      if (!req.headers.cookie?.includes('demoProxy=active')) {
        accesses.push(302)
        res.writeHead(302, { Location: '/signin' }).end()
        return
      }
      accesses.push(200)
      res.writeHead(200, { 'Content-Type': 'application/manifest+json' }).end(manifest)
      return
    }
    res.writeHead(200, { 'Content-Type': 'text/html' }).end('<html>Sign in</html>')
  })
  await new Promise<void>((ok, fail) => {
    server.once('error', fail).listen(0, '127.0.0.1', ok)
  })
  try {
    const root = `http://127.0.0.1:${(server.address() as AddressInfo).port}/ui/`
    await page.goto(root)
    if (browserName === 'chromium') {
      const cdp = await page.context().newCDPSession(page)
      const result = await cdp.send('Page.getAppManifest')
      expect(accesses).toContain(200)
      expect(accesses).not.toContain(302)
      expect(result.url).toBe(root + 'manifest.webmanifest')
      expect(JSON.parse(result.data || '{}')).toMatchObject({ name: 'qBreeze', display: 'standalone' })
    }
    const declared = page.locator('link[rel="manifest"]')
    await expect(declared).toHaveAttribute('crossorigin', 'use-credentials')
    expect(await declared.evaluate((el: HTMLLinkElement) => el.href)).toBe(root + 'manifest.webmanifest')
  } finally {
    server.closeAllConnections()
    server.close()
  }
})
