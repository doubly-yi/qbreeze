import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FilePlan } from '../src/filePlan.ts'
import { entries } from '../src/fileTree.ts'

const files = [
  { index: 8, name: 'A/01.mkv', priority: 6, size: 120, progress: 0.4 },
  { index: 4, name: 'A/sub/01.srt', priority: 0, size: 8, progress: 0 },
  { index: 7, name: 'A/02.mkv', priority: 1, size: 80, progress: 1 },
  { index: 0, name: 'B/03.mkv', priority: 7, size: 200, progress: 1 },
]
const folder = entries(files, '', '')[0].ids

test('recursive checks count downloaded bytes once, remember prior priorities and cancel without writes', () => {
  const plan = new FilePlan()
  plan.update(files)
  assert.deepEqual(plan.summary(folder), { count: 2, size: 200, priority: -1 })
  assert.deepEqual(plan.summary(), { count: 3, size: 400, priority: -1 })
  plan.check(folder, false)
  assert.deepEqual(plan.summary(folder), { count: 0, size: 0, priority: 0 })
  assert.deepEqual(plan.groups(), [{ priority: 0, ids: [7, 8] }])
  plan.check(folder, true)
  assert.deepEqual(plan.summary([8]), { count: 1, size: 120, priority: 6 })
  assert.deepEqual(plan.groups(), [{ priority: 1, ids: [4] }])
  plan.reset()
  assert.equal(plan.pending, 0)
  assert.deepEqual(plan.summary(), { count: 3, size: 400, priority: -1 })
})

test('folder priority skips unchecked items and groups cross-directory edits by target priority', () => {
  const plan = new FilePlan()
  plan.update(files)
  plan.setPriority(folder, 7)
  assert.deepEqual(plan.summary(folder), { count: 2, size: 200, priority: 7 })
  plan.setPriority([7, 0, 4], 6)
  plan.check([8], false)
  assert.deepEqual(plan.groups(), [
    { priority: 6, ids: [0, 7] },
    { priority: 0, ids: [8] },
  ])
  plan.check([8], true)
  assert.equal(plan.summary([8]).priority, 7)
  plan.setPriority([8], 6)
  assert.deepEqual(plan.groups(), [{ priority: 6, ids: [0, 7] }])
  assert.deepEqual(
    files.map((f) => f.priority),
    [6, 0, 1, 7],
  )
})

test('progress, reordering and untouched changes refresh normally, partial readback removes only confirmed IDs', () => {
  const plan = new FilePlan()
  plan.update(files)
  plan.setPriority([8, 7], 7)
  plan.check([4], true)
  plan.update([
    { ...files[3], priority: 0 },
    { ...files[1], priority: 1 },
    { ...files[2], priority: 7 },
    { ...files[0], progress: 0.7 },
  ])
  assert.equal(plan.pending, 1)
  assert.deepEqual(plan.groups(), [{ priority: 7, ids: [8] }])
  assert.deepEqual(plan.summary(), { count: 3, size: 208, priority: -1 })
  plan.reset()
  assert.deepEqual(plan.summary([8]), { count: 1, size: 120, priority: 6 })
  assert.equal(plan.summary([0]).count, 0)
})

test('never apply stale indices after a concurrent priority change, rename, size change or disappearance', () => {
  for (const change of [{ priority: 1 }, { name: 'C/03.mkv', priority: 7 }, { size: 121 }, null]) {
    const plan = new FilePlan()
    plan.update(files)
    plan.setPriority(folder, 7)
    plan.update(change ? [{ ...files[0], ...change }, ...files.slice(1)] : files.slice(1))
    assert.equal(plan.conflict, true)
    assert.equal(plan.pending, 2)
    assert.throws(() => plan.groups())
    plan.reset()
    assert.equal(plan.conflict, false)
    assert.deepEqual(plan.groups(), [])
  }
})

test('invalid or duplicate indices cannot replace the last valid snapshot or authorize writes', () => {
  const plan = new FilePlan()
  plan.update(files)
  plan.check([8], false)
  for (const index of [-1, 0.5, 7, NaN]) {
    assert.throws(() => plan.update([{ ...files[0], index }, ...files.slice(1)]))
  }
  assert.deepEqual(plan.summary(), { count: 2, size: 280, priority: -1 })
})

