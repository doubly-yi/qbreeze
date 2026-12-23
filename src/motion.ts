import { nextTick, watch, type Ref, type ObjectDirective } from 'vue'

// Limit the lifetime of each motion to a single interaction. Live data updates never replay it.
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const running = new Map<HTMLElement, Animation>()
export function canMove() {
  return !reduced.matches && !document.hidden && typeof Element.prototype.animate === 'function'
}
export function stopMotion(el: HTMLElement) {
  const a = running.get(el)
  running.delete(el)
  a?.cancel()
}
reduced.addEventListener('change', () => {
  if (reduced.matches) for (const el of running.keys()) stopMotion(el)
})
export function glide(el: HTMLElement, frames: Keyframe[], duration = 220, done?: () => void) {
  stopMotion(el)
  if (!canMove()) {
    done?.()
    return
  }
  const a = el.animate(frames, { duration, easing: 'cubic-bezier(.22,.78,.2,1)' })
  running.set(el, a)
  const finish = () => {
    if (running.get(el) === a) running.delete(el)
    done?.()
  }
  a.finished.then(finish, finish)
}
function reveal(el: HTMLElement, direction: number, distance: number) {
  glide(
    el,
    [
      { transform: 'translateX(' + direction * distance + 'px)', opacity: 0.38 },
      { transform: 'translateX(0)', opacity: 1 },
    ],
    distance > 24 ? 245 : 190,
  )
}
export const vShift: ObjectDirective<HTMLElement, number> = {
  mounted(el, { modifiers, value }) {
    if (modifiers.in && value && canMove()) reveal(el, Math.sign(value), 17)
  },
  updated(el, { value, oldValue }) {
    if (oldValue != null && value !== oldValue && canMove()) reveal(el, Math.sign(value - oldValue), 17)
  },
  unmounted: stopMotion,
}

const previousLine = new WeakMap<HTMLElement, { left: number; width: number }>()
export const vRail: ObjectDirective<HTMLElement, string> = {
  beforeUpdate(el, { value, oldValue }) {
    if (oldValue === value || !canMove()) return
    const line = el.querySelector('.active-line')?.getBoundingClientRect()
    if (line?.width)
      previousLine.set(el, {
        left: line.left - el.getBoundingClientRect().left + el.scrollLeft,
        width: line.width,
      })
  },
  updated(el, { value, oldValue }) {
    if (value === oldValue) return
    const old = previousLine.get(el)
    previousLine.delete(el)
    const line = el.querySelector<HTMLElement>('.active-line')
    if (!line || !old || !canMove()) return
    const rect = line.getBoundingClientRect()
    if (rect.width)
      glide(
        line,
        [
          {
            transform:
              'translateX(' +
              (old.left - rect.left + el.getBoundingClientRect().left - el.scrollLeft) +
              'px) scaleX(' +
              old.width / rect.width +
              ')',
          },
          { transform: 'translateX(0) scaleX(1)' },
        ],
        245,
      )
  },
}

// A group's content may unmount while its parent dialog stays open.
// Record the actual scroll container before Vue replaces the children.
export function usePageMotion(root: Ref<HTMLElement | undefined>, depth: Ref<number>) {
  const positions = new Map<number, number>()
  const view = () => root.value?.querySelector<HTMLElement>('.panel-view:not([hidden])')
  const body = () => view()?.querySelector<HTMLElement>('.panel-main:not([inert])')
  watch(depth, async (to, from, onCleanup) => {
    if (!root.value || to === from) return
    const forward = to > from
    let stale = false
    onCleanup(() => {
      stale = true
    })
    if (forward) positions.set(from, body()?.scrollTop ?? 0)
    const wasTyping = document.activeElement?.matches('input[type=search]')
    const oldHeight = root.value.closest('.sheet')?.getBoundingClientRect().height
    await nextTick()
    if (stale || !root.value || to !== depth.value) return
    const page = view(),
      main = body()
    if (!page) return
    const inline = forward && main?.querySelector<HTMLElement>('[data-inline-page]')
    if (inline) inline.scrollIntoView({ block: 'nearest' })
    else if (main) main.scrollTop = forward ? 0 : (positions.get(to) ?? 0)
    if (!forward) for (const key of positions.keys()) if (key >= to) positions.delete(key)
    const sheet = page.closest<HTMLElement>('.sheet')
    if (!sheet?.contains(document.activeElement) || document.activeElement?.closest('[hidden]'))
      sheet?.focus({ preventScroll: true })
    if (!canMove()) return
    if (sheet && oldHeight) {
      stopMotion(sheet)
      const height = sheet.offsetHeight
      if (Math.abs(height - oldHeight) > 3)
        glide(sheet, [{ height: oldHeight + 'px' }, { height: height + 'px' }], 220)
    }
    if (inline) reveal(inline, 1, 12)
    else if (wasTyping && main) reveal(main, forward ? 1 : -1, 12)
    else reveal(page, forward ? 1 : -1, Math.min(50, page.clientWidth * 0.12))
  })
}

export function disableLeaving(el: Element) {
  el.setAttribute('inert', '')
  el.setAttribute('aria-hidden', 'true')
}
