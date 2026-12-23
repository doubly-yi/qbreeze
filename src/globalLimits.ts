import type { Api } from './api.ts'

type Direction = 'dl' | 'up'
type Limits = Record<Direction, string>
type Mode = '0' | '1' | null

export function speedMode(value: unknown): Mode {
  if (value === false || value === '0' || value === 0) return '0'
  if (value === true || value === '1' || value === 1) return '1'
  return null
}

// qB uses bytes/s and may report either 0 or -1 for an unlimited direction.
export function limitInput(value: unknown) {
  const n = typeof value === 'string' && /^-?\d+$/.test(value) ? Number(value) : value
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= -1 ? String(Math.max(0, n) / 1024) : ''
}

function limitBytes(raw: string) {
  if (!/^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(raw)) return null
  const bytes = Math.round(Number(raw) * 1024)
  if (!Number.isSafeInteger(bytes)) return null
  // Rounding or floating-point underflow must never turn a positive limit off.
  if (bytes === 0 && /[1-9]/.test(raw.split(/e/i)[0])) return null
  return bytes
}

export function limitEdits(initial: Limits, draft: Limits) {
  const edits: { key: Direction; limit: number }[] = []
  for (const key of ['dl', 'up'] as const) {
    if (draft[key] === initial[key]) continue
    const before = limitBytes(initial[key])
    const limit = limitBytes(draft[key])
    if (before == null || limit == null) return null
    if (limit !== before) edits.push({ key, limit })
  }
  return edits
}

export async function saveGlobalLimits(api: Api, mode: Mode, initial: Limits, draft: Limits) {
  const edits = limitEdits(initial, draft)
  if (!edits) throw new Error('请输入有效的限速值')
  if (mode === null) throw new Error('不能确认当前限速模式')
  let applied = ''
  for (const { key, limit } of edits) {
    // A scheduled change can also occur between the download and upload writes.
    const current = speedMode(await api.get('transfer/speedLimitsMode'))
    if (current === null) throw new Error(applied + '不能确认当前限速模式')
    if (current !== mode) throw new Error(applied + '限速模式已变化，请重新打开概览')
    await api.post(key === 'dl' ? 'transfer/setDownloadLimit' : 'transfer/setUploadLimit', { limit })
    const actual = await api.get(key === 'dl' ? 'transfer/downloadLimit' : 'transfer/uploadLimit')
    if (limitInput(actual) !== String(limit / 1024))
      throw new Error(applied + '全局限速未生效，请重新查看当前模式和服务器限制')
    // On partial success, a retry must not replay the confirmed direction.
    initial[key] = draft[key]
    applied = '下载限速已更新，'
  }
}
