import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyData, merge } from '../src/model.ts'
import {
  breakSpeeds,
  recordSpeeds,
  resetSpeeds,
  speedPlot,
  speedsPaused,
  uploadActivity,
} from '../src/speeds.ts'

function dataset() {
  const data = emptyData()
  merge(data, {
    rid: 1,
    server_state: { dl_info_speed: 200, up_info_speed: 100 },
    torrents: {
      a: { state: 'downloading', dlspeed: 90, upspeed: 10 },
      b: { state: 'stalledUP', dlspeed: 0, upspeed: 0 },
    },
  })
  return data
}

beforeEach(resetSpeeds)

test('only measured rates appear and incremental patches keep unchanged rates', () => {
  const data = dataset()
  assert.deepEqual(speedPlot().down, [])
  recordSpeeds(data, 1234)
  assert.deepEqual(speedPlot().down, [[1234, 200]])
  merge(data, { rid: 2, server_state: { up_info_speed: 12 }, torrents: { a: { dlspeed: 7 } } })
  recordSpeeds(data, 3456)
  assert.deepEqual(speedPlot().up, [
    [1234, 100],
    [3456, 12],
  ])
  assert.deepEqual(speedPlot('a').down, [
    [1234, 90],
    [3456, 7],
  ])
  assert.deepEqual(speedPlot('a').up, [
    [1234, 10],
    [3456, 10],
  ])
  assert.deepEqual(speedPlot('b').up, [
    [1234, 0],
    [3456, 0],
  ])
  assert.deepEqual(speedPlot('absent').down, [])
})

test('resume starts both global and torrent charts at the first new sample, even at the same time', () => {
  const data = dataset()
  recordSpeeds(data, 1000)
  recordSpeeds(data, 2000)
  breakSpeeds()
  breakSpeeds()
  assert.equal(speedsPaused.value, true)
  data.server.dl_info_speed = 20
  data.torrents.get('a')!.upspeed = 2
  recordSpeeds(data, 2000)
  assert.equal(speedsPaused.value, false)
  assert.deepEqual(speedPlot().down, [[2000, 20]])
  assert.deepEqual(speedPlot('a').up, [[2000, 2]])
  assert.deepEqual(speedPlot('b').down, [[2000, 0]])
  recordSpeeds(data, 4000)
  assert.deepEqual(speedPlot().down, [
    [2000, 20],
    [4000, 20],
  ])
  assert.deepEqual(speedPlot('a').up, [
    [2000, 2],
    [4000, 2],
  ])
})

test('a normal slow poll stays connected but a suspension starts over without inserting zeros', () => {
  const data = dataset()
  recordSpeeds(data, 1000)
  recordSpeeds(data, 32000)
  assert.deepEqual(speedPlot().down, [
    [1000, 200],
    [32000, 200],
  ])
  recordSpeeds(data, 78000)
  assert.deepEqual(speedPlot().down, [[78000, 200]])
  assert.deepEqual(speedPlot('a').up, [[78000, 10]])
})

test('unknown rates restart only that direction and real zero remains visible', () => {
  const data = dataset()
  recordSpeeds(data, 1000)
  merge(data, { rid: 2, server_state: { up_info_speed: -1 }, torrents: { b: { upspeed: NaN } } })
  recordSpeeds(data, 3000)
  assert.deepEqual(speedPlot().up, [])
  assert.deepEqual(speedPlot('b').up, [])
  merge(data, { rid: 3, server_state: { up_info_speed: 0 }, torrents: { b: { upspeed: 25 } } })
  recordSpeeds(data, 5000)
  assert.deepEqual(speedPlot().up, [[5000, 0]])
  assert.deepEqual(speedPlot('b').up, [[5000, 25]])
  assert.deepEqual(speedPlot('b').down, [
    [1000, 0],
    [3000, 0],
    [5000, 0],
  ])
})

