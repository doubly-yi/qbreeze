import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as m from '../src/model.ts'

const a = 'a'.repeat(40),
  b = 'b'.repeat(40),
  c = 'c'.repeat(40)
const url = 'https://Tracker.Example.org:443/passcode/announce?key=not-public'
function dataset() {
  const d = m.emptyData()
  m.merge(d, {
    rid: 1,
    full_update: true,
    trackers: { [url]: [a, c], 'udp://second.example.org:6969/announce': [a, b] },
    tags: ['蓝', '收藏'],
    categories: { 电影: { name: '电影', savePath: '/data' } },
    torrents: {
      [a]: {
        state: 'stalledUP',
        progress: 1,
        name: '云端 S03E06 UHD.mkv',
        tracker: url,
        tags: '蓝, 收藏',
        category: '电影',
        added_on: 45,
        ratio: 1.2,
      },
      [b]: {
        state: 'downloading',
        progress: 0.1,
        name: 'Linux.iso',
        tracker: '',
        tags: '蓝',
        added_on: 65,
        ratio: -1,
      },
      [c]: {
        state: 'missingFiles',
        progress: 1,
        name: '云端 番外',
        tracker: '',
        tags: '',
        added_on: 90,
        ratio: 2.7,
      },
    },
    server_state: { dl_info_speed: 1234, up_info_speed: 9 },
  })
  return d
}
test('full sync exposes a distinct task per hash and never labels a site with a path or token', () => {
  const d = dataset()
  assert.equal(d.torrents.size, 3)
  assert.equal(d.torrents.get(a)?.hash, a)
  assert.deepEqual(d.torrents.get(a)?.sites, ['tracker.example.org', 'second.example.org'])
  assert.equal(d.torrents.get(b)?.sites[0], 'second.example.org')
  assert.deepEqual(d.torrents.get(a)?.labels, ['蓝', '收藏'])
  assert.equal(m.hostOf('https://user:pw@example.com/secret'), 'example.com')
  assert.equal(m.hostOf('not an endpoint'), '')
  assert.equal(m.hostOf('javascript:alert(1)'), '')
})
test('incremental updates preserve fields, remove stale memberships, tags and categories', () => {
  const d = dataset()
  m.merge(d, {
    rid: 2,
    torrents: { [a]: { upspeed: 90, tracker: '', tags: '收藏' } },
    trackers_removed: [url],
    tags_removed: ['蓝'],
    tags: ['新'],
    categories_removed: ['电影'],
    torrents_removed: [b],
    server_state: { dl_info_speed: 10 },
  })
  assert.equal(d.rid, 2)
  assert.equal(d.torrents.has(b), false)
  assert.equal(d.torrents.get(a)?.state, 'stalledUP')
  assert.deepEqual(d.torrents.get(a)?.sites, ['second.example.org'])
  assert.deepEqual(d.torrents.get(a)?.labels, ['收藏'])
  assert.deepEqual([...d.tags].sort(), ['收藏', '新'].sort())
  assert.equal(d.categories.size, 0)
  assert.equal(d.server.up_info_speed, 9)
  m.merge(d, { rid: 3, full_update: true, torrents: { [b]: { name: 'new' } } })
  assert.deepEqual([...d.torrents.keys()], [b])
  assert.equal(d.server.up_info_speed, undefined)
  assert.equal(d.trackers.size, 0)
})
test('site aliases, secondary trackers, text and tag intersections work together', () => {
  const d = dataset(),
    f = m.cleanFilter(),
    rows = [...d.torrents.values()]
  const aliases = { 'second.example.org': '北方' }
  const names = () => m.filtered(rows, f, aliases).map((t) => t.hash)
  assert.deepEqual(names(), [c, b, a])
  f.sites = ['second.example.org']
  f.labels = ['收藏']
  f.text = '云端 e06'
  assert.deepEqual(names(), [a])
  f.text = '北方'
  f.labels = ['蓝', '收藏']
  f.requireAll = true
  assert.deepEqual(names(), [a])
  f.requireAll = false
  assert.deepEqual(names(), [b, a])
  f.excludeTags = ['蓝']
  assert.deepEqual(names(), [])
  Object.assign(f, m.cleanFilter(), { state: 'seed' })
  assert.deepEqual(names(), [a])
  f.state = 'error'
  assert.deepEqual(names(), [c])
  f.state = 'all'
  f.labels = ['']
  assert.deepEqual(names(), [c])
})
test('state labels distinguish waiting seeds, stopped jobs, data loss and stalled downloads', () => {
  assert.equal(m.bucket('stalledUP'), 'seed')
  assert.equal(m.bucket('stoppedUP'), 'stopped')
  assert.equal(m.bucket('missingFiles'), 'error')
  assert.equal(m.bucket('forcedMetaDL'), 'down')
  assert.notEqual(m.stateLabel('stalledDL'), m.stateLabel('stoppedDL'))
  assert.notEqual(m.stateLabel('missingFiles'), m.stateLabel('error'))
  assert.equal(m.stateLabel('stoppedUP'), '已停止')
})
test('newest sort and numeric sort treat negative sentinels as unknown', () => {
  const d = dataset()
  const rows = m.filtered([...d.torrents.values()], { ...m.cleanFilter(), sort: 'ratio', desc: false }, {})
  assert.deepEqual(
    rows.map((t) => t.hash),
    [a, c, b],
  )
  assert.equal(m.eta(8640000), '∞')
  assert.equal(m.fraction(-1), '—')
  assert.equal(m.size(1200000000), '1.2 GB')
  assert.equal(m.size(1073741824, true), '1 GiB')
  assert.equal(m.speed(0), '0 B/s')
  assert.equal(m.eta(367), '06:07')
  assert.equal(m.percent(0.99999), '99.9%')
  assert.equal(m.percent(1), '100%')
})
test('middle truncation retains episode and release suffix within the exact width', () => {
  const width = (v: string) => Array.from(v).length
  const str = '长标题系列.发行组.冬天里的北方.S04E11.2160p.WEB-DL.HEVC-Example.mkv'
  const name = m.shortName(str, 29, width)
  assert.ok(name.startsWith('长标题'))
  assert.ok(name.includes('S04E11'))
  assert.ok(name.endsWith('Example.mkv'))
  assert.ok(width(name) <= 29)
  assert.equal(m.shortName('🌊 小岛', 12, width), '🌊 小岛')
  assert.equal(m.shortName('🎬水上人家.第38集.很长很长的名字.剧场版.mkv', 16, width).includes('第38集'), true)
})
test('multi-select range respects sorted list order and never includes hidden jobs', () => {
  const [one, two, three] = [...dataset().torrents.values()]
  assert.deepEqual(m.rangeIds([two, three, one], one.hash, two.hash), [b, c, a])
  assert.deepEqual(m.rangeIds([one, three], two.hash, one.hash), [a])
  assert.deepEqual(m.rangeIds([one, three], one.hash, two.hash), [])
})
test('truncation avoids misleading partial codec and release tokens and keeps a suffix on tight rows', () => {
  const measure = (s: string) => Array.from(s).length
  const title = '山海之间 S02E06 · 峡湾.2160p.WEB-DL.H265-Atlas.mkv'
  for (let w = 22; w < measure(title); w++) {
    const name = m.shortName(title, w, measure)
    assert.ok(measure(name) <= w, name)
    assert.ok(name.includes('S02E06'), name)
    assert.ok(name.endsWith('Atlas.mkv'), name)
    assert.doesNotMatch(name, /…(?:265|65|5|EB-DL|B-DL|DL|L|p|0p|60p|160p)[-.]/)
  }
  for (const s of [
    'S03E14.施工小队.全系列第八次特别行动.1080p.mkv',
    '记录片很长的标题完整版雪山之旅S21E13',
    'Star.E13.HDTV.VeryLongTokensWithoutBreaks.ABC.mkv',
  ]) {
    const v = m.shortName(s, 16, measure)
    assert.ok(measure(v) <= 16 && /E1[34]/i.test(v), v)
  }
})
test('same content warning covers other trackers without disclosing paths', () => {
  const t = [...dataset().torrents.values()]
  t[0].content_path = '/a/b'
  t[1].content_path = '/a/b'
  t[2].content_path = '/a/bb'
  assert.equal(m.sharedCount(t, new Set([a])), 1)
  assert.equal(m.sharedCount(t, new Set([a, b])), 0)
})
