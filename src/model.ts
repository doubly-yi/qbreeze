/** qB's incremental snapshot. Keep the data non-reactive, expose a single version per poll. */
export interface Torrent {
  hash: string
  name: string
  state: string
  tracker: string
  tags: string
  category: string
  added_on: number
  completion_on: number
  last_activity: number
  size: number
  total_size: number
  progress: number
  amount_left: number
  completed: number
  downloaded: number
  uploaded: number
  dlspeed: number
  upspeed: number
  ratio: number
  eta: number
  num_seeds: number
  num_complete: number
  num_leechs: number
  num_incomplete: number
  priority: number
  up_limit: number
  dl_limit: number
  ratio_limit: number
  seeding_time_limit: number
  inactive_seeding_time_limit: number
  share_limit_action: string
  seeding_time: number
  time_active: number
  save_path: string
  content_path: string
  download_path: string
  magnet_uri: string
  auto_tmm: boolean
  force_start: boolean
  f_l_piece_prio: boolean
  seq_dl: boolean
  super_seeding: boolean
  private: boolean
  has_metadata: boolean
  comment: string
  sites: string[]
  labels: string[]
  [field: string]: string | number | boolean | string[] | undefined
}
export interface Category {
  name: string
  savePath: string
  download_path?: string | false | null
}
export interface Snapshot {
  rid: number
  full_update?: boolean
  torrents?: Record<string, Partial<Torrent>>
  torrents_removed?: string[]
  categories?: Record<string, Category>
  categories_removed?: string[]
  trackers?: Record<string, string[]>
  trackers_removed?: string[]
  tags?: string[]
  tags_removed?: string[]
  server_state?: Record<string, any>
}
export function emptyData() {
  return {
    rid: 0,
    torrents: new Map<string, Torrent>(),
    categories: new Map<string, Category>(),
    trackers: new Map<string, string[]>(),
    hosts: new Map<string, Set<string>>(),
    tags: new Set<string>(),
    server: {} as Record<string, any>,
  }
}
export type Data = ReturnType<typeof emptyData>
export function hostOf(input?: string) {
  if (!input) return ''
  try {
    const url = new URL(input)
    if (['udp:', 'http:', 'https:', 'ws:', 'wss:'].includes(url.protocol))
      return url.hostname.toLowerCase().replace(/\.$/, '')
  } catch {
    /* pseudo-trackers such as DHT have no host */
  }
  return ''
}
const list = (source: string) =>
  source
    ?.split(',')
    .map((v) => v.trim())
    .filter(Boolean) ?? []
