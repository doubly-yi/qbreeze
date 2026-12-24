<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { ChevronDown, ChevronUp, GripVertical } from '@lucide/vue'
import { onPinch } from './viewport.ts'
import { columns, defaultColumns } from './columns.ts'
import { closePanel, mobile, options, protectChanges } from './store.ts'

const draft = ref([...options.columns])
const query = ref('')
const expanded = ref('')
const announcement = ref('')
const list = ref<HTMLElement>()
let restoreWidths = false
watch(
  () => options.columns,
  (columns, previous) => {
    if (
      !restoreWidths &&
      draft.value.length === previous.length &&
      draft.value.every((key, i) => key === previous[i])
    )
      draft.value = [...columns]
  },
)
protectChanges(
  () =>
    mobile.value &&
    ((restoreWidths && Object.keys(options.widths).length > 0) ||
      draft.value.length !== options.columns.length ||
      draft.value.some((key, i) => key !== options.columns[i])),
)

const visible = computed(() => {
  const text = query.value.trim().toLowerCase()
  return [...draft.value, ...Object.keys(columns).filter((c) => !draft.value.includes(c))].filter(
    (c) => columns[c].toLowerCase().includes(text) || c.includes(text),
  )
})
const movable = computed(() => visible.value.filter((c) => c !== 'name' && draft.value.includes(c)))

// When searching, keep non-matching columns in their original slots.
async function reorder(key: string, to: number, focus = false) {
  const keys = [...movable.value]
  const from = keys.indexOf(key)
  if (from < 0 || to < 0 || to >= keys.length || from === to) return
  keys.splice(from, 1)
  keys.splice(to, 0, key)
  let i = 0
  draft.value = draft.value.map((c) => (movable.value.includes(c) ? keys[i++] : c))
  announcement.value = `${columns[key]}，第 ${draft.value.indexOf(key) + 1} 列`
  if (focus) {
    await nextTick()
    const handle = list.value?.querySelector<HTMLButtonElement>(`[data-grip="${key}"]`)
    handle?.focus({ preventScroll: true })
    handle?.scrollIntoView({ block: 'nearest' })
  }
}
function keyMove(event: KeyboardEvent, key: string) {
  const index = movable.value.indexOf(key)
  const targets: Record<string, number> = {
    ArrowUp: index - 1,
    ArrowDown: index + 1,
    Home: 0,
    End: movable.value.length - 1,
  }
  if (!Object.hasOwn(targets, event.key)) return
  event.preventDefault()
  void reorder(key, targets[event.key], true)
}

interface Drag {
  id: number
  handle: HTMLElement
  rows: HTMLElement[]
  key: string
  from: number
  to: number
  origin: number
  x: number
  y: number
  frame: number
}
let drag: Drag | undefined
const moving = ref('')
let skipClick = false

function start(event: PointerEvent, key: string) {
  if (!list.value || drag || !event.isPrimary || event.button !== 0) return
  const handle = event.currentTarget as HTMLElement
  handle.setPointerCapture(event.pointerId)
  skipClick = false
  const from = movable.value.indexOf(key)
  drag = {
    id: event.pointerId,
    handle,
    key,
    from,
    to: from,
    rows: [...list.value.querySelectorAll<HTMLElement>('.column-row.reorderable')],
    origin: event.clientY - list.value.getBoundingClientRect().top + list.value.scrollTop,
    x: event.clientX,
    y: event.clientY,
    frame: 0,
  }
  window.addEventListener('keydown', cancelKey, true)
  window.addEventListener('blur', cancel)
  window.addEventListener('resize', cancel)
}
function inside(d: Drag, box: DOMRect) {
  return d.x >= box.left && d.x <= box.right && d.y >= box.top && d.y <= box.bottom
}

