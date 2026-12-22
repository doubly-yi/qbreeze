import { computed, reactive, ref, shallowRef, triggerRef, watch, watchEffect } from 'vue'
import {
  alias,
  bucket,
  cleanFilter,
  emptyData,
  filtered,
  groups,
  merge,
  rangeIds,
  size,
  speed,
  type Snapshot,
  type Torrent,
} from './model.ts'
import { api, ApiError, errorText, hashes, type Params, type QSettings } from './api.ts'
import { format } from './columns.ts'
import { readDisplay } from './display.ts'

export const db = shallowRef(emptyData())
export const prefs = shallowRef<QSettings>({})
export const filter = reactive(cleanFilter())
const mobileQuery = matchMedia('(max-width: 839px), (pointer:coarse) and (max-height:525px)')
const darkQuery = matchMedia('(prefers-color-scheme:dark)')
export const mobile = ref(mobileQuery.matches)
const dark = ref(darkQuery.matches)
mobileQuery.addEventListener('change', () => (mobile.value = mobileQuery.matches))
darkQuery.addEventListener('change', () => (dark.value = darkQuery.matches))
const storageKey = 'qbreeze-v1:' + location.pathname
function readOptions() {
  try {
    return readDisplay(JSON.parse(localStorage.getItem(storageKey) ?? '{}'))
  } catch {
    return readDisplay(null)
  }
}
export const options = reactive(readOptions())
filter.sort = options.sort
filter.desc = options.desc
watch(
  () => [filter.sort, filter.desc],
  () => {
    options.sort = filter.sort
    options.desc = filter.desc
  },
)
watch(options, (value) => {
  try {
    localStorage.setItem(storageKey, JSON.stringify(value))
  } catch {
    /* Private browsing can deny storage */
  }
})
watchEffect(() => {
  const useDark = options.theme === 'auto' ? dark.value : options.theme === 'dark'
  document.documentElement.className =
    (mobile.value ? 'touch' : 'desk') + (useDark ? ' dark' : '') + (options.dense ? ' dense' : '')
  document
    .querySelectorAll<HTMLMetaElement>('meta[name=theme-color]')
    .forEach((m) => (m.content = useDark ? '#161a1c' : '#ffffff'))
})
export type Panel =
  | 'add'
  | 'filters'
  | 'sites'
  | 'labels'
  | 'categories'
  | 'paths'
  | 'more'
  | 'columns'
  | 'global'
  | 'actions'
  | 'delete'
  | 'organize'
  | 'taskOptions'
  | 'limits'
  | 'location'
  | 'rename'
  | 'settings'
  | 'manage'
  | 'search'
  | 'rss'
  | 'creator'
  | 'logs'
  | 'about'
  | 'trackers'
  | 'appearance'
