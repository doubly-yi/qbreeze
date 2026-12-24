import { recordSpeeds, resetSpeeds, breakSpeeds, speedsPaused } from './speeds.ts'
import { createFileDraft } from './filePlan.ts'
import { closeChoice } from './choice.ts'
import {
  computed,
  nextTick,
  onScopeDispose,
  reactive,
  ref,
  shallowReactive,
  shallowRef,
  triggerRef,
  watch,
  watchEffect,
} from 'vue'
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
  type Aliases,
  type Snapshot,
  type Torrent,
} from './model.ts'
import { api, ApiError, errorText, hashes, type Params, type QSettings } from './api.ts'
import { format } from './columns.ts'
import { configuredName, readDisplay } from './display.ts'
import { useDisplaySync } from './displaySync.ts'
import { publicPrefs } from './admin.ts'
import { currentFrame, frames, pushFrame, subpage } from './navigation.ts'

export const db = shallowRef(emptyData())
export const prefs = shallowRef<QSettings>({})
export const filter = reactive(cleanFilter())
const mobileQuery = matchMedia('(max-width: 839px), (pointer:coarse) and (max-height:525px)')
const darkQuery = matchMedia('(prefers-color-scheme:dark)')
export const mobile = ref(mobileQuery.matches)
const dark = ref(darkQuery.matches)
mobileQuery.addEventListener('change', () => (mobile.value = mobileQuery.matches))
darkQuery.addEventListener('change', () => (dark.value = darkQuery.matches))
const displaySync = useDisplaySync(mobile, () => facets.value.sites.map(([host]) => host))
export const { options, enabled: syncEnabled, status: syncStatus } = displaySync
export const themeLabels: Record<string, string> = { auto: '跟随系统', light: '浅色', dark: '深色' }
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
  | 'tools'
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
  | 'certificate'
