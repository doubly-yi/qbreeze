import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as m from '../src/settings.ts'
test('typed preferences map over 90% of the 223 qB 5.2.3 keys and exclude secret and command output', () => {
  const editable = m.settings.filter((setting) => !setting.readonly)
  assert.ok(editable.length >= 201)
  assert.equal(new Set(m.settings.map((s) => s.key)).size, m.settings.length)
  for (const f of m.settings) assert.ok(f.label && f.group)
  assert.ok(
    editable.every(
      (s) =>
        ![
          'web_ui_api_key',
          'autorun_program',
          'autorun_on_torrent_added_program',
          'python_executable_path',
        ].includes(s.key),
    ),
  )
})
test('only changed application keys may flow to the server, even if draft data is polluted', () => {
  const original = {
    dht: true,
    proxy_password: 'hidden',
    unknown: 'raw',
    autorun_program: 'never',
    web_ui_api_key: 'hidden',
  }
  const draft = { ...original, dht: false, unknown: 'edited', autorun_program: 'bad', web_ui_api_key: 'oops' }
  assert.deepEqual(m.diffSettings(original, draft), { dht: false })
})
test('schedule hours and minutes must be sent together, speed input uses KiB/s', () => {
  const original = { schedule_from_min: 30, schedule_from_hour: 11, dl_limit: 2048, alt_up_limit: 1250 }
  const draft = m.settingsDraft(original)
  assert.equal(draft.dl_limit, 2)
  draft.dl_limit = 100
  draft.schedule_from_min = 0
  assert.deepEqual(m.diffSettings(original, draft), {
    dl_limit: 102400,
    schedule_from_hour: 11,
    schedule_from_min: 0,
  })
  draft.schedule_from_hour = 25
  assert.throws(() => m.diffSettings(original, draft), /小时/)
})
test('share rule enables with a concrete value and rejects invalid or empty numeric entries', () => {
  const original = { max_ratio_enabled: false, max_ratio: -1, listen_port: 8000 }
  assert.throws(() => m.diffSettings(original, { ...original, max_ratio_enabled: true }), /分享率/)
  assert.deepEqual(m.diffSettings(original, { ...original, max_ratio_enabled: true, max_ratio: 1.5 }), {
    max_ratio_enabled: true,
    max_ratio: 1.5,
  })
  assert.throws(() => m.diffSettings(original, { ...original, listen_port: '' }), /端口/)
  assert.throws(() => m.diffSettings(original, { ...original, listen_port: 70000 }), /端口/)
})
test('conflict detection protects values changed externally while an editor is open', () => {
  assert.deepEqual(m.conflicts({ dht: true, pex: true }, { dht: false }, { dht: false, pex: false }), [])
  assert.deepEqual(m.conflicts({ max_connec: 100 }, { max_connec: 210 }, { max_connec: 300 }), ['max_connec'])
})
test('an enabled alternative UI must retain an entry path, including when only the path changed', () => {
  const original = { alternative_webui_enabled: true, alternative_webui_path: '/ui' }
  assert.throws(() => m.diffSettings(original, { ...original, alternative_webui_path: '  ' }), /WebUI/)
  assert.deepEqual(m.diffSettings(original, { ...original, alternative_webui_enabled: false }), {
    alternative_webui_enabled: false,
  })
  assert.deepEqual(m.diffSettings(original, { ...original, alternative_webui_path: '/previous/' }), {
    alternative_webui_path: '/previous',
  })
})
test('network buffer units round-trip, secret and read-only data stay out of the editor', () => {
  const original = {
    socket_receive_buffer_size: 4096,
    socket_send_buffer_size: 2048,
    web_ui_api_key: 'private',
    proxy_password: 'secret',
  }
  const draft = m.settingsDraft(original)
  assert.equal(draft.socket_receive_buffer_size, 4)
  assert.equal(draft.socket_send_buffer_size, 2)
  assert.equal(draft.web_ui_api_key, '')
  assert.equal(draft.proxy_password, '')
  assert.deepEqual(m.diffSettings(original, draft), {})
})