export const ui = reactive({
  session: 'loading' as 'loading' | 'login' | 'ready' | 'offline',
  version: '',
  apiVersion: '',
  problem: '',
  notice: '',
  saving: false,
  panel: null as Panel | null,
  detail: '',
  searching: false,
  selecting: false,
  selected: new Set<string>(),
  anchor: '',
  peek: '',
  actionIds: [] as string[],
  addUrl: '',
  addFiles: [] as File[],
  downloader: '',
  command: '',
  sidebar: true,
  scrollReset: 0,
  error: '',
  confirm: '' as string,
  confirmDanger: false,
  noticeTask: '',
})
export const all = computed(() => Array.from(db.value.torrents.values()))
export const rows = computed(() => filtered(all.value, filter, options.aliases))
export const detail = computed(() => db.value.torrents.get(ui.detail))
export const target = computed(() =>
  ui.actionIds.map((h) => db.value.torrents.get(h)).filter((t): t is Torrent => !!t),
)
export const counts = computed(() => {
  const c: Record<string, number> = { all: all.value.length, down: 0, seed: 0, stopped: 0, error: 0, busy: 0 }
  all.value.forEach((t) => c[bucket(t.state)]++)
  return c
})
export const facets = computed(() => ({
  sites: groups(all.value, 'sites'),
  labels: groups(all.value, 'labels'),
  categories: groups(all.value, 'category'),
  paths: groups(all.value, 'save_path'),
}))
export const bytes = (n: number) => size(n, options.binary)
export const rate = (n: number) => speed(n, options.binary)
export const cell = (t: Torrent, k: string) => format(t, k, options.binary, options.aliases)
export const site = (s: string) => alias(s, options.aliases)
export const number = (n: number) => n.toLocaleString('en-US')
export const facetsNames = { sites: '站点', labels: '标签', categories: '分类', paths: '路径' }
export type Facet = keyof typeof facetsNames
export function facetLabel(key: Facet, value: string) {
  if (!value) return { sites: '无站点', labels: '无标签', categories: '未分类', paths: '无路径' }[key]
  return key === 'sites' ? site(value) : value
}
export function clearFilter() {
  const { sort, desc } = filter
  Object.assign(filter, cleanFilter(), { sort, desc })
  ui.searching = false
}
export function toggleValue(arr: string[], v: string) {
  if (arr.includes(v)) arr.splice(arr.indexOf(v), 1)
  else arr.push(v)
}
export function chooseFacet(k: Facet, v: string) {
  filter[k] = filter[k].length === 1 && filter[k][0] === v ? [] : [v]
  closePanel()
}
export function sortBy(k: string) {
  if (filter.sort === k) filter.desc = !filter.desc
  else {
    filter.sort = k
    filter.desc = !['name', 'tracker', 'category', 'tags', 'state', 'priority', 'eta'].includes(k)
  }
}
export function cancelSelect() {
  ui.selecting = false
  ui.selected.clear()
  ui.anchor = ''
}
export function toggleSelect(hash: string, range = false) {
  const ids = range ? rangeIds(rows.value, ui.anchor, hash) : [hash]
  const remove = ui.selected.has(hash)
  for (const id of ids) {
    if (remove) ui.selected.delete(id)
    else ui.selected.add(id)
  }
  ui.selecting = mobile.value || ui.selected.size > 0
  ui.anchor = hash
  ui.peek = ''
}
export function allFiltered() {
  ui.selected = new Set(ui.selected.size === rows.value.length ? [] : rows.value.map((t) => t.hash))
  ui.selecting = mobile.value || ui.selected.size > 0
}
export function inspect(t: Torrent) {
  if (ui.selecting && mobile.value) toggleSelect(t.hash)
  else if (ui.peek) ui.peek = ''
  else ui.detail = ui.detail === t.hash ? '' : t.hash
}
watch(filter, () => {
  cancelSelect()
  ui.scrollReset++
  ui.peek = ''
  ui.detail = ''
})
watch(rows, (list) => {
  if (ui.detail && !db.value.torrents.has(ui.detail)) ui.detail = ''
  if (!ui.selected.size) return
  const visible = new Set(list.map((t) => t.hash))
  for (const hash of ui.selected) if (!visible.has(hash)) ui.selected.delete(hash)
  if (!ui.selected.size) cancelSelect()
})
let notification: ReturnType<typeof setTimeout>
export function toast(s: string, task = '') {
  clearTimeout(notification)
  ui.notice = s
  ui.noticeTask = task
  notification = setTimeout(
    () => {
      ui.notice = ''
      ui.noticeTask = ''
    },
    task ? 6800 : 3600,
  )
}
export async function viewAdded() {
  const id = ui.noticeTask
  if (!id || ui.saving || ui.panel) return
  if (!db.value.torrents.has(id)) await refresh(true)
  if (ui.session !== 'ready' || ui.noticeTask !== id || ui.panel) return
  if (!db.value.torrents.has(id)) {
    toast('列表尚未同步这项任务，请稍后查看')
    return
  }
  ui.notice = ''
  ui.noticeTask = ''
  ui.detail = id
}
let resolveAsk: ((answer: boolean) => void) | null = null
export function ask(message: string, danger = false) {
  if (resolveAsk) return Promise.resolve(false)
  ui.confirm = message
  ui.confirmDanger = danger
  return new Promise<boolean>((resolve) => (resolveAsk = resolve))
}
export function answer(value: boolean) {
  resolveAsk?.(value)
  resolveAsk = null
  ui.confirm = ''
}
export function open(panel: Panel, ids?: string[], command = '') {
  if (ids) ui.actionIds = [...new Set(ids)]
  ui.command = command
  ui.error = ''
  ui.panel = panel
  ui.peek = ''
}
export function openAdd(url = '', files: File[] = [], plugin = '') {
  ui.addUrl = url
  ui.addFiles = files
  ui.downloader = plugin
  open('add')
}
let unsaved: (() => boolean) | null = null
export function protectChanges(guard: (() => boolean) | null) {
  unsaved = guard
}
export function closePanel(force: boolean | Event = false) {
  if (ui.saving) return
  if (force !== true && unsaved?.()) {
    void ask('放弃还没有保存的更改？', true).then((yes) => {
      if (yes) closePanel(true)
    })
    return
  }
  ui.panel = null
  ui.error = ''
  ui.addUrl = ''
  ui.addFiles = []
  ui.downloader = ''
}
export function dismiss() {
  if (ui.confirm) answer(false)
  else if (ui.panel) closePanel()
  else if (ui.selecting) cancelSelect()
  else if (ui.detail) ui.detail = ''
  else if (ui.searching || filter.text) {
    ui.searching = false
    filter.text = ''
  } else ui.peek = ''
}
let timer: ReturnType<typeof setTimeout>
let generation = 0
let active: Promise<void> | undefined
function forget() {
  generation++
  clearTimeout(notification)
  ui.notice = ''
  ui.noticeTask = ''
  clearTimeout(timer)
  db.value = emptyData()
  prefs.value = {}
  cancelSelect()
  clearFilter()
  answer(false)
  ui.actionIds = []
  ui.saving = false
  closePanel(true)
  ui.detail = ''
  ui.problem = ''
  ui.session = 'login'
}
export function report(e: unknown) {
  if (e instanceof ApiError && ui.session === 'ready') {
    if (e.status === 401) {
      forget()
      return
    }
    // qB also uses 403 for an unwritable destination. Only abandon the
    // editor if the read-only session check fails with an auth error.
    if (e.status === 403) void refresh(true)
  }
  if (ui.panel) ui.error = errorText(e)
  else toast(errorText(e))
}
export async function preferences() {
  const id = generation
  const settings = await api.get<QSettings>('app/preferences')
  if (id === generation) prefs.value = settings
  return settings
}
async function poll(id: number) {
  try {
    const first = ui.session !== 'ready'
    const snap = await api.get<Snapshot>('sync/maindata', { rid: db.value.rid })
    if (id !== generation) return
    if (typeof snap?.rid !== 'number') throw new Error('无法识别 qB 的响应')
    if (first) {
      const [v, version] = await Promise.all([
        api.get<string>('app/version'),
        api.get<string>('app/webapiVersion'),
        preferences(),
      ])
      if (id !== generation) return
      ui.version = v
      ui.apiVersion = version
    }
    merge(db.value, snap)
    triggerRef(db)
    ui.problem = ''
    ui.session = 'ready'
  } catch (e) {
    if (id !== generation) return
    if (e instanceof ApiError && [401, 403].includes(e.status)) {
      forget()
      return
    }
    ui.problem = errorText(e)
    if (ui.session !== 'ready') ui.session = 'offline'
  } finally {
    if (id === generation) {
      clearTimeout(timer)
      if (!document.hidden && ui.session !== 'login') {
        timer = setTimeout(
          () => void refresh(),
          ui.problem ? 5500 : Math.max(1000, options.refresh || db.value.server.refresh_interval || 2000),
        )
      }
    }
  }
}
export async function refresh(force = false): Promise<void> {
  if (active) {
    await active
    if (!force || ui.session === 'login') return
    if (active) return active
  }
  clearTimeout(timer)
  active = poll(generation)
  try {
    await active
  } finally {
    active = undefined
  }
}
export async function login(username: string, password: string) {
  await api.post('auth/login', { username, password })
  ui.session = 'loading'
  await refresh(true)
}
export async function logout() {
  try {
    await api.post('auth/logout')
    forget()
  } catch (e) {
    report(e)
  }
}
/** Mutations run once. A timeout is ambiguous, so never automatically replay one. */
export async function run(work: () => Promise<unknown>, message = '操作已提交', close = true, clear = true) {
  if (ui.saving) return false
  const session = generation
  const panel = ui.panel
  const selected = clear ? [...ui.selected] : []
  ui.saving = true
  ui.error = ''
  try {
    await work()
    if (session !== generation) return false
    // The next action must see the refreshed state, especially after adding a torrent.
    await refresh(true)
  } catch (e) {
    if (session === generation) report(e)
    return false
  } finally {
    if (session === generation) ui.saving = false
  }
  if (session !== generation) return false
  if (
    clear &&
    selected.length &&
    ui.selected.size === selected.length &&
    selected.every((id) => ui.selected.has(id))
  )
    cancelSelect()
  // A background action can finish while the user is editing a different sheet.
  if (close && panel && panel === ui.panel) closePanel(true)
  if (message) toast(message)
  return true
}
export function command(
  name: string,
  ids: string[],
  params: Params = {},
  message = '操作已提交',
  close = true,
) {
  return run(() => api.post('torrents/' + name, { hashes: hashes(ids), ...params }), message, close)
}
export function connect() {
  void refresh()
  document.addEventListener('visibilitychange', () => {
    clearTimeout(timer)
    if (!document.hidden && ui.session !== 'login') void refresh(true)
  })
  window.addEventListener('online', () => {
    if (ui.session !== 'login') void refresh(true)
  })
  window.addEventListener('pageshow', (e) => {
    if (e.persisted && ui.session !== 'login') void refresh(true)
  })
}
