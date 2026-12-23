import { ref, computed, onBeforeUnmount, useTemplateRef } from 'vue'
import { onPinch } from './viewport.ts'
import { canMove, disableLeaving, glide, stopMotion } from './motion.ts'

/** One live tab at a time. Drag the current page, mount its neighbour only on commit. */
export function usePager(tabs: string[], enabled: () => boolean, initial = tabs[0]) {
  const tab = ref(tabs.includes(initial) ? initial : tabs[0])
  const index = computed(() => tabs.indexOf(tab.value))
  const nav = useTemplateRef<HTMLElement>('nav')
  const body = useTemplateRef<HTMLElement>('body')
  let direction = 1
  let leaving: HTMLElement | undefined
  let tracking: { x: number; y: number; start: number; id: number; horizontal: boolean } | null = null
  let offset = 0

  function restore() {
    const el = body.value
    if (!el) return
    const x = offset
    offset = 0
    el.style.removeProperty('transform')
    if (x) glide(el, [{ transform: 'translateX(' + x + 'px)' }, { transform: 'translateX(0px)' }], 175)
  }
  function select(next: number, dragged = false) {
    tracking = null
    if (next === index.value || next < 0 || next >= tabs.length) {
      restore()
      return
    }
    direction = Math.sign(next - index.value)
    if (!dragged) offset = 0
    tab.value = tabs[next]
    const list = nav.value,
      item = list?.querySelectorAll('button')[next]
    if (list && item) {
      const x = item.offsetLeft,
        end = x + item.offsetWidth
      const left = Math.max(end - list.clientWidth, Math.min(x, list.scrollLeft))
      if (left !== list.scrollLeft) list.scrollTo({ left, behavior: canMove() ? 'smooth' : 'auto' })
    }
  }

  function leave(node: Element, done: () => void) {
    const el = node as HTMLElement
    if (leaving && leaving !== el) {
      leaving.style.visibility = 'hidden'
      stopMotion(leaving)
    }
    disableLeaving(el)
    leaving = el
    const drag = offset
    const distance = Math.min(el.clientWidth * 0.21, 86)
    const end = drag - direction * distance
    const current = getComputedStyle(el)
    const from = current.transform === 'none' ? 'translateX(0px)' : current.transform
    const alpha = Number(current.opacity)
    glide(
      el,
      [
        { transform: from, opacity: alpha },
        { transform: 'translateX(' + end + 'px)', opacity: 0 },
      ],
      145,
      () => {
        if (leaving === el) leaving = undefined
        done()
      },
    )
  }
  function enter(node: Element, done: () => void) {
    const el = node as HTMLElement
    el.removeAttribute('inert')
    el.removeAttribute('aria-hidden')
    el.style.removeProperty('visibility')
    el.style.removeProperty('transform')
    const distance = direction * Math.min(el.clientWidth * (offset ? 0.34 : 0.2), offset ? 136 : 84)
    offset = 0
    glide(
      el,
      [
        { transform: 'translateX(' + distance + 'px)', opacity: 0.3 },
        { transform: 'translateX(0px)', opacity: 1 },
      ],
      235,
      done,
    )
  }
  function cancel() {
    tracking = null
    if (offset) restore()
  }
  onPinch(cancel)
  function start(e: TouchEvent) {
    cancel()
    if (!enabled() || e.touches.length !== 1 || !body.value || body.value.querySelector('form')) return
    const t = e.touches[0]
    // Leave system back/forward gestures, text selection, controls and horizontal strips alone.
    if (t.clientX < 24 || t.clientX > window.innerWidth - 24 || window.getSelection()?.toString()) return
    if (
      (e.target as Element).closest(
        'button, a, input, textarea, select, label, summary, [contenteditable], .segment, .chips, [inert]',
      )
    )
      return
    tracking = { x: t.clientX, y: t.clientY, id: t.identifier, start: e.timeStamp, horizontal: false }
  }
  function move(e: TouchEvent) {
    const t = e.touches[0]
    if (!tracking || !body.value) return
    if (e.touches.length !== 1 || t.identifier !== tracking.id) {
      cancel()
      return
    }
    const dx = t.clientX - tracking.x,
      dy = t.clientY - tracking.y
    if (!tracking.horizontal) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 9) return
      if (Math.abs(dx) < Math.abs(dy) * 1.35) {
        cancel()
        return
      }
      tracking.horizontal = true
      stopMotion(body.value)
    }
    if (!canMove()) return
    const edge = (index.value === 0 && dx > 0) || (index.value === tabs.length - 1 && dx < 0)
    const width = body.value.clientWidth
    offset = Math.sign(dx) * Math.min(width * 0.48, Math.abs(dx) * (edge ? 0.14 : 0.83))
    body.value.style.transform = 'translateX(' + offset + 'px)'
  }
  function end(e: TouchEvent) {
    const t = e.changedTouches[0]
    if (
      !tracking ||
      !tracking.horizontal ||
      e.touches.length ||
      !t ||
      t.identifier !== tracking.id ||
      !body.value
    ) {
      cancel()
      return
    }
    const dx = t.clientX - tracking.x,
      dt = e.timeStamp - tracking.start
    const threshold = Math.min(78, body.value.clientWidth * 0.2)
    if (Math.abs(dx) >= threshold || (Math.abs(dx) > 32 && dt < 190)) select(index.value - Math.sign(dx), true)
    else cancel()
  }
  onBeforeUnmount(() => {
    if (leaving) stopMotion(leaving)
    if (body.value) stopMotion(body.value)
  })
  return { tab, select, start, move, end, cancel, enter, leave }
}
