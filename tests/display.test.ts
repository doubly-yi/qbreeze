import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import * as d from '../src/display.ts'
import { defaultColumns } from '../src/columns.ts'
import { emptyData, merge, shortName, matchesState } from '../src/model.ts'
test('installed tracker names are plain public host labels with precise domain boundaries', () => {
  const file = readFileSync('public/trackers.json', 'utf8')
  const names = JSON.parse(file)
  assert.deepEqual(d.readDisplay({ aliases: names }).aliases, names)
  for (const [host, name] of Object.entries(names)) {
    assert.match(host, /^(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$/)
    assert.doesNotMatch(String(name), /[?/:#@=]|[a-f0-9]{24,}/i)
  }
  assert.equal(d.configuredName('Tracker.M-Team.cc.', names), '馒头')
  assert.equal(d.configuredName('fakem-team.cc', names), '')
  assert.equal(d.configuredName('m-team.cc.invalid', names), '')
  assert.equal(d.configuredName('127.0.0.1', { '0.1': 'test' }), '')
  assert.equal(d.configuredName('x.pt.example', { 'pt.example': 'A', 'x.pt.example': 'B' }), 'B')
})
test('shared UI preferences only accept display data, validate labels and never copy credentials or task paths', () => {
  const bad = {
    theme: 'unexpected',
    columns: ['fake', 'ratio', 'ratio', 'name', 'state'],
    aliases: { 'demo.example': '小站', 'secret/a': 'oops', 'bad?secret': 'oops' },
    sort: 'bad',
    desc: 4,
    refresh: 10,
    username: 'abc',
    password: 'never',
    save_path: 'private',
    binary: true,
    dense: true,
  }
  assert.deepEqual(d.readDisplay(bad), {
    columns: ['name', 'ratio', 'state'],
    widths: {},
    theme: 'auto',
    aliases: { 'demo.example': '小站' },
    sort: 'added_on',
    desc: true,
    refresh: 0,
    binary: true,
    dense: true,
    overviewCollapsed: false,
  })
  assert.deepEqual(
    d.readDisplay({ widths: { tracker: 187, name: 510, foo: 999, ratio: Infinity, tags: 'oops', comment: -1 } })
      .widths,
    { tracker: 187, name: 510 },
  )
  assert.deepEqual(d.readDisplay(null).columns, defaultColumns)
  assert.deepEqual(d.readDisplay({ columns: [] }).columns, ['name'])
})
test('desktop overview stays expanded for older preferences and only restores an explicit collapse', () => {
  assert.equal(d.readDisplay(null).overviewCollapsed, false)
  assert.equal(d.readDisplay({ overviewCollapsed: 'true' }).overviewCollapsed, false)
  assert.equal(d.readDisplay({ overviewCollapsed: true }).overviewCollapsed, true)
})
test('title shortening avoids orphan punctuation and keeps the end of release names', () => {
  const measure = (s: string) => Array.from(s).length
  for (let i = 21; i <= 38; i++) {
    const text = shortName('山海之间 S02E06 · 峡湾.2160p.WEB-DL.H265-Atlas.mkv', i, measure)
    assert.ok(measure(text) <= i)
    assert.match(text, /S02E06/)
    assert.doesNotMatch(text, /[.·\s-]…|…[.·\s-]/)
  }
})
test('tracker announcements are separate filters, stale site indexes invalidate rows even without torrent patches', () => {
  const d = emptyData()
  const id = 'a'.repeat(40)
  merge(d, {
    rid: 1,
    full_update: true,
    torrents: {
      [id]: { name: 'doc', state: 'stalledUP', has_tracker_warning: true, has_other_announce_error: true },
    },
  })
  const old = d.torrents.get(id)!
  assert.equal(matchesState(old, 'trackerWarning'), true)
  assert.equal(matchesState(old, 'trackerError'), true)
  merge(d, { rid: 2, trackers: { 'udp://second.example:80/announce': [id] } })
  const fresh = d.torrents.get(id)!
  assert.notEqual(old, fresh)
  assert.deepEqual(fresh.sites, ['second.example'])
  assert.deepEqual(old.sites, [])
})
