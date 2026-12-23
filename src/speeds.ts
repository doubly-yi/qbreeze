import { readonly, ref, shallowRef, triggerRef } from 'vue'
import { bucket, type Data, type Torrent } from './model.ts'

// All torrents share poll times and discontinuities. At the fastest 1 s polling
// interval each needs at most 301 pairs. Idle torrents need no array at all.
const taskSlots = 301
type Frame = { time: number; slot: number; gap: boolean; down: number; up: number }
type History = { since: number; values?: Float64Array }
const frames = shallowRef<Frame[]>([])
const tasks = new Map<string, History>()
const paused = ref(false)
export const speedsPaused = readonly(paused)
const measured = (speed: number) => (Number.isFinite(speed) && speed >= 0 ? speed : NaN)

export function resetSpeeds() {
  tasks.clear()
  paused.value = false
  frames.value = []
}

export function breakSpeeds() {
  paused.value = true
}

export function recordSpeeds(data: Data, now = Date.now()) {
  if (!Number.isFinite(now)) return
  const last = frames.value.at(-1)
  if (last && now < last.time) resetSpeeds()
  const list = frames.value
  const sameTime = last?.time === now
  const slot = sameTime ? last.slot : ((last?.slot ?? -2) + 2) % (taskSlots * 2)
  // Allow a 30 s refresh preference and request latency, but never join a long suspension.
  const gap = paused.value || (sameTime ? last.gap : !!last && now - last.time > 45000)
  if (sameTime) list.pop()
  list.push({
    time: now,
    slot,
    gap,
    down: measured(data.server.dl_info_speed),
    up: measured(data.server.up_info_speed),
  })
  while (list.length > 901 || list[0].time < now - 900000) list.shift()
  for (const hash of tasks.keys()) if (!data.torrents.has(hash)) tasks.delete(hash)
  for (const [hash, t] of data.torrents) {
    let h = tasks.get(hash)
    if (!h) {
      h = { since: now }
      tasks.set(hash, h)
    }
    if (!h.values && t.dlspeed === 0 && t.upspeed === 0) continue
    h.values ??= new Float64Array(taskSlots * 2)
    h.values[slot] = measured(t.dlspeed)
    h.values[slot + 1] = measured(t.upspeed)
  }
  paused.value = false
  triggerRef(frames)
}

export type Trace = [time: number, speed: number][]

/** Only materialize paths for charts that are actually visible. Missing samples
 * split their direction independently. A single measurement stays a single dot. */
export function speedPlot(hash?: string, minutes: 5 | 15 = 15) {
  const list = frames.value
  const to = list.at(-1)?.time ?? 0
  const task = hash ? tasks.get(hash) : undefined
  const plot = { from: to, to, down: [] as Trace[], up: [] as Trace[] }
  if (hash && !task) return plot
  const start = Math.max(task?.since ?? -Infinity, to - (task ? 5 : minutes) * 60000)
  let down: Trace | undefined, up: Trace | undefined
  for (let i = task ? Math.max(0, list.length - taskSlots) : 0; i < list.length; i++) {
    const { time, slot, gap } = list[i]
    if (time < start) continue
    plot.from = Math.min(plot.from, time)
    const dl = task ? (task.values?.[slot] ?? 0) : list[i].down
    const ul = task ? (task.values?.[slot + 1] ?? 0) : list[i].up
    if (gap || !Number.isFinite(dl)) down = undefined
    if (gap || !Number.isFinite(ul)) up = undefined
    if (Number.isFinite(dl)) {
      if (!down) plot.down.push((down = []))
      down.push([time, dl])
    }
    if (Number.isFinite(ul)) {
      if (!up) plot.up.push((up = []))
      up.push([time, ul])
    }
  }
  return plot
}

export function uploadActivity(rows: Torrent[]) {
  const leaders: Torrent[] = []
  let activeSeeds = 0,
    unknownUploads = 0,
    unknownSeeds = 0
  for (const t of rows) {
    if (!Number.isFinite(t.upspeed) || t.upspeed < 0) {
      unknownUploads++
      if (bucket(t.state) === 'seed') unknownSeeds++
      continue
    }
    if (!t.upspeed) continue
    if (bucket(t.state) === 'seed') activeSeeds++
    let index = 0
    while (index < leaders.length && leaders[index].upspeed >= t.upspeed) index++
    if (index < 3) {
      leaders.splice(index, 0, t)
      if (leaders.length > 3) leaders.pop()
    }
  }
  return { leaders, activeSeeds, unknownUploads, unknownSeeds }
}