test('a confirmed local rename preserves an edit, including its remembered priority', () => {
  const plan = new FilePlan()
  plan.update(files)
  plan.check([4], true)
  plan.setPriority([4], 7)
  plan.check([4], false)
  plan.update(files)
  assert.equal(plan.pending, 0)
  plan.check([4], true)
  const name = 'A/sub/subtitle.srt'
  plan.update(
    files.map((f) => (f.index === 4 ? { ...f, name } : f)),
    new Map([[4, name]]),
  )
  assert.deepEqual(plan.groups(), [{ priority: 7, ids: [4] }])
  assert.throws(() => plan.setPriority([8], 0))
})

test('a new preflight between groups stops a conflicting second write', async () => {
  const plan = new FilePlan()
  plan.update(files)
  plan.setPriority([8], 7)
  plan.check([0], false)
  const writes: string[] = []
  const read = async () =>
    writes.length ? [{ ...files[0], priority: 7 }, files[1], files[2], { ...files[3], priority: 6 }] : files
  await assert.rejects(
    plan.apply(read, async (ids, priority) => {
      writes.push(ids.join('|') + '=' + priority)
    }),
  )
  assert.deepEqual(writes, ['8=7'])
  assert.equal(plan.conflict, true)
  assert.equal(plan.pending, 1)
})

test('a skipped file remembers its last requested priority across a local file or folder rename', () => {
  for (const name of ['A/sub/new.srt', 'New/sub/01.srt']) {
    const plan = new FilePlan()
    plan.update(files)
    plan.check([4], true)
    plan.setPriority([4], 7)
    plan.check([4], false)
    const renamed = files.map((file) => (file.index === 4 ? { ...file, name } : file))
    plan.update(renamed, new Map([[4, name]]))
    plan.update(renamed)
    assert.equal(plan.pending, 0)
    plan.check([4], true)
    assert.deepEqual(plan.groups(), [{ priority: 7, ids: [4] }])
  }
})

test('a lost POST response with fully confirmed priorities succeeds without replay', async () => {
  const plan = new FilePlan()
  plan.update(files)
  plan.setPriority([8, 7], 7)
  let writes = 0
  const read = async () =>
    writes ? files.map((file) => ([8, 7].includes(file.index) ? { ...file, priority: 7 } : file)) : files
  await plan.apply(read, async () => {
    writes++
    throw new Error('disconnected')
  })
  assert.equal(writes, 1)
  assert.equal(plan.pending, 0)
})

test('a lost POST response reconciles confirmed rows without replaying a request', async () => {
  const plan = new FilePlan()
  plan.update(files)
  plan.setPriority([8, 7], 7)
  let writes = 0
  const read = async () => (writes ? [{ ...files[0], priority: 7 }, ...files.slice(1)] : files)
  await assert.rejects(
    plan.apply(read, async () => {
      writes++
      throw new Error('disconnected')
    }),
  )
  assert.equal(writes, 1)
  assert.deepEqual(plan.groups(), [{ priority: 7, ids: [7] }])
})

test('an accepted POST is not reported as saved until the updated priority is visible', async () => {
  const plan = new FilePlan()
  plan.update(files)
  plan.setPriority([7], 7)
  let writes = 0,
    reads = 0
  const read = async () => (++reads < 3 ? files : files.map((f) => (f.index === 7 ? { ...f, priority: 7 } : f)))
  await plan.apply(read, async () => {
    writes++
  })
  assert.equal(writes, 1)
  assert.equal(plan.pending, 0)
  assert.equal(plan.summary([7]).priority, 7)
})

test('a 200 without effect remains retryable, a late confirmation prevents a duplicate POST', async () => {
  const plan = new FilePlan()
  plan.update(files)
  plan.check([0], false)
  let writes = 0
  const write = async () => {
    writes++
  }
  await assert.rejects(plan.apply(async () => files, write))
  assert.deepEqual(plan.groups(), [{ priority: 0, ids: [0] }])
  await plan.apply(async () => files.map((f) => (f.index === 0 ? { ...f, priority: 0 } : f)), write)
  assert.equal(writes, 1)
  assert.equal(plan.pending, 0)
})
