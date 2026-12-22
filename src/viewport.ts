import { onMounted, onUnmounted, watch } from 'vue'
import { mobile } from './store.ts'

/** iOS may move the visual viewport without resizing a fixed sheet when the keyboard opens. */
export function useViewport() {
  const viewport = window.visualViewport
  if (!viewport) return
  const root = document.documentElement
  let frame = 0
  function update() {
    if (!viewport) return
    const reduce = mobile.value && Math.abs(viewport.scale - 1) < 0.02 && innerHeight - viewport.height > 70
    root.toggleAttribute('data-keyboard', reduce)
    if (!reduce) {
      root.style.removeProperty('--keyboard-height')
      root.style.removeProperty('--keyboard-top')
      return
    }
    root.style.setProperty('--keyboard-height', Math.floor(viewport.height) + 'px')
    root.style.setProperty('--keyboard-top', Math.max(0, Math.floor(viewport.offsetTop)) + 'px')
    const field = document.activeElement
    if (field instanceof HTMLElement && field.matches('input,textarea,select')) {
      const panel = field.closest('.panel-main,.login')
      if (panel) {
        const target = field.getBoundingClientRect(),
          box = panel.getBoundingClientRect()
        if (target.bottom > box.bottom) panel.scrollTop += target.bottom - box.bottom + 8
        else if (target.top < box.top) panel.scrollTop -= box.top - target.top + 8
      }
    }
  }
  function schedule() {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(update)
  }
  watch(mobile, schedule)
  onMounted(() => {
    update()
    viewport.addEventListener('resize', schedule)
    viewport.addEventListener('scroll', schedule)
    document.addEventListener('focusin', schedule)
  })
  onUnmounted(() => {
    cancelAnimationFrame(frame)
    viewport.removeEventListener('resize', schedule)
    viewport.removeEventListener('scroll', schedule)
    document.removeEventListener('focusin', schedule)
    root.removeAttribute('data-keyboard')
    root.style.removeProperty('--keyboard-height')
    root.style.removeProperty('--keyboard-top')
  })
}
