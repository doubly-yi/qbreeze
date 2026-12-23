import { readonly, ref, shallowRef, triggerRef } from 'vue'
import { bucket, type Data, type Torrent } from './model.ts'

const windowMs = 60_000
// One automatic poll per second plus room for manual refreshes. Only torrents
// that have had traffic or unknown rates need a buffer.
const slots = 121
type Frame = { time: number; slot: number; down: number; up: number }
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
  const previous = frames.value.at(-1)
  // A normal poll can be 30 s apart. Restart on a real interruption or a
  // longer suspension where the browser never sent a visibility event.
  if (paused.value || (previous && (now < previous.time || now - previous.time > 45_000))) resetSpeeds()
  const list = frames.value
  const last = list.at(-1)
  const sameTime = last?.time === now
  const slot = sameTime ? last.slot : ((last?.slot ?? -2) + 2) % (slots * 2)
  if (sameTime) list.pop()
  list.push({
    time: now,
    slot,
    down: measured(data.server.dl_info_speed),
    up: measured(data.server.up_info_speed),
  })
  while (list.length > slots || list[0].time < now - windowMs) list.shift()
  for (const hash of tasks.keys()) if (!data.torrents.has(hash)) tasks.delete(hash)
  for (const [hash, t] of data.torrents) {
    let h = tasks.get(hash)
    if (!h) {
      h = { since: now }
      tasks.set(hash, h)
    }
    if (!h.values && t.dlspeed === 0 && t.upspeed === 0) continue
    h.values ??= new Float64Array(slots * 2)
    h.values[slot] = measured(t.dlspeed)
    h.values[slot + 1] = measured(t.upspeed)
  }
  triggerRef(frames)
}

export type Trace = [time: number, speed: number][]

/** Each direction shows only its latest uninterrupted series. An unknown
 * rate resets that line without losing real zeroes or the other direction. */
export function speedPlot(hash?: string) {
  const list = frames.value
  const task = hash ? tasks.get(hash) : undefined
  const plot = { to: list.at(-1)?.time ?? 0, down: [] as Trace, up: [] as Trace }
  if (hash && !task) return plot
  for (const frame of list) {
    const { time, slot } = frame
    if (task && time < task.since) continue
    const down = task ? (task.values?.[slot] ?? 0) : frame.down
    const up = task ? (task.values?.[slot + 1] ?? 0) : frame.up
    if (Number.isFinite(down)) plot.down.push([time, down])
    else plot.down.length = 0
    if (Number.isFinite(up)) plot.up.push([time, up])
    else plot.up.length = 0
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
