import { nextTick, onMounted, onUnmounted, watch } from 'vue'
import { ui, mobile, dismiss } from './store.ts'

/** Keep one same-document entry for the topmost mobile interaction.
 * No task identifiers, searches or credentials go into history. */
export function useMobileBack() {
  const active = () =>
    mobile.value &&
    ui.session === 'ready' &&
    !!(ui.confirm || ui.panel || ui.detail || ui.selecting || ui.searching)
  let armed = history.state?.qbreezeOverlay === true
  let returning = false
  function reconcile() {
    if (returning) return
    try {
      if (active() && !armed) {
        history.pushState({ qbreezeOverlay: true }, '')
        armed = true
      } else if (!active() && armed) {
        returning = true
        history.back()
      }
    } catch {
      armed = false
      returning = false
    }
  }
  function back(event: PopStateEvent) {
    const hadEntry = armed
    armed = event.state?.qbreezeOverlay === true
    if (hadEntry && !returning && !armed && active()) dismiss()
    returning = false
    void nextTick(reconcile)
  }
  watch(active, reconcile, { flush: 'post' })
  onMounted(() => {
    // A page restored by reload should not reopen a stale form.
    if (armed) {
      history.replaceState(null, '')
      armed = false
    }
    window.addEventListener('popstate', back)
  })
  onUnmounted(() => window.removeEventListener('popstate', back))
}