export const ui = reactive({
  session: 'loading' as 'loading' | 'login' | 'ready' | 'offline' | 'stopped',
  version: '',
  apiVersion: '',
  problem: '',
  notice: '',
  saving: false,
  panel: null as Panel | null,
  detail: '',
  fromRanking: false,
  detailTab: '概览',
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
export type PhonePage = 'transfers' | 'global' | 'settings'
// Root pages and their forms share navigation state. A transient add form
// sits above the current page and leaves its draft and scroll position intact.
export const phonePage = computed<PhonePage>(() => {
  const root = frames[0]?.name
  return mobile.value && !ui.detail && (root === 'settings' || root === 'global') ? root : 'transfers'
})
// Desktop selections are kept across a resize, but they belong only to the transfer list.
export const selectingTransfers = computed(() => phonePage.value === 'transfers' && ui.selecting)
export const showingPage = computed(
  () => phonePage.value !== 'transfers' && !frames.some((f) => f.name === 'add'),
)
export const pageOrder = computed(() => ['transfers', 'global', 'settings'].indexOf(phonePage.value))
export const all = computed(() => Array.from(db.value.torrents.values()))
// Keep the installed configuration separate from the user's synced overrides.
const siteDefaults = shallowRef<Aliases>({})
async function loadSiteDefaults() {
  try {
    const response = await fetch('./trackers.json', {
      cache: 'no-store',
      credentials: 'same-origin',
      redirect: 'error',
    })
    if (response.ok) siteDefaults.value = readDisplay({ aliases: await response.json() }).aliases
  } catch {
    // A server without the optional file still supports manual names.
  }
}
export const defaultSite = (host: string) => configuredName(host, siteDefaults.value)
const siteNames = computed(() => {
  const result: Aliases = { ...options.aliases }
  for (const [host] of facets.value.sites) {
    if (Object.hasOwn(result, host)) continue
    const label = defaultSite(host)
    if (label) result[host] = label
  }
  return result
})
export const rows = computed(() => filtered(all.value, filter, siteNames.value))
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
export const currentRate = (n: number) => (!speedsPaused.value && Number.isFinite(n) ? rate(n) : '—')
export const cell = (t: Torrent, k: string) => format(t, k, options.binary, siteNames.value)
export const site = (s: string) => alias(s, siteNames.value)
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
  closePanel(true)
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
// Keep pending file choices only for the lifetime of the open torrent.
// Switching detail tabs or crossing the mobile breakpoint remounts FilePanel.
const newDraft = () => shallowReactive(createFileDraft())
export const fileDraft = shallowRef(newDraft())
export const fileDirty = computed(() => fileDraft.value.pending > 0 || fileDraft.value.editing)
watch(
  () => ui.detail,
  (_, previous) => {
    if (previous) ui.fromRanking = false
    ui.detailTab = '概览'
    fileDraft.value = newDraft()
  },
  { flush: 'sync' },
)
async function changeDetail(hash: string, before?: () => void) {
  if (ui.saving || ui.confirm) return
  const current = ui.detail
  if (fileDirty.value && current !== hash) {
    if (!(await ask('放弃尚未保存的文件更改？', true))) return
    await nextTick()
    if (current !== ui.detail || ui.saving || ui.session !== 'ready') return
  }
  if (hash && !db.value.torrents.has(hash)) return toast('任务已不在列表中')
  before?.()
  ui.detail = hash
}
export function closeDetail(before?: () => void) {
  // Choosing a facet explicitly navigates to transfers. Otherwise go back to the source page.
  const returnToOverview = !before && mobile.value && ui.fromRanking
  void changeDetail('', returnToOverview ? () => open('global') : before)
}
export function inspect(t: Torrent) {
  if (ui.selecting && mobile.value) toggleSelect(t.hash)
  else if (ui.peek) ui.peek = ''
  else return changeDetail(ui.detail === t.hash ? '' : t.hash)
}
filter.sort = options.sort
filter.desc = options.desc
let restoringOrder = false
watch(
  () => [options.sort, options.desc] as const,
  ([sort, desc]) => {
    if (filter.sort === sort && filter.desc === desc) return
    restoringOrder = true
    Object.assign(filter, { sort, desc })
  },
)
watch(filter, () => {
  // A background sort update must not dismiss a task or cancel a selection.
  if (restoringOrder) {
    restoringOrder = false
    return
  }
  options.sort = filter.sort
  options.desc = filter.desc
  cancelSelect()
  ui.scrollReset++
  ui.peek = ''
  if (!fileDirty.value) ui.detail = ''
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
  await changeDetail(id)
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
  if (ui.panel === panel || ui.confirm) return
  // RSS can link back to its own settings ancestor. Never mount it twice.
  const ancestor = frames.findIndex((frame) => frame.name === panel)
  if (ancestor >= 0) {
    void leaveBranch(ancestor + 1, () => {
      while (frames.length > ancestor + 1) leavePanel(false)
    })
    return
  }
  if (ids) ui.actionIds = [...new Set(ids)]
  pushFrame(panel, ui.actionIds, command)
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
// An open child must neither trigger nor replace its parent's draft guard.
const unsaved = new Map<number, () => boolean>()
export function protectChanges(guard: () => boolean) {
  const id = currentFrame.value?.id
  if (id === undefined) return
  unsaved.set(id, guard)
  onScopeDispose(() => unsaved.delete(id))
}
async function leaveBranch(keep: number, proceed: () => void) {
  if (ui.saving || ui.confirm) return
  const origin = currentFrame.value
  if (frames.slice(keep).some((f) => unsaved.get(f.id)?.())) {
    if (!(await ask('放弃还没有保存的更改？', true))) return
    if (origin !== currentFrame.value || ui.saving || ui.session !== 'ready') return
  }
  proceed()
}
export function switchPage(page: PhonePage) {
  if (!mobile.value || ui.saving || ui.confirm || ui.detail || selectingTransfers.value) return
  if (page === phonePage.value) {
    if (page === 'transfers') ui.scrollReset++
    else if (subpage.value || frames.length > 1) closePanel()
    else document.querySelector('.page-host .panel-view:not([hidden]) .panel-main')?.scrollTo(0, 0)
    return
  }
  closeChoice()
  void leaveBranch(0, () => {
    leavePanel(true)
    if (page !== 'transfers') open(page)
  })
}
export function inspectRanked(t: Torrent) {
  void leaveBranch(0, () => {
    void changeDetail(t.hash, () => {
      ui.fromRanking = phonePage.value === 'global'
      leavePanel(true)
    })
  })
}
function leavePanel(complete: boolean) {
  if (complete) frames.length = 0
  else frames.pop()
  const parent = currentFrame.value
  ui.panel = parent?.name ?? null
  ui.actionIds = parent?.ids ?? []
  ui.command = parent?.command ?? ''
  ui.error = ''
  ui.addUrl = ''
  ui.addFiles = []
  ui.downloader = ''
}
// Only a completed operation or session change clears the whole stack.
export function closePanel(force: boolean | Event = false) {
  if (ui.saving) return
  if (force === true) {
    // The add button is a temporary overlay on the current mobile page.
    if (ui.panel === 'add' && phonePage.value !== 'transfers') return leavePanel(false)
    // A completed child action must not discard unrelated parent form edits.
    if (frames.slice(0, -1).some((f) => unsaved.get(f.id)?.())) return leavePanel(false)
    return leavePanel(true)
  }
  if (ui.confirm) return answer(false)
  if (subpage.value) {
    ui.error = ''
    subpage.value.back()
    return
  }
  if (!ui.panel) return closeDetail()
  void leaveBranch(frames.length - 1, () => leavePanel(false))
}
export function dismiss() {
  if (closeChoice()) return
  if (ui.confirm) answer(false)
  else if (ui.panel || subpage.value) closePanel()
  else if (ui.detail) closeDetail()
  else if (ui.selecting) cancelSelect()
  else if (ui.searching || filter.text) {
    ui.searching = false
    filter.text = ''
  } else ui.peek = ''
}
let timer: ReturnType<typeof setTimeout>
let generation = 0
let active: Promise<void> | undefined
let samplingSession = 0
function interruptSampling() {
  samplingSession++
  breakSpeeds()
}
function forget(next: 'login' | 'stopped' = 'login') {
  generation++
  displaySync.pause(true)
  clearTimeout(notification)
  ui.notice = ''
  ui.noticeTask = ''
  clearTimeout(timer)
  db.value = emptyData()
  resetSpeeds()
  prefs.value = {}
  cancelSelect()
  clearFilter()
  answer(false)
  ui.actionIds = []
  ui.saving = false
  leavePanel(true)
  ui.detail = ''
  ui.problem = ''
  ui.session = next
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
  if (id === generation) prefs.value = publicPrefs(settings)
  return settings
}
async function poll(id: number) {
  const session = samplingSession
  try {
    const first = ui.session !== 'ready'
    const snap = await api.get<Snapshot>('sync/maindata', { rid: db.value.rid })
    if (id !== generation) return
    if (typeof snap?.rid !== 'number') throw new Error('无法识别 qB 的响应')
    if (first) {
      void loadSiteDefaults()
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
    // Keep the incremental qB snapshot, but never chart a response requested before suspension.
    if (!document.hidden && session === samplingSession) recordSpeeds(db.value)
    triggerRef(db)
    ui.problem = ''
    ui.session = 'ready'
    displaySync.connect()
  } catch (e) {
    if (id !== generation) return
    if (e instanceof ApiError && [401, 403].includes(e.status)) {
      forget()
      return
    }
    interruptSampling()
    displaySync.pause()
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
function canPoll() {
  return ui.session !== 'login' && ui.session !== 'stopped'
}
export async function refresh(force = false): Promise<void> {
  if (!canPoll()) return
  if (active) {
    await active
    if (!force || !canPoll()) return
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
export async function shutdown() {
  if (ui.saving || ui.session !== 'ready') return
  const id = generation
  if (
    !(await ask(
      '关闭服务器上的 qBittorrent？所有任务都会停止，其他客户端也会断开。需要在服务器上重新启动 qB 才能恢复。',
      true,
    ))
  )
    return
  if (id !== generation || ui.saving) return
  ui.saving = true
  ui.error = ''
  try {
    // A successful shutdown must not be followed by the normal mutation's refresh.
    await api.post('app/shutdown')
    if (id === generation) {
      forget('stopped')
      ui.problem = '已请求关闭 qBittorrent。服务启动后可重新连接。'
    }
  } catch (e) {
    if (id === generation) report(e)
  } finally {
    if (id === generation) ui.saving = false
  }
}
export function reconnect() {
  if (ui.session === 'stopped') {
    ui.problem = ''
    ui.session = 'loading'
  }
  return refresh(true)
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
  function resume() {
    if (!canPoll()) return
    void refresh(true)
  }
  void refresh()
  document.addEventListener('visibilitychange', () => {
    clearTimeout(timer)
    if (document.hidden) {
      interruptSampling()
      displaySync.flush()
    } else resume()
  })
  window.addEventListener('offline', () => {
    interruptSampling()
    displaySync.pause()
  })
  window.addEventListener('online', resume)
  window.addEventListener('pageshow', (e) => {
    if (e.persisted && canPoll()) {
      interruptSampling()
      resume()
    }
  })
}
