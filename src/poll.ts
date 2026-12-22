import { ref, onMounted, onUnmounted } from 'vue'
import { errorText } from './api.ts'
/** On-demand data for a single visible panel. Ignore replies after disposal. */
export function usePoll(load: () => Promise<void>, ms = 5000) {
  const error = ref(''),
    pending = ref(true)
  let disposed = false,
    active = false,
    queued = false,
    timer: ReturnType<typeof setTimeout>
  async function reload() {
    if (disposed) return
    if (active) {
      queued = true
      return
    }
    active = true
    clearTimeout(timer)
    try {
      if (!document.hidden) await load()
      error.value = ''
    } catch (e) {
      error.value = errorText(e)
    } finally {
      active = false
      pending.value = false
      if (!disposed && queued) {
        queued = false
        void reload()
      } else if (!disposed && ms > 0 && !document.hidden) timer = setTimeout(reload, ms)
    }
  }
  function resume() {
    if (!document.hidden) void reload()
  }
  onMounted(() => {
    document.addEventListener('visibilitychange', resume)
    void reload()
  })
  onUnmounted(() => {
    disposed = true
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', resume)
  })
  return { error, pending, reload }
}
