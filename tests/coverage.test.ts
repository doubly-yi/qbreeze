import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { columns } from '../src/columns.ts'
import { settings } from '../src/settings.ts'

test('public feature inventory covers the native UI and the additional Web API actions', () => {
  const summary = execFileSync(process.execPath, ['scripts/audit.mjs'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  assert.match(summary, /104\/104/)
  assert.match(summary, /123\/123/)
  assert.match(summary, /0 excluded/)
  assert.equal(Object.keys(columns).length, 77)
  assert.equal(settings.length, 223)
  assert.equal(settings.filter((field) => field.regular).length, 204)
  assert.equal(settings.filter((field) => field.section).length, 16)
  assert.equal(settings.filter((field) => !field.readonly).length, 221)
})