// Preview using transforms only. Keeping the captured handle mounted also makes
// cancelling a drag (including a release outside the sheet) non-destructive.
function preview() {
  const el = list.value,
    d = drag
  if (!el || !d || !moving.value) return
  cancelAnimationFrame(d.frame)
  const box = el.getBoundingClientRect()
  const row = d.rows[d.from],
    last = d.rows[d.rows.length - 1]
  if (inside(d, box)) {
    const velocity = Math.max(0, 44 - (box.bottom - d.y)) - Math.max(0, 44 - (d.y - box.top))
    const limit = Math.max(0, last.offsetTop + last.offsetHeight - box.height + 10)
    const top = el.scrollTop
    if (velocity < 0 || (velocity > 0 && top < limit)) {
      el.scrollTop = velocity < 0 ? top + velocity / 3 : Math.min(limit, top + velocity / 3)
      if (top !== el.scrollTop) d.frame = requestAnimationFrame(preview)
    }
  }
  const top = row.offsetTop,
    height = row.offsetHeight
  const target = top + (d.y - box.top + el.scrollTop) - d.origin
  const y = Math.max(d.rows[0].offsetTop, Math.min(last.offsetTop, target))
  const index = d.rows.findIndex((other) => y < other.offsetTop + other.offsetHeight / 2)
  d.to = index === -1 ? d.rows.length - 1 : index
  d.rows.forEach((other, i) => {
    const offset =
      i === d.from ? y - top : i > d.from && i <= d.to ? -height : i < d.from && i >= d.to ? height : 0
    other.style.transform = offset ? `translateY(${offset}px)` : ''
  })
}
function move(event: PointerEvent) {
  if (!drag || drag.id !== event.pointerId) return
  if (!moving.value) {
    if (Math.abs(event.clientY - drag.y) < 5) return
    moving.value = drag.key
    expanded.value = ''
    skipClick = true
  }
  drag.x = event.clientX
  drag.y = event.clientY
  preview()
}
function drop(event: PointerEvent) {
  if (!drag || drag.id !== event.pointerId) return
  move(event)
  const d = drag
  const apply = moving.value && list.value && inside(d, list.value.getBoundingClientRect())
  cancel()
  if (apply) void reorder(d.key, d.to)
}
function cancel() {
  const d = drag
  if (!d) return
  drag = undefined
  moving.value = ''
  cancelAnimationFrame(d.frame)
  d.rows.forEach((row) => row.style.removeProperty('transform'))
  if (d.handle.hasPointerCapture(d.id)) d.handle.releasePointerCapture(d.id)
  window.removeEventListener('keydown', cancelKey, true)
  window.removeEventListener('blur', cancel)
  window.removeEventListener('resize', cancel)
}
function cancelKey(event: KeyboardEvent) {
  event.preventDefault()
  event.stopPropagation()
  if (event.key === 'Escape') cancel()
}
function toggle(event: MouseEvent, key: string) {
  if (event.detail && skipClick) return
  expanded.value = expanded.value === key ? '' : key
}
watch([query, draft], () => {
  cancel()
  if (!movable.value.includes(expanded.value)) expanded.value = ''
})
watch(query, () => {
  if (list.value) list.value.scrollTop = 0
})
onPinch(cancel)
onBeforeUnmount(cancel)

function reset() {
  draft.value = [...defaultColumns]
  query.value = ''
  expanded.value = ''
  restoreWidths = true
  if (list.value) list.value.scrollTop = 0
}
function apply() {
  options.columns = [...draft.value]
  if (restoreWidths) options.widths = {}
  closePanel()
}
</script>
<template>
  <div class="toolbar">
    <input class="control" v-model="query" type="search" placeholder="查找列" aria-label="查找列" />
    <span role="status" class="column-announcement">{{ announcement }}</span>
  </div>
  <div ref="list" class="panel-main flush column-list" :class="{ dragging: moving }">
    <div
      v-for="c in visible"
      :key="c"
      class="menu-row column-row"
      :class="{ moving: moving === c, reorderable: movable.includes(c) }"
    >
      <label class="flex grow">
        <input type="checkbox" v-model="draft" :value="c" :disabled="c === 'name'" />
        {{ columns[c] }}
      </label>
      <template v-if="movable.includes(c)">
        <template v-if="expanded === c">
          <button
            :aria-label="'上移 ' + columns[c]"
            :disabled="movable[0] === c"
            @click="reorder(c, movable.indexOf(c) - 1, true)"
          >
            <ChevronUp :size="17" />
          </button>
          <button
            :aria-label="'下移 ' + columns[c]"
            :disabled="movable.at(-1) === c"
            @click="reorder(c, movable.indexOf(c) + 1, true)"
          >
            <ChevronDown :size="17" />
          </button>
        </template>
        <button
          :data-grip="c"
          :aria-expanded="expanded === c"
          :aria-label="'拖动排序 ' + columns[c]"
          title="拖动调整顺序，点击或按方向键微调"
          aria-keyshortcuts="ArrowUp ArrowDown Home End"
          @pointerdown="start($event, c)"
          @pointermove="move"
          @pointerup="drop"
          @pointercancel="cancel"
          @lostpointercapture="cancel"
          @click="toggle($event, c)"
          @keydown="keyMove($event, c)"
        >
          <GripVertical :size="18" />
        </button>
      </template>
    </div>
    <p class="empty" v-if="!visible.length">没有匹配的列</p>
  </div>
  <div class="panel-actions">
    <button class="outline" @click="reset">恢复默认</button>
    <button class="primary" @click="apply">完成</button>
  </div>
</template>
<style>
.column-list {
  position: relative;
  overflow-anchor: none;
}
.menu-row.column-row {
  padding: 0;
  gap: 0;
}
.column-row label {
  cursor: pointer;
  min-height: 44px;
}
.column-row button {
  width: 40px;
  min-height: 40px;
  border-radius: 9px;
  color: var(--sub);
}
.touch .column-row button {
  width: 44px;
  min-height: 44px;
}
.column-row [data-grip] {
  touch-action: none;
  cursor: grab;
  color: var(--quiet);
}
.column-row button[aria-expanded='true'],
.column-row.moving [data-grip] {
  background: var(--tone);
  color: var(--accent);
}
.column-list.dragging .column-row:not(.moving) {
  transition: transform 0.15s ease;
}
.column-row.moving {
  position: relative;
  z-index: 1;
  background: var(--elev);
  box-shadow: 0 4px 15px #11251f22;
  border-radius: 9px;
  outline: 1px solid var(--edge);
}
.column-row.moving [data-grip] {
  cursor: grabbing;
  opacity: 1;
}
.column-announcement {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
</style>