function indexSites(t: Torrent, d: Data) {
  const active = hostOf(t.tracker)
  const sites = new Set(active ? [active] : [])
  d.hosts.get(t.hash)?.forEach((site) => sites.add(site))
  t.sites = Array.from(sites)
}
export function merge(d: Data, s: Snapshot) {
  if (s.full_update) Object.assign(d, emptyData())
  d.rid = s.rid
  if (s.server_state) d.server = { ...d.server, ...s.server_state }
  for (const h of s.torrents_removed ?? []) d.torrents.delete(h)
  for (const tag of s.tags_removed ?? []) d.tags.delete(tag)
  for (const tag of s.tags ?? []) d.tags.add(tag)
  for (const cat of s.categories_removed ?? []) d.categories.delete(cat)
  for (const [k, v] of Object.entries(s.categories ?? {}))
    d.categories.set(k, { ...d.categories.get(k), ...v, name: k })
  const reindex = s.full_update || s.trackers_removed?.length || Object.keys(s.trackers ?? {}).length
  if (reindex) {
    for (const url of s.trackers_removed ?? []) d.trackers.delete(url)
    for (const [url, hashes] of Object.entries(s.trackers ?? {})) d.trackers.set(url, hashes)
    d.hosts.clear()
    for (const [url, hashes] of d.trackers) {
      const host = hostOf(url)
      if (!host) continue
      for (const hash of hashes) {
        if (!d.hosts.has(hash)) d.hosts.set(hash, new Set())
        d.hosts.get(hash)!.add(host)
      }
    }
    for (const [hash, t] of d.torrents) {
      const next = { ...t }
      indexSites(next, d)
      if (next.sites.length !== t.sites.length || next.sites.some((v, i) => v !== t.sites[i]))
        d.torrents.set(hash, next)
    }
  }
  for (const [hash, patch] of Object.entries(s.torrents ?? {})) {
    const previous = d.torrents.get(hash)
    const t = { ...previous, ...patch, hash } as Torrent
    if (!previous || patch.tags !== undefined) t.labels = list(t.tags)
    if (!previous || patch.tracker !== undefined) indexSites(t, d)
    d.torrents.set(hash, t)
  }
}
export const states: Record<string, string> = {
  all: '全部',
  down: '下载中',
  seed: '做种中',
  stopped: '已停止',
  error: '异常',
  busy: '处理中',
  moving: '移动中',
  checking: '校验中',
  queued: '排队中',
  active: '有传输',
  inactive: '无传输',
  complete: '已完成',
  partial: '未完成',
  stalled: '下载停滞',
  waiting: '等待上传',
  forced: '强制启动',
  private: '私有种子',
  noMeta: '无元数据',
  trackerWarning: 'Tracker 警告',
  trackerError: '汇报错误',
}
const stateNames: Record<string, string> = {
  error: '错误',
  missingFiles: '文件缺失',
  uploading: '做种中',
  stalledUP: '做种中',
  forcedUP: '强制做种',
  stoppedUP: '已停止',
  stoppedDL: '已停止',
  pausedUP: '已暂停',
  pausedDL: '已暂停',
  queuedUP: '排队做种',
  queuedDL: '排队下载',
  checkingUP: '校验中',
  checkingDL: '校验中',
  downloading: '下载中',
  forcedDL: '强制下载',
  metaDL: '获取元数据',
  forcedMetaDL: '获取元数据',
  stalledDL: '下载停滞',
  checkingResumeData: '检查续传',
  moving: '移动中',
  unknown: '未知',
}
export function stateLabel(s: string) {
  return stateNames[s] ?? s ?? '未知'
}
export function bucket(s: string) {
  if (s === 'error' || s === 'missingFiles') return 'error'
  if (/^(stopped|paused)/.test(s)) return 'stopped'
  if (/^(queued|checking|moving)/.test(s)) return 'busy'
  if (s === 'uploading' || s?.endsWith('UP')) return 'seed'
  if (s === 'downloading' || s?.endsWith('DL')) return 'down'
  return 'busy'
}
export function matchesState(t: Torrent, state: string) {
  switch (state) {
    case 'all':
      return true
    case 'active':
      return t.upspeed > 0 || t.dlspeed > 0
    case 'inactive':
      return !(t.upspeed > 0 || t.dlspeed > 0)
    case 'complete':
      return t.progress >= 1
    case 'partial':
      return t.progress < 1
    case 'queued':
    case 'checking':
    case 'moving':
      return t.state?.startsWith(state)
    case 'private':
      return t.private
    case 'forced':
      return t.force_start
    case 'noMeta':
      return t.has_metadata === false
    case 'stalled':
      return t.state === 'stalledDL'
    case 'waiting':
      return t.state === 'stalledUP'
    case 'trackerError':
      return !!(t.has_tracker_error || t.has_other_announce_error)
    case 'trackerWarning':
      return !!t.has_tracker_warning
    default:
      return bucket(t.state) === state
  }
}
export function cleanFilter() {
  return {
    state: 'all',
    text: '',
    sites: [] as string[],
    labels: [] as string[],
    excludeTags: [] as string[],
    categories: [] as string[],
    paths: [] as string[],
    requireAll: false,
    sort: 'added_on',
    desc: true,
  }
}
export type Filter = ReturnType<typeof cleanFilter>
export type Aliases = Record<string, string>
export function alias(site: string, aliases: Aliases) {
  return Object.hasOwn(aliases, site) && aliases[site] ? aliases[site] : site
}
export function groups(rows: Torrent[], key: 'sites' | 'labels' | 'category' | 'save_path') {
  const map = new Map<string, number>()
  for (const t of rows) {
    const x = t[key],
      vals = Array.isArray(x) ? (x.length ? x : ['']) : [x || '']
    for (const value of vals) map.set(value, (map.get(value) ?? 0) + 1)
  }
  return [...map].sort((a, b) => b[1] - a[1] || collator.compare(a[0], b[0]))
}
export function field(t: Torrent, key: string, aliases: Aliases = {}): string | number | boolean | undefined {
  switch (key) {
    case 'state':
      return stateLabel(t.state)
    case 'tracker':
      return alias(t.sites[0] || '', aliases)
    case 'sites':
      return t.sites.map((s) => alias(s, aliases)).join(' · ')
    case 'global_speed':
      return t.dlspeed + t.upspeed
    case 'global_volume':
      return t.downloaded + t.uploaded
    case 'avg_download_speed':
      return Number(
        t.avg_download_speed ?? Math.round(t.downloaded / Math.max(1, t.time_active - t.seeding_time)),
      )
    case 'avg_upload_speed':
      return Number(t.avg_upload_speed ?? Math.round(t.uploaded / Math.max(1, t.time_active)))
    case 'truncated_hash':
      return t.hash.slice(0, 8)
  }
  if (key.startsWith('basename_'))
    return String(t[key.slice(9)] ?? '')
      .split(/[\\/]/)
      .filter(Boolean)
      .at(-1)
  const val = t[key]
  return Array.isArray(val) ? val.join(', ') : val
}
const collator = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' })
function has(vals: string[], test: string) {
  return test ? vals.includes(test) : !vals.length
}
export function filtered(rows: Torrent[], f: Filter, aliases: Aliases) {
  const terms = f.text.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const matches = rows.filter((t) => {
    if (!matchesState(t, f.state)) return false
    if (f.sites.length && !f.sites.some((v) => has(t.sites, v))) return false
    if (
      f.labels.length &&
      !(f.requireAll ? f.labels.every((v) => has(t.labels, v)) : f.labels.some((v) => has(t.labels, v)))
    )
      return false
    if (f.excludeTags.some((v) => has(t.labels, v))) return false
    if (
      f.categories.length &&
      !f.categories.some((c) => c === (t.category || '') || (c && t.category?.startsWith(c + '/')))
    )
      return false
    if (f.paths.length && !f.paths.includes(t.save_path || '')) return false
    if (!terms.length) return true
    const line = [
      t.name,
      t.hash,
      t.tags,
      t.category,
      t.save_path,
      ...t.sites,
      ...t.sites.map((s) => alias(s, aliases)),
    ]
      .join(' ')
      .toLowerCase()
    return terms.every((q) => line.includes(q))
  })
  const sign = f.desc ? -1 : 1
  const values = new Map(matches.map((t) => [t.hash, field(t, f.sort, aliases)]))
  const absent = (v: unknown) =>
    v == null || v === '' || (typeof v === 'number' && (!Number.isFinite(v) || v < 0))
  return matches.sort((a, b) => {
    const x = values.get(a.hash),
      y = values.get(b.hash)
    const missing = Number(absent(x)) - Number(absent(y))
    if (missing) return missing
    const order =
      typeof x === 'number' && typeof y === 'number' ? x - y : collator.compare(String(x), String(y))
    return order * sign || b.added_on - a.added_on || a.hash.localeCompare(b.hash)
  })
}
export function rangeIds(rows: Torrent[], from: string, to: string) {
  const a = rows.findIndex((t) => t.hash === from),
    b = rows.findIndex((t) => t.hash === to)
  if (b < 0) return []
  if (a < 0) return [to]
  return rows.slice(Math.min(a, b), Math.max(a, b) + 1).map((t) => t.hash)
}
export function sharedCount(rows: Torrent[], selected: Set<string>) {
  const paths = new Set(rows.filter((t) => selected.has(t.hash) && t.content_path).map((t) => t.content_path))
  return rows.filter((t) => !selected.has(t.hash) && paths.has(t.content_path)).length
}
export const fraction = (n: number) => (!(n >= 0) ? '—' : n >= 9999 ? '∞' : n.toFixed(2))
export const percent = (n: number) =>
  !(n >= 0) ? '—' : n >= 1 ? '100%' : Math.min(99.9, Math.floor(n * 1000 + 1e-8) / 10) + '%'
