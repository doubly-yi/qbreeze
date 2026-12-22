import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { columns } from '../src/columns.ts'
import { settings } from '../src/settings.ts'

test('public feature inventory matches the UI source and has separate exclusions', () => {
  const summary = execFileSync(process.execPath, ['scripts/audit.mjs'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  assert.match(summary, /97\/104/)
  assert.match(summary, /7 excluded/)
  assert.equal(Object.keys(columns).length, 77)
  assert.equal(settings.length, 223)
  assert.equal(settings.filter((field) => !field.readonly).length, 204)
})