test('all charts keep the same trailing 60 seconds by timestamp, including both endpoints', () => {
  const data = dataset()
  for (let i = 0; i <= 940; i++) {
    data.torrents.get('a')!.dlspeed = i
    recordSpeeds(data, i * 1000)
  }
  assert.equal(speedPlot().down.length, 61)
  assert.deepEqual(speedPlot().down[0], [880000, 200])
  assert.deepEqual(speedPlot('a').down[0], [880000, 880])
  assert.deepEqual(speedPlot('a').down.at(-1), [940000, 940])
  recordSpeeds(data, 940001)
  assert.deepEqual(speedPlot().down[0], [881000, 200])
  assert.deepEqual(speedPlot('a').down[0], [881000, 881])
  recordSpeeds(data, 1840001)
  assert.deepEqual(speedPlot().down, [[1840001, 200]])
  assert.deepEqual(speedPlot('a').down, [[1840001, 940]])
})

test('manual refresh bursts cannot overwrite a sample still displayed or grow the buffers indefinitely', () => {
  const data = dataset()
  for (let i = 0; i < 3000; i++) {
    data.torrents.get('a')!.upspeed = i
    recordSpeeds(data, i)
  }
  const points = speedPlot('a').up
  assert.ok(points.length >= 61 && points.length <= 301)
  assert.equal(points.length, speedPlot().down.length)
  assert.ok(points.every(([time, speed]) => time === speed))
  assert.deepEqual(speedPlot('b').up.at(-1), [2999, 0])
})

test('same-time refresh replaces its point and a backwards clock cannot leave future data', () => {
  const data = dataset()
  recordSpeeds(data, 5000)
  data.server.dl_info_speed = 1
  recordSpeeds(data, 5000)
  assert.deepEqual(speedPlot().down, [[5000, 1]])
  recordSpeeds(data, 42)
  assert.deepEqual(speedPlot().down, [[42, 1]])
  assert.deepEqual(speedPlot('a').up, [[42, 10]])
})

test('removed, re-added and signed-out torrents cannot show earlier activity', () => {
  const data = dataset()
  recordSpeeds(data, 1000)
  merge(data, { rid: 2, torrents_removed: ['a'] })
  recordSpeeds(data, 2000)
  assert.deepEqual(speedPlot('a').up, [])
  merge(data, { rid: 3, torrents: { a: { upspeed: 200 } } })
  recordSpeeds(data, 3000)
  assert.deepEqual(speedPlot('a').up, [[3000, 200]])
  assert.deepEqual(speedPlot('a').down, [])
  resetSpeeds()
  assert.deepEqual(speedPlot('b').up, [])
  assert.deepEqual(speedPlot().down, [])
})

test('upload leaders include downloads serving peers, while active seeding counts only seeds', () => {
  const data = dataset()
  merge(data, {
    rid: 2,
    torrents: {
      c: { state: 'uploading', upspeed: 15 },
      d: { state: 'forcedUP', upspeed: 20 },
      e: { state: 'downloading', upspeed: 1 },
      f: { state: 'uploading', upspeed: Infinity },
    },
  })
  const rows = [...data.torrents.values()]
  const { leaders, activeSeeds } = uploadActivity(rows)
  assert.deepEqual(
    leaders.map((t) => t.hash),
    ['d', 'c', 'a'],
  )
  assert.equal(activeSeeds, 2)
  assert.deepEqual(uploadActivity([rows[1]]).leaders, [])
  assert.deepEqual(
    rows.map((t) => t.hash),
    ['a', 'b', 'c', 'd', 'e', 'f'],
  )
})

test('unknown upload rates stay separate from measured idle seeds and partially reported rankings', () => {
  const data = dataset()
  const activity = () => uploadActivity([...data.torrents.values()])
  assert.equal(activity().unknownUploads, 0)
  assert.equal(activity().unknownSeeds, 0)
  merge(data, {
    rid: 2,
    torrents: {
      c: { state: 'uploading' },
      d: { state: 'downloading', upspeed: -1 },
      e: { state: 'forcedUP', upspeed: NaN },
    },
  })
  assert.equal(activity().unknownUploads, 3)
  assert.equal(activity().unknownSeeds, 2)
  assert.deepEqual(
    activity().leaders.map((t) => t.hash),
    ['a'],
  )
})
