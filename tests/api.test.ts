import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as client from '../src/api.ts'
const a = 'a'.repeat(40),
  b = 'b'.repeat(40)
function capture(response: Response) {
  const calls: { url: string; opts: RequestInit }[] = []
  const api = new client.Api(async (url, opts) => {
    calls.push({ url, opts })
    return response.clone()
  })
  return { api, calls }
}
test('polling obeys a subpath and bypasses cache, and credentials never go in a URL', async () => {
  const { api, calls } = capture(Response.json({ rid: 123 }))
  const r = await api.get('sync/maindata', { rid: 0 })
  assert.equal(r.rid, 123)
  assert.equal(calls[0].url, './api/v2/sync/maindata?rid=0')
  assert.equal(calls[0].opts.cache, 'no-store')
  assert.equal(calls[0].opts.credentials, 'same-origin')
  await api.post('auth/login', { username: 'A', password: '中文$&+' })
  assert.equal(calls[1].url, './api/v2/auth/login')
  assert.equal(calls[1].opts.method, 'POST')
  assert.equal(new URLSearchParams(String(calls[1].opts.body)).get('password'), '中文$&+')
  await assert.rejects(api.get('https://example.org/endpoint'), /接口/)
  assert.equal(calls.length, 2)
})
test('a qB failure, session expiry and an HTML login redirect cannot masquerade as success', async () => {
  for (const [r, msg] of [
    [new Response('Fails.'), /拒绝/],
    [new Response('Forbidden', { status: 403 }), /登录/],
    [new Response('<html>Login</html>', { headers: { 'Content-Type': 'text/html' } }), /网页/],
    [new Response('invalid https://example.org/passkey', { status: 409 }), /冲突/],
  ] as const) {
    const { api, calls } = capture(r)
    await assert.rejects(
      api.post('torrents/start', { hashes: a }),
      (e) => e instanceof client.ApiError && msg.test(e.message) && !e.message.includes('passkey'),
    )
    assert.equal(calls.length, 1)
  }
})
test('delete only explicit unique IDs, always pass a boolean and preserve qB preferences', async () => {
  const { api, calls } = capture(new Response(''))
  for (const ids of [[], ['all'], [''], [a + '|' + b]]) await assert.rejects(api.delete(ids, false))
  await api.delete([a, b, a], false)
  await api.delete([b], true)
  assert.equal(calls.length, 2)
  assert.equal(calls[0].url, './api/v2/torrents/delete')
  assert.equal(String(calls[0].opts.body), `hashes=${a}%7C${b}&deleteFiles=false`)
  assert.equal(String(calls[1].opts.body), `hashes=${b}&deleteFiles=true`)
})
test('mixed URL and .torrent uploads share one form, omit empty options and report partial success', async () => {
  const { api, calls } = capture(Response.json({ success_count: 1, failure_count: 1, pending_count: 1 }))
  const urls = '  magnet:?xt=urn:btih:' + a + '\r\n\nhttps://example.org/a.torrent  '
  const files = [new File(['a'], 'a.torrent'), new File(['b'], 'b.torrent')]
  const result = await api.add({
    urls,
    files,
    options: { category: '测试', stopped: false, savepath: undefined },
  })
  const body = calls[0].opts.body as FormData
  assert.equal(body.getAll('torrents').length, 2)
  assert.equal(body.get('urls'), urls.trim().replace(/\r\n\n/, '\n'))
  assert.equal(body.get('category'), '测试')
  assert.equal(body.get('stopped'), 'false')
  assert.equal(body.has('savepath'), false)
  assert.equal(result.failed, 1)
  assert.equal(result.pending, 1)
  assert.equal(result.added, 1)
  await assert.rejects(api.add({ urls: ' ', files: [], options: {} }))
  assert.equal(calls.length, 1)
})
test('selecting files must use the parsed metadata source and numeric priorities', async () => {
  const { api, calls } = capture(new Response('Ok.'))
  await api.add({
    urls: '',
    files: [new File(['a'], 'foo.torrent')],
    options: {},
    parsed: { source: a, priorities: [1, 0, 6] },
  })
  const body = calls[0].opts.body as FormData
  assert.equal(body.get('urls'), a)
  assert.equal(body.get('filePriorities'), '1,0,6')
  assert.ok(!body.has('torrents'))
})
test('preference diffs are bounded to known fields and ignore unchanged nested values', () => {
  const data = { a: 1, b: false, paths: { a: '/downloads' }, token: 'secret' }
  assert.deepEqual(
    client.changes(data, { a: 0, b: false, paths: { a: '/downloads' }, token: 'leaked', c: 1 }, [
      'a',
      'b',
      'paths',
      'c',
    ]),
    { a: 0 },
  )
})
