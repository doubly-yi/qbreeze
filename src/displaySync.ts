import { reactive, ref, watch, type Ref } from 'vue'
import { api, ApiError } from './api.ts'
import { readDisplay } from './display.ts'
import {
  changes,
  displayFields,
  displayKeys,
  displayPatch,
  isDisplayField,
  restoreDisplay,
} from './displayData.ts'

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
function readCache(storageKey: string) {
  try {
    const cache = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    if (record(cache)) return cache
  } catch {
    // A restricted browser can still sync in memory.
  }
  return {}
}

export function useDisplaySync(mobile: Ref<boolean>, hosts: () => string[]) {
  const storageKey = 'qbreeze-v1:' + location.pathname
  const cache = readCache(storageKey)
  const options = reactive(readDisplay(cache))
  const meta = record(cache.sync) ? cache.sync : {}
  const enabled = ref(meta.enabled !== false)
  const status = ref('等待同步')
  let first = meta.initialized !== true
  let pending = new Set<string>(Array.isArray(meta.pending) ? meta.pending.filter(isDisplayField) : [])
  const density = { mobileDense: meta.mobileDense === true, desktopDense: meta.desktopDense === true }
  const mode = () => (mobile.value ? 'mobileDense' : 'desktopDense')
  if (typeof meta[mode()] === 'boolean') options.dense = density[mode()]
  density[mode()] = options.dense
  let last = displayFields(options, density)
  let connected = false
  let loaded = false
  let generation = 0
  let busy = false
  let timer: ReturnType<typeof setTimeout> | undefined

  function persist() {
    const sync = { enabled: enabled.value, initialized: !first, pending: [...pending], ...density }
    try {
      localStorage.setItem(storageKey, JSON.stringify({ ...options, sync }))
    } catch {
      // Local storage may be unavailable or full.
    }
  }

  async function sync() {
    if (!connected || !enabled.value || busy || (loaded && !pending.size)) return
    const id = generation
    busy = true
    status.value = '同步中…'
    try {
      if (!loaded) {
        // Send just the requested keys in the body to keep hosts out of URLs.
        const keys = displayKeys(hosts(), last, pending)
        const data = await api.post('clientdata/load', { keys: JSON.stringify(keys) })
        if (id !== generation) return
        const restored = restoreDisplay(data, keys, last, pending, first)
        Object.assign(density, restored.density)
        Object.assign(options, restored.display, {
          dense: density[mode()],
          overviewCollapsed: options.overviewCollapsed,
        })
        last = displayFields(options, density)
        pending = restored.save
        first = false
        loaded = true
        persist()
      }
      if (pending.size) {
        const sent = last
        await api.post('clientdata/store', { data: JSON.stringify(displayPatch(sent, pending)) })
        if (id !== generation) return
        // An edit during the POST belongs to the next save.
        pending = changes(sent, last)
        persist()
      }
      if (!pending.size) clearTimeout(timer)
      status.value = pending.size ? '等待同步' : '已同步'
    } catch (error) {
      if (id !== generation) return
      const unsupported = error instanceof ApiError && [404, 405].includes(error.status)
      status.value = unsupported ? '当前 qB 不支持同步' : '同步失败，刷新后重试'
    } finally {
      if (id === generation) busy = false
    }
  }

  function schedule() {
    clearTimeout(timer)
    status.value = '等待同步'
    timer = setTimeout(() => {
      if (busy) schedule()
      else void sync()
    }, 1000)
  }
  function cancel() {
    generation++
    busy = false
    clearTimeout(timer)
    if (!loaded || pending.size) status.value = '等待同步'
  }
  function pause(endSession = false) {
    connected = false
    if (endSession) loaded = false
    cancel()
  }
  function connect() {
    if (connected) return
    connected = true
    void sync()
  }
  function flush() {
    if (!loaded || !pending.size || busy) return
    clearTimeout(timer)
    void sync()
  }

  watch(mobile, () => {
    options.dense = density[mode()]
    persist()
  })
  watch(options, () => {
    density[mode()] = options.dense
    const current = displayFields(options, density)
    const edits = changes(last, current)
    last = current
    if (enabled.value && edits.size) {
      for (const item of edits) pending.add(item)
      schedule()
    }
    persist()
  })
  watch(enabled, (on) => {
    if (!on) {
      loaded = false
      cancel()
      pending.clear()
      first = false
    } else void sync()
    persist()
  })
  return { options, enabled, status, connect, pause, flush }
}
