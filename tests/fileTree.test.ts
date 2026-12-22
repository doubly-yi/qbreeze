import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as tree from '../src/fileTree.ts'
const files = [
  { index: 7, name: 'A/EP2.mkv', priority: 1, size: 700, progress: 0.5 },
  { index: 3, name: 'A/Sub/字幕.srt', priority: 0, size: 20, progress: 0 },
  { index: 11, name: 'A/EP10.mkv', priority: 6, size: 100, progress: 1 },
  { index: 9, name: 'B/Other.txt', priority: 1, size: 200, progress: 1 },
  { index: 10, name: 'info.nfo', priority: 1, size: 40, progress: 0.5 },
]
test('folder aggregation uses qB indexes, weighted progress, mixed priority and natural order', () => {
  const root = tree.entries(files, '', '')
  assert.deepEqual(
    root.map((x) => x.name),
    ['A', 'B', 'info.nfo'],
  )
  assert.deepEqual(root[0].ids, [7, 3, 11])
  assert.equal(root[0].priority, -1)
  assert.equal(root[0].progress, 450 / 820)
  const a = tree.entries(files, 'A', '')
  assert.deepEqual(
    a.map((x) => x.name),
    ['Sub', 'EP2.mkv', 'EP10.mkv'],
  )
  assert.deepEqual(
    tree.entries(files, 'A', '字幕').map((x) => x.ids),
    [[3]],
  )
  assert.deepEqual(tree.entries(files, 'A', 'Other'), [])
})
test('rename preserves the parent and never accepts traversal or separators', () => {
  assert.equal(tree.renamePath('A/B/EP2.mkv', 'Episode 2.mkv'), 'A/B/Episode 2.mkv')
  for (const name of ['.', '..', '../A', 'B\\file', ' / ', '', '\u0000'])
    assert.throws(() => tree.renamePath('file', name))
})
test('piece overview caps work on large torrents while counting every piece', () => {
  const data = tree.pieces([0, 1, 2, 2, 1, 0], [1, 2, 0, 0, 1, 2], 3)
  assert.equal(data.length, 3)
  assert.equal(data[1].done, 1)
  assert.equal(data[2].partial, 0.5)
  assert.equal(data[0].availability, 1.5)
  assert.equal(tree.pieces([], [], 20).length, 0)
})
