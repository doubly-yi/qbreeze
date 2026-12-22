import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as d from '../src/display.ts'
import { defaultColumns } from '../src/columns.ts'
import { emptyData, merge, shortName, matchesState } from '../src/model.ts'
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
  })
  assert.deepEqual(
    d.readDisplay({ widths: { tracker: 187, name: 510, foo: 999, ratio: Infinity, tags: 'oops', comment: -1 } })
      .widths,
    { tracker: 187, name: 510 },
  )
  assert.deepEqual(d.readDisplay(null).columns, defaultColumns)
  assert.deepEqual(d.readDisplay({ columns: [] }).columns, ['name'])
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