export function size(n: number, binary = false) {
  if (!(n >= 0)) return '—'
  const scale = binary ? 1024 : 1000
  let i = 0
  while (n >= scale && i < 5) {
    n /= scale
    i++
  }
  const prefix = ['', 'K', 'M', 'G', 'T', 'P'][i]
  return `${Number(n.toFixed(i ? 2 : 0))} ${prefix}${i && binary ? 'i' : ''}B`
}
export function speed(n: number, binary = false) {
  return n >= 0 ? size(n, binary) + '/s' : '—'
}
const pad = (v: number) => String(v).padStart(2, '0')
export function eta(s: number) {
  if (!(s >= 0) || s >= 8640000) return '∞'
  if (s >= 86400) return `${Math.floor(s / 86400)}天${Math.floor(s / 3600) % 24}时`
  return (
    (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + pad(Math.floor(s / 60) % 60) + ':' + pad(Math.floor(s % 60))
  )
}
export function duration(s: number) {
  if (!(s >= 0)) return '—'
  if (s < 60) return s + ' 秒'
  if (s < 3600) return Math.floor(s / 60) + ' 分 ' + Math.floor(s % 60) + ' 秒'
  if (s < 86400) return Math.floor(s / 3600) + ' 时 ' + (Math.floor(s / 60) % 60) + ' 分'
  return Math.floor(s / 86400) + ' 天 ' + (Math.floor(s / 3600) % 24) + ' 时'
}
export function date(s: number) {
  if (!(s > 0)) return '—'
  const d = new Date(s * 1000)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
/** Preserve a recognizable prefix, episode identifier and release suffix. */
export function shortName(raw: string, width: number, measure: (s: string) => number) {
  if (measure(raw) <= width) return raw
  const letters = Array.from(raw)
  const episode = raw.match(
    /S\d{1,3}E\d{1,4}(?:E\d+)?|EP?\d{2,4}\b|第[零一二三四五六七八九十百0-9]+[集话話期]/i,
  )
  const tag = episode?.[0] ?? ''
  const idx = tag ? Array.from(raw.slice(0, episode?.index)).length : 0
  function format(n: number) {
    const end = Math.max(1, Math.round(n * (tag?.length ? 0.57 : 0.42)))
    const start = Math.max(1, n - end)
    if (!tag || start >= idx + Array.from(tag).length || letters.length - end <= idx)
      return letters.slice(0, start).join('') + '…' + letters.slice(-end).join('')
    const head = letters.slice(0, Math.min(start, idx)).join('')
    const tail = letters
      .slice(-Math.min(end, letters.length - idx - Array.from(tag).length) || letters.length)
      .join('')
    return head + (start < idx ? '…' : '') + tag + (tail ? '…' + tail : '')
  }
  let lo = 1,
    hi = letters.length,
    answer = ''
  while (lo < hi) {
    const middle = Math.floor((lo + hi) / 2),
      value = format(middle)
    if (measure(value) > width) hi = middle
    else {
      lo = middle + 1
      answer = value
    }
  }
  if (answer) {
    const clean = answer.replace(/[\s.·_-]*…[\s.·_-]*/g, '…')
    const pos = clean.lastIndexOf('…') + 1
    const tail = clean.slice(pos)
    // Prefer a full release token over half a resolution, codec or word.
    if (raw.endsWith(tail) && tail !== tag) {
      const left = raw.slice(0, raw.length - tail.length)
      const partial = /[A-Za-z0-9]$/.test(left) && /^[A-Za-z0-9]/.test(tail)
      const splitWeb = /(?:web|blu)[-_.]$/i.test(left) && /^(?:DL|Rip|Ray)[-_.]/i.test(tail)
      if (partial || splitWeb) {
        const next = tail.replace(/^[A-Za-z0-9]+(?:-(?:DL|Rip|Ray))?[\s.·_-]+/i, '')
        if (next.length >= 5 && (!tag || !tail.includes(tag) || next.includes(tag)))
          return clean.slice(0, pos) + next
      }
    }
    return clean
  }
  if (tag && measure(tag) <= width) return tag
  for (let n = 1; n <= letters.length; n++) {
    const next = letters.slice(0, n).join('') + '…'
    if (measure(next) > width) break
    answer = next
  }
  return answer || '…'
}
