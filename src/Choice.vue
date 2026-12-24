<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, useId, watch } from 'vue'
import { Check, ChevronDown } from '@lucide/vue'
import { ownChoice, type ChoiceValue, type Item } from './choice.ts'

const props = defineProps<{ items: readonly Item[] }>()
const model = defineModel<ChoiceValue>({ required: true })
const emit = defineEmits<{ change: [] }>()
const id = 'choice-' + useId()
const topLayer = typeof HTMLElement.prototype.showPopover === 'function'
const field = ref<HTMLButtonElement>()
const layer = ref<HTMLElement>()
const list = ref<HTMLElement>()
const host = shallowRef<Element>()
const menuName = ref('')
const selected = computed(() => props.items.findIndex(([value]) => Object.is(value, model.value)))
const label = computed(() => props.items[selected.value]?.[1] ?? String(model.value ?? ''))
const active = ref(-1)
const open = computed(() => !!host.value)
let release: (() => void) | undefined
let search = ''
let lastKey = 0
let frame = 0
let pointer: { x: number; y: number } | undefined
function hover(event: PointerEvent, index: number) {
  if (event.pointerType !== 'mouse' || event.buttons) return
  const x = event.clientX,
    y = event.clientY
  // Moving the list under a stationary pointer must not override keyboard focus.
  if (pointer?.x === x && pointer.y === y) return
  pointer = { x, y }
  active.value = index
}
function reveal() {
  const el = list.value,
    item = el?.children[active.value] as HTMLElement | undefined
  if (!el || !item) return
  const top = item.offsetTop - 5
  const bottom = item.offsetTop + item.offsetHeight + 5 - el.clientHeight
  if (top < el.scrollTop) el.scrollTop = top
  else if (bottom > el.scrollTop) el.scrollTop = bottom
}
// Position in the visible part of the window, including while a phone keyboard retracts.
function place() {
  const el = list.value,
    anchor = field.value
  if (!el || !anchor || !layer.value) return
  if (!anchor.offsetWidth || anchor.closest('[inert]')) return close()
  const viewport = window.visualViewport
  const inset = getComputedStyle(layer.value)
  const x = viewport?.offsetLeft ?? 0,
    y = viewport?.offsetTop ?? 0
  const left = x + parseFloat(inset.paddingLeft)
  const top = y + parseFloat(inset.paddingTop)
  const right = x + (viewport?.width ?? innerWidth) - parseFloat(inset.paddingRight)
  const bottom = y + (viewport?.height ?? innerHeight) - parseFloat(inset.paddingBottom)
  const r = anchor.getBoundingClientRect()
  const width = Math.min(right - left, Math.max(r.width, 180))
  el.style.width = width + 'px'
  el.style.left = Math.max(left, Math.min(r.left, right - width)) + 'px'
  const below = bottom - r.bottom - 6,
    above = r.top - top - 6
  const desired = Math.min(324, el.scrollHeight + 2)
  const up = below < desired && above > below
  const space = up ? above : below
  const overlap = space < Math.min(110, desired)
  el.style.maxHeight = Math.min(324, bottom - top, overlap ? bottom - top : space) + 'px'
  const height = el.offsetHeight
  const desiredTop = up ? r.top - height - 6 : r.bottom + 6
  el.style.top = Math.max(top, Math.min(desiredTop, bottom - height)) + 'px'
  el.style.transformOrigin = up ? 'bottom' : 'top'
  reveal()
}
function resize() {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(place)
}
function close() {
  if (!open.value) return
  release?.()
  release = undefined
  cancelAnimationFrame(frame)
  window.removeEventListener('resize', resize)
  window.visualViewport?.removeEventListener('resize', resize)
  window.visualViewport?.removeEventListener('scroll', resize)
  host.value = undefined
  active.value = -1
  search = ''
  pointer = undefined
}
onBeforeUnmount(close)
watch(
  () => props.items,
  (items, previous) => {
    if (!open.value) return
    if (!items.length) return close()
    // Many callers derive tuples on each render. A background refresh must not reset scrolling.
    if (
      items.length === previous.length &&
      items.every(([value, name], i) => Object.is(value, previous[i][0]) && name === previous[i][1])
    )
      return
    const focused = previous[active.value]
    const index = focused ? items.findIndex(([value]) => Object.is(value, focused[0])) : -1
    active.value = index >= 0 ? index : Math.max(0, selected.value)
    resize()
  },
)
async function show() {
  const anchor = field.value
  if (!anchor || open.value || !props.items.length) return
  anchor.focus({ preventScroll: true })
  // A combobox used as a labelling reference can expose its value instead of its name.
  const labelNodes = anchor.labels?.[0]?.childNodes
  menuName.value =
    anchor.getAttribute('aria-label') ||
    Array.from(labelNodes ?? [])
      .filter((node) => node.nodeType !== Node.COMMENT_NODE && !node.contains(anchor))
      .map((node) => node.textContent)
      .join('')
      .trim()
  release = ownChoice(close)
  active.value = Math.max(0, selected.value)
  // Older WebViews need to escape the animated sheet's clipping and transform.
  host.value = anchor.closest(topLayer ? '.sheet' : '.scrim') ?? document.body
  await nextTick()
  if (!open.value || !layer.value) return
  layer.value.showPopover?.()
  place()
  window.addEventListener('resize', resize)
  window.visualViewport?.addEventListener('resize', resize)
  window.visualViewport?.addEventListener('scroll', resize)
}
function choose(index: number) {
  const item = props.items[index]
  if (!item) return
  close()
  field.value?.focus({ preventScroll: true })
  if (!Object.is(model.value, item[0])) {
    model.value = item[0]
    emit('change')
  }
}
function key(e: KeyboardEvent) {
  if (e.isComposing || e.metaKey || e.ctrlKey || !props.items.length) return
  const expanded = open.value
  if (e.key === 'Tab') {
    close()
    return
  }
  const own = ['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' ', 'PageUp', 'PageDown']
  if (!own.includes(e.key) && !(expanded && e.key === 'Escape') && (e.key.length !== 1 || e.altKey)) return
  e.preventDefault()
  e.stopPropagation()
  if (e.key === 'Escape' || (expanded && e.altKey && e.key === 'ArrowUp')) return close()
  if (e.repeat && (e.key === 'Enter' || e.key === ' ')) return
  if (!expanded) void show()
  if (e.key === 'Enter' || e.key === ' ') {
    if (expanded) choose(active.value)
    return
  }
  let next = active.value
  if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = props.items.length - 1
  else if (e.key === 'ArrowDown') next += expanded ? 1 : 0
  else if (e.key === 'ArrowUp') next -= expanded ? 1 : 0
  else if (e.key === 'PageDown') next += 6
  else if (e.key === 'PageUp') next -= 6
  else {
    const char = e.key.toLocaleLowerCase()
    const time = performance.now()
    search = time - lastKey > 600 || search === char ? char : search + char
    lastKey = time
    const start = next + (search.length === 1 ? 1 : 0)
    for (let i = 0; i < props.items.length; i++) {
      const idx = (start + i) % props.items.length
      if (props.items[idx][1].toLocaleLowerCase().startsWith(search)) {
        next = idx
        break
      }
    }
  }
  active.value = Math.min(props.items.length - 1, Math.max(0, next))
  reveal()
}
</script>
<template>
  <button
    ref="field"
    v-bind="$attrs"
    class="control choice-button"
    type="button"
    role="combobox"
    tabindex="0"
    :id="id"
    aria-haspopup="listbox"
    :aria-expanded="open"
    :aria-controls="open ? id + '-list' : undefined"
    :aria-activedescendant="open ? id + '-' + active : undefined"
    :disabled="!items.length"
    @click="open ? close() : show()"
    @keydown="key"
    @blur="$event.relatedTarget && close()"
  >
    <span>{{ label }}</span><ChevronDown :size="16" aria-hidden="true" />
  </button>
  <Teleport v-if="host" :to="host">
    <div
      ref="layer"
      :popover="topLayer ? 'manual' : undefined"
      class="choice-layer"
      @mousedown.prevent
      @click.self.stop="close"
    >
      <div ref="list" :id="id + '-list'" class="choice-list" role="listbox" :aria-label="menuName">
        <div
          v-for="([, name], i) in items"
          :key="i"
          role="option"
          :id="id + '-' + i"
          :class="{ highlight: i === active && i !== selected }"
          :aria-selected="i === selected"
          @pointermove="hover($event, i)"
          @click.stop="choose(i)"
        >
          <span>{{ name }}</span><Check v-if="i === selected" :size="16" aria-hidden="true" />
        </div>
      </div>
    </div>
  </Teleport>
</template>
<style>
button.control.choice-button {
  display: flex;
  align-items: center;
  justify-content: space-between;
  text-align: left;
  gap: 7px;
  cursor: pointer;
  font-weight: 400;
  transition:
    border-color 0.15s,
    background-color 0.15s,
    box-shadow 0.15s;
}
.choice-button > span,
.choice-list [role='option'] > span {
  min-width: 0;
  white-space: normal;
  overflow-wrap: anywhere;
}
.choice-button > svg {
  color: var(--sub);
  transition: transform 0.18s ease;
}
.choice-button[aria-expanded='true'] > svg {
  color: var(--accent);
  transform: rotate(180deg);
}
button.control.choice-button:focus:not(:focus-visible, [aria-expanded='true']) {
  outline: 0;
  box-shadow: none;
  border-color: var(--edge);
}
button.control.choice-button[aria-expanded='true'],
button.control.choice-button:focus-visible {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 10%, transparent);
  outline: 0;
  background: var(--paper);
}
.choice-layer {
  position: fixed;
  inset: 0;
  z-index: 110;
  width: 100%;
  height: 100%;
  max-width: none;
  max-height: none;
  margin: 0;
  border: 0;
  padding: max(10px, env(safe-area-inset-top, 0px)) max(10px, env(safe-area-inset-right, 0px))
    max(10px, env(safe-area-inset-bottom, 0px)) max(10px, env(safe-area-inset-left, 0px));
  background: transparent;
  color: var(--ink);
  font: 14px/1.45 var(--font);
  overflow: hidden;
}
.choice-layer::backdrop {
  background: transparent;
}
.choice-list {
  position: absolute;
  padding: 5px;
  overflow: auto;
  overscroll-behavior: contain;
  border: 1px solid var(--edge);
  background: var(--elev);
  color: var(--body);
  border-radius: 14px;
  box-shadow:
    0 4px 12px #132a2210,
    0 14px 36px #14282314;
  scrollbar-width: thin;
  animation: choice-in 0.16s cubic-bezier(0.2, 0.76, 0.25, 1);
}
.dark .choice-list {
  box-shadow: 0 10px 34px #0006;
}
.choice-list [role='option'] {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 9px;
  padding: 7px 10px;
  min-height: 36px;
  cursor: pointer;
  border-radius: 9px;
  touch-action: pan-y;
}
.choice-list [role='option'].highlight {
  background: var(--muted);
  color: var(--ink);
}
.choice-list [aria-selected='true'] {
  color: var(--accent);
  background: var(--tone);
  font-weight: 550;
}
.choice-list [aria-selected='true'] svg {
  stroke-width: 2.1;
}
.touch .choice-list [role='option'] {
  min-height: 44px;
  padding: 9px 11px;
}
@keyframes choice-in {
  from {
    opacity: 0;
    transform: scale(0.985);
  }
}
</style>
