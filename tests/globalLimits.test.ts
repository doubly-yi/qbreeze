import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Api } from '../src/api.ts'
import { limitInput, speedMode, saveGlobalLimits } from '../src/globalLimits.ts'

function server(modes: string[], readback = ['2048', '4096']) {
  const calls: string[] = []
  const api = new Api(async (url, opts) => {
    const path = url.slice(url.lastIndexOf('/') + 1)
    calls.push(opts.method === 'POST' ? path + '?' + opts.body : path)
    if (path === 'speedLimitsMode') return new Response(modes.shift() ?? 'unknown')
    if (path === 'uploadLimit' || path === 'downloadLimit') return new Response(readback.shift())
    return new Response('')
  })
  return { api, calls }
}

test('missing mode or limit is distinct from regular mode and unlimited', () => {
  for (const x of [undefined, null, '', ' ', NaN, -2, 'default']) {
    assert.equal(limitInput(x), '')
    assert.equal(speedMode(x), null)
  }
  assert.equal(speedMode(false), '0')
  assert.equal(speedMode('1'), '1')
  assert.equal(limitInput(-1), '0')
  assert.equal(limitInput('0'), '0')
  assert.equal(limitInput(1536), '1.5')
})

test('no write when the server changed mode or failed to report the mode', async () => {
  for (const mode of ['1', 'unknown', '']) {
    const { api, calls } = server([mode])
    await assert.rejects(saveGlobalLimits(api, '0', { dl: '0', up: '0' }, { dl: '2', up: '0' }), /模式/)
    assert.deepEqual(calls, ['speedLimitsMode'])
  }
})

test('a schedule change between writes protects the second mode and keeps the verified first edit', async () => {
  const { api, calls } = server(['0', '1'])
  const initial = { dl: '0', up: '0' }
  await assert.rejects(saveGlobalLimits(api, '0', initial, { dl: '2', up: '4' }), /模式已变化/)
  assert.deepEqual(calls, [
    'speedLimitsMode',
    'setDownloadLimit?limit=2048',
    'downloadLimit',
    'speedLimitsMode',
  ])
  assert.deepEqual(initial, { dl: '2', up: '0' })
})

test('validate both directions before writing, including tiny positive limits that would round to zero', async () => {
  const { api, calls } = server(['0'])
  for (const value of ['', ' ', '-1', '0.0001', '1e-999', '1e100', 'Infinity', 'n/a']) {
    await assert.rejects(saveGlobalLimits(api, '0', { dl: '1', up: '1' }, { dl: '2', up: value }), /限速/)
  }
  await saveGlobalLimits(api, '0', { dl: '0', up: '1' }, { dl: '0.0', up: '1.00001' })
  assert.deepEqual(calls, [])
})

test('only an explicitly changed known direction can be set to unlimited and empty read-back is not zero', async () => {
  const { api, calls } = server(['1', '1'], ['', '-1'])
  const initial = { dl: '', up: '2' }
  await assert.rejects(saveGlobalLimits(api, '1', initial, { dl: '', up: '0' }), /未生效/)
  assert.equal(initial.up, '2')
  await saveGlobalLimits(api, '1', initial, { dl: '', up: '0' })
  assert.equal(initial.up, '0')
  assert.deepEqual(calls, [
    'speedLimitsMode',
    'setUploadLimit?limit=0',
    'uploadLimit',
    'speedLimitsMode',
    'setUploadLimit?limit=0',
    'uploadLimit',
  ])
})
