import { test } from 'node:test'
import assert from 'node:assert/strict'
import { settings, diffSettings } from '../src/settings.ts'
import { normalizeSubnet } from '../src/protected.ts'
import {
  protectedSections,
  protectedPatch,
  protectedKeys,
  protectedConflicts,
  passwordPatch,
} from '../src/protected.ts'

test('all writable qB settings have either a regular, isolated or API-key editor', () => {
  const separate = Object.values(protectedSections).flatMap((s) => s.keys)
  assert.equal(new Set(separate).size, 16)
  assert.equal(separate.length, 16)
  const skipped = settings.filter((s) => s.readonly && !protectedKeys.has(s.key) && s.key !== 'web_ui_api_key')
  assert.deepEqual(skipped.map((s) => s.key).sort(), ['add_trackers_url_list', 'current_interface_name'])
  assert.ok(separate.every((k) => settings.some((s) => s.key === k && s.section && !s.regular && !s.readonly)))
})
test('protected changes are opt-in per section and strictly typed', () => {
  const prefs = {
    ssrf_mitigation: false,
    ignore_ssl_errors: true,
    web_ui_port: 8080,
    web_ui_custom_http_headers: 'private',
    autorun_program: 'sensitive',
    web_ui_api_key: 'private',
  }
  const draft = {
    ...prefs,
    ssrf_mitigation: true,
    web_ui_custom_http_headers: 'other',
    autorun_program: 'changed',
    web_ui_api_key: 'x',
    unknown: 'bad',
  }
  assert.deepEqual(diffSettings(prefs, draft), {})
  assert.deepEqual(protectedPatch('requests', prefs, draft), { ssrf_mitigation: true })
  assert.throws(() => protectedPatch('requests', prefs, { ssrf_mitigation: 'true' }), /无效/)
  assert.ok(protectedConflicts('requests', prefs, { ...prefs, ignore_ssl_errors: false }))
  assert.ok(!protectedConflicts('requests', prefs, { ...prefs, web_ui_port: 8081 }))
  assert.throws(
    () => protectedPatch('headers', prefs, { web_ui_custom_http_headers: 'missing-separator' }),
    /响应头/,
  )
  assert.throws(
    () =>
      protectedPatch('programs', { autorun_enabled: false, autorun_program: '' }, { autorun_enabled: true }),
    /命令/,
  )
  assert.deepEqual(
    protectedPatch(
      'programs',
      { autorun_enabled: true, autorun_program: 'unchanged' },
      { autorun_enabled: false },
    ),
    { autorun_enabled: false },
  )
})
test('new password is write-only and must be confirmed, validation messages never include input', () => {
  assert.throws(() => passwordPatch('abc', 'abc'), /至少/)
  assert.throws(() => passwordPatch('sample-1', 'sample-2'), /一致/)
  assert.deepEqual(passwordPatch('sample only', 'sample only'), { web_ui_password: 'sample only' })
})
test('convert IPs to qB subnet notation and reject malformed or ambiguous entries before submitting', () => {
  assert.equal(normalizeSubnet('192.0.2.8'), '192.0.2.8/32')
  assert.equal(normalizeSubnet('2001:0db8::'), '2001:db8::/128')
  assert.equal(normalizeSubnet('2001:db8::/48'), '2001:db8::/48')
  assert.equal(normalizeSubnet('192.0.2.0/24'), '192.0.2.0/24')
  for (const item of [
    '127.0',
    '192.0.2.256',
    '127.00.0.1',
    '::1/129',
    'CIDR',
    '::/1/2',
    '0.0.0.0/33',
    '::1/64',
    '192.0.2.9/24',
  ])
    assert.throws(() => normalizeSubnet(item), /子网/)
})
