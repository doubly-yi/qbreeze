import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readDisplay, displayKey } from '../src/display.ts'
import { changes, displayFields, displayKeys, displayPatch, restoreDisplay } from '../src/displayData.ts'

const prefix = 'qbreeze.display.v2.'
const snapshot = (raw: unknown) => displayFields(readDisplay(raw), { mobileDense: false, desktopDense: false })
const base = snapshot({})
const hosts = ['aurora.example', 'green.example']
const keys = displayKeys(hosts, base, new Set())

test('concurrent edits to individual widths, aliases and unrelated settings commute', () => {
  const a = snapshot({ widths: { tracker: 222 }, aliases: { 'aurora.example': '极光' }, theme: 'dark' })
  const b = snapshot({ widths: { name: 480 }, aliases: { 'green.example': '绿洲' }, columns: ['name', 'size'] })
  const left = displayPatch(a, changes(base, a))
  const right = displayPatch(b, changes(base, b))
  assert.deepEqual({ ...left, ...right }, { ...right, ...left })
  const { display, save } = restoreDisplay({ ...left, ...right }, keys, base, new Set(), true)
  assert.deepEqual(display.widths, { tracker: 222, name: 480 })
  assert.deepEqual(display.aliases, { 'aurora.example': '极光', 'green.example': '绿洲' })
  assert.equal(display.theme, 'dark')
  assert.deepEqual(display.columns, ['name', 'size'])
  assert.equal(save.size, 0)
})

test('reset widths and site names stay cleared on a stale device and with a legacy backup', () => {
  const legacy = { aliases: { 'aurora.example': '极光' }, widths: { name: 400 }, dense: true }
  const stale = snapshot(legacy)
  const reset = displayPatch(base, changes(stale, base))
  for (const remote of [reset, { ...reset, [displayKey]: legacy }]) {
    const { display, save } = restoreDisplay(remote, keys, stale, new Set(), true)
    assert.deepEqual(display.widths, {})
    assert.deepEqual(display.aliases, {})
    assert.equal(save.has('aliases.aurora.example'), false)
    assert.equal(save.has('widths.name'), false)
  }
})

test('only display keys are requested and sent, including after a damaged local cache', () => {
  const pending = new Set([
    'password',
    'widths.unknown',
    'aliases.__proto__',
    'aliases.x/y',
    'overviewCollapsed',
    'theme',
  ])
  const local = { ...base, password: 'secret', overviewCollapsed: true }
  const keys = displayKeys(['https://example.com/passkey', 'user@site', '', ...hosts], local, pending)
  assert.ok(keys.includes(prefix + 'aliases.aurora.example'))
  assert.doesNotMatch(
    JSON.stringify(keys),
    /secret|passkey|password|unknown|__proto__|x\/y|user@site|overviewCollapsed/,
  )
  assert.deepEqual(displayPatch(local, pending), { [prefix + 'theme']: 'auto' })
  assert.throws(() => restoreDisplay({ [prefix + 'columns']: ['unknown'] }, keys, base, new Set(), false))
  assert.throws(() => restoreDisplay({ [prefix + 'aliases.aurora.example']: 42 }, keys, base, new Set(), false))
})

test('a lost acknowledgement does not cause another write when qB already has the pending edit', () => {
  const local = snapshot({ theme: 'dark', sort: 'name', desc: false })
  const pending = new Set(['theme', 'order', 'widths.tracker'])
  const server = {
    [prefix + 'theme']: 'dark',
    [prefix + 'order']: { desc: false, sort: 'name' },
    [prefix + 'widths.tracker']: false,
  }
  assert.equal(restoreDisplay(server, keys, local, pending, false).save.size, 0)
})
