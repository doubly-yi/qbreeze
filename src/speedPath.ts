import type { Trace } from './speeds.ts'

type Point = { x: number; y: number }

function slope(a: Point, b: Point) {
  return (b.y - a.y) / (b.x - a.x)
}

// A peak or trough has a horizontal tangent. Limiting the tangent to 1.5
// times each adjacent slope keeps the two Bézier controls in order.
function tangent(points: Point[], i: number) {
  if (i === 0) return slope(points[0], points[1])
  if (i === points.length - 1) return slope(points[i - 1], points[i])
  const left = slope(points[i - 1], points[i])
  const right = slope(points[i], points[i + 1])
  if (left * right <= 0) return 0
  const mean = (left + right) / 2
  return Math.sign(mean) * Math.min(Math.abs(mean), 1.5 * Math.abs(left), 1.5 * Math.abs(right))
}

const xy = (x: number, y: number) => x.toFixed(3) + ',' + y.toFixed(3)

export function speedPath(trace: Trace, from: number, to: number, peak: number) {
  if (!trace.length) return { stroke: '', area: '', dot: '' }
  const points = trace.map(([time, value]) => ({
    x: from === to ? 316 : 4 + (312 * (time - from)) / (to - from),
    y: 96 - 92 * (value / (peak || 1)),
  }))
  const last = points.at(-1)!
  const dot = 'M' + xy(last.x, last.y) + 'h0'
  if (points.length === 1) return { stroke: '', area: '', dot }

  const first = points[0]
  let stroke = 'M' + xy(first.x, first.y)
  if (points.length === 2) {
    stroke += 'L' + xy(last.x, last.y)
  } else {
    let start = tangent(points, 0)
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i]
      const dx = (b.x - a.x) / 3
      const end = tangent(points, i)
      const c1 = xy(a.x + dx, a.y + dx * start)
      const c2 = xy(b.x - dx, b.y - dx * end)
      stroke += 'C' + c1 + ' ' + c2 + ' ' + xy(b.x, b.y)
      start = end
    }
  }
  return { stroke, area: stroke + 'V96H' + first.x.toFixed(3) + 'Z', dot }
}
