import assert from 'node:assert/strict'
import { test } from 'node:test'
import { speedPath } from '../src/speedPath.ts'
import type { Trace } from '../src/speeds.ts'

const numbers = (path: string) => path.match(/-?\d+(?:\.\d+)?/g)!.map(Number)
const close = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 0.002)

test('empty, first and second samples render without fabricated history', () => {
  assert.deepEqual(speedPath([], 0, 0, 0), { stroke: '', area: '', dot: '' })
  const first = speedPath([[3000, 10]], 3000, 3000, 10)
  assert.equal(first.stroke, '')
  assert.equal(first.area, '')
  assert.deepEqual(numbers(first.dot), [316, 4, 0])
  const next = speedPath(
    [
      [3000, 10],
      [5000, 0],
    ],
    3000,
    5000,
    10,
  )
  assert.deepEqual(numbers(next.stroke), [4, 4, 316, 96])
  assert.deepEqual(numbers(next.dot), [316, 96, 0])
  assert.ok(next.area.startsWith(next.stroke + 'V96H'))
})

test('smooth curves hit all measured points and stay within each pair of readings', () => {
  const trace: Trace = [
    [0, 0],
    [100, 15],
    [1500, 17],
    [8800, 62],
    [9000, 100],
    [15000, 100],
    [15001, 35],
    [15002, 0],
    [21000, 0],
    [45000, 95],
    [52000, 40],
    [60000, 55],
  ]
  const { stroke, area, dot } = speedPath(trace, 0, 60000, 100)
  assert.doesNotMatch(stroke, /NaN|Infinity/)
  assert.ok(area.startsWith(stroke + 'V96H'))
  const parts = stroke.split('C')
  assert.equal(parts.length, trace.length)
  let [x, y] = numbers(parts[0])
  let lastSlope: number | undefined
  for (let i = 1; i < trace.length; i++) {
    const [a, b, c, d, nextX, nextY] = numbers(parts[i])
    close(nextX, 4 + (312 * trace[i][0]) / 60000)
    close(nextY, 96 - (92 * trace[i][1]) / 100)
    assert.ok(x < a && a < c && c < nextX)
    // Ordered control points keep the entire cubic monotone, including flat sections.
    assert.ok(y <= nextY ? y <= b && b <= d && d <= nextY : y >= b && b >= d && d >= nextY)
    if (lastSlope !== undefined && a - x > 1) close((b - y) / (a - x), lastSlope)
    lastSlope = nextX - c > 1 ? (nextY - d) / (nextX - c) : undefined
    x = nextX
    y = nextY
  }
  assert.deepEqual(numbers(dot), [x, y, 0])
})

test('zero traffic stays flat and an independent direction can start later', () => {
  const flat = speedPath(
    [
      [1000, 0],
      [2500, 0],
      [3000, 0],
    ],
    0,
    3000,
    0,
  )
  const coords = numbers(flat.stroke)
  assert.equal(coords[0], 108)
  assert.ok(coords.filter((_, i) => i % 2).every((n) => n === 96))
  assert.deepEqual(numbers(flat.dot), [316, 96, 0])
})
