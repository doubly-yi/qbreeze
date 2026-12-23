import { onMounted, onUnmounted, watch } from 'vue'
import { mobile } from './store.ts'

// Each finger can land on a different component. Cancel the first gesture
// even when its element never receives the other finger's touchstart.
const interruptions = new Set<() => void>()
export function onPinch(cancel: () => void) {
  interruptions.add(cancel)
  onUnmounted(() => interruptions.delete(cancel))
}

function usePhoneScale() {
  const meta = document.querySelector<HTMLMetaElement>('meta[name=viewport]')
  if (!meta || (!navigator.maxTouchPoints && !matchMedia('(pointer: coarse)').matches)) return
  const base = meta.content
  watch(
    mobile,
    (phone, _, cleanup) => {
      if (!phone) return
      const root = document.documentElement
      root.setAttribute('data-fixed-scale', '')
      // WebKit uses the authored limits for focus zoom, but can still
      // deliver pinch gestures. Leave ordinary taps and scrolling native.
      meta.content = base + ',minimum-scale=1,maximum-scale=1,user-scalable=no'
      const active = { capture: true, passive: false }
      function prevent(e: Event) {
        if (e.cancelable) e.preventDefault()
      }
      function interrupt(e: Event) {
        prevent(e)
        for (const cancel of interruptions) cancel()
      }
      function start(e: TouchEvent) {
        if (e.touches.length > 1) interrupt(e)
      }
      document.addEventListener('touchstart', start, active)
      document.addEventListener('gesturestart', interrupt, active)
      document.addEventListener('gesturechange', prevent, active)
      cleanup(() => {
        document.removeEventListener('touchstart', start, true)
        document.removeEventListener('gesturestart', interrupt, true)
        document.removeEventListener('gesturechange', prevent, true)
        root.removeAttribute('data-fixed-scale')
        meta.content = base
      })
    },
    { immediate: true, flush: 'sync' },
  )
}

/** iOS may move the visual viewport without resizing a fixed sheet when the keyboard opens. */
export function useViewport() {
  usePhoneScale()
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
