import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  cookiePayload,
  sameCookies,
  readCookies,
  editCookie,
  localDate,
  unixDate,
  pluginSource,
  mailReady,
  publicPrefs,
} from '../src/admin.ts'

const item = {
  domain: '.example.test',
  name: 'session',
  path: '/',
  value: 'mock+hello%20q=',
  expirationDate: -1,
}

test('session cookies omit expiration on write, local time values preserve seconds', () => {
  const other = { ...item, name: 'other', expirationDate: 1954111017 }
  const cookies = readCookies([item, other])
  assert.equal(localDate(item.expirationDate), '')
  assert.equal(unixDate(''), -1)
  assert.equal(unixDate(localDate(other.expirationDate)), other.expirationDate)
  assert.throws(() => unixDate('2027-02-31T11:25'), /时间/)
  const body = JSON.parse(cookiePayload(cookies))
  assert.equal(Object.hasOwn(body[0], 'expirationDate'), false)
  assert.deepEqual(body[1], other)
  assert.ok(sameCookies(cookies, [other, item]))
  assert.ok(!sameCookies(cookies, [other, { ...item, value: 'changed' }]))
  assert.ok(!sameCookies(cookies, [other, { ...item, expirationDate: 0 }]))
  assert.ok(!sameCookies(cookies, [other, other]))
})
test('invalid server records are never silently dropped or overwritten', () => {
  for (const data of [
    false,
    {},
    [{ name: 'partial' }],
    [{ ...item, expirationDate: 'bad' }],
    [{ ...item, secure: true }],
  ]) {
    assert.throws(() => readCookies(data), /Cookie/)
  }
  const [result] = readCookies([{ ...item, value: 'cafÃ©' }])
  assert.equal(result.value, 'café')
  assert.throws(() => readCookies([{ ...item, value: '\xff' }]), /Cookie/)
  const original = [item]
  assert.throws(() => editCookie(original, -1, { ...item, domain: '.Example.test' }), /已存在/)
  assert.throws(() => editCookie(original, 0, { ...item, domain: 'https://www.example.test' }), /域名/)
  assert.throws(() => editCookie(original, 0, { ...item, path: 'abc' }), /路径/)
  assert.throws(() => editCookie(original, 0, { ...item, name: 'my cookie' }), /名称/)
  assert.throws(() => editCookie(original, 0, { ...item, value: 'ab\ncd' }), /值/)
  const next = editCookie(original, 0, { ...item, value: '' })
  assert.equal(next[0].value, '')
  assert.equal(original[0].value, item.value)
  assert.deepEqual(editCookie(original, 0, null), [])
})
test('one trusted plugin source per confirmation, with server paths and HTTPS supported', () => {
  for (const bad of [
    'http://unsafe.example/test.py',
    'ftp://unsafe.example/test.py',
    './demo.py',
    '/tmp/file.txt',
    '/tmp/f.py|/tmp/g.py',
    'https://user:pass@demo.example/x.py',
    'https://demo.example/a\nb.py',
    '//other.example/test.py',
  ]) {
    assert.throws(() => pluginSource(bad), /来源|HTTPS|地址/)
  }
  const link = pluginSource('  https://plugins.example/qb/demo.py?foo=bar&x=yes  ')
  assert.equal(link.source, 'https://plugins.example/qb/demo.py?foo=bar&x=yes')
  assert.ok(!link.label.includes('bar'))
  assert.equal(link.name, 'demo')
  assert.equal(pluginSource('/data/Plug ins/demo_plugin.py').name, 'demo_plugin')
  assert.equal(pluginSource('C:\\Plugins\\addon.py').name, 'addon')
})
test('test mail requires saved delivery settings and broadly shared preferences exclude credentials', () => {
  const saved = {
    mail_notification_enabled: true,
    mail_notification_sender: 'notify@example.test',
    mail_notification_email: 'demo@example.test',
    mail_notification_smtp: 'localhost:2525',
  }
  assert.equal(mailReady(saved), true)
  for (const k of Object.keys(saved)) assert.equal(mailReady({ ...saved, [k]: '' }), false)
  const prefs = {
    ...saved,
    save_path: '/test',
    web_ui_api_key: 'private',
    proxy_password: 'secret',
    autorun_program: 'private',
    web_ui_username: 'private',
    web_ui_custom_http_headers: 'secret',
    unknown: 'private',
  }
  assert.deepEqual(publicPrefs(prefs), { save_path: '/test' })
  assert.equal(prefs.web_ui_api_key, 'private')
})
