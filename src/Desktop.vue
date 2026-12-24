<script setup lang="ts">
import { availableUpdate } from './updates.ts'
import { computed, ref, onMounted, onUnmounted, nextTick, watch } from 'vue'
import {
  ArrowDown,
  ArrowUp,
  Pause,
  CircleAlert,
  Layers,
  Tag,
  Folder,
  Globe,
  ChevronRight,
  Settings,
  Columns3,
  Plus,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  X,
  Check,
  PanelLeft,
  PanelRight,
} from '@lucide/vue'
import { states, bucket, percent, type Torrent } from './model.ts'
import { columns, colWidths } from './columns.ts'
import { minWidth } from './display.ts'
import {
  ui,
  filter,
  options,
  rows,
  counts,
  facets,
  facetsNames,
  facetLabel,
  chooseFacet,
  open,
  openAdd,
  number,
  inspect,
  sortBy,
  cell,
  allFiltered,
  toggleSelect,
  cancelSelect,
  type Facet,
} from './store.ts'
import Brand from './Brand.vue'
import SpeedSummary from './SpeedSummary.vue'
import Overview from './Overview.vue'
import StateLabel from './StateLabel.vue'
import SearchBox from './SearchBox.vue'
import TitleText from './TitleText.vue'
import ActiveFilters from './ActiveFilters.vue'
import BatchButtons from './BatchButtons.vue'
import VirtualList from './VirtualList.vue'
const statuses = { all: Layers, down: ArrowDown, seed: ArrowUp, stopped: Pause, error: CircleAlert }
const sections: { key: Facet; limit: number; icon: typeof Globe }[] = [
  { key: 'sites', limit: 5, icon: Globe },
  { key: 'labels', limit: 4, icon: Tag },
  { key: 'categories', limit: 4, icon: Folder },
]
const list = ref<InstanceType<typeof VirtualList>>()
const workspace = ref<HTMLElement>()
const table = ref<HTMLElement>()
const tableWidth = ref(1300)
const wideScreen = matchMedia('(min-width: 1280px)')
const wide = ref(wideScreen.matches)
function updateScreen() {
  wide.value = wideScreen.matches
}
const overviewLabel = computed(() => (options.overviewCollapsed ? '展开概览侧栏' : '收起概览侧栏'))
const observer = new ResizeObserver(([entry]) => (tableWidth.value = entry.contentRect.width))
onMounted(() => {
  observer.observe(table.value!)
  wideScreen.addEventListener('change', updateScreen)
})
onUnmounted(() => {
  observer.disconnect()
  wideScreen.removeEventListener('change', updateScreen)
})
const dragging = ref<{ key: string; start: number; width: number; next: number; pointer: number }>()
const maxWidth = (key: string) =>
  key === 'name' ? Math.min(1200, Math.max(180, tableWidth.value - 194)) : 1200
const clamp = (key: string, n: number) => Math.round(Math.min(maxWidth(key), Math.max(minWidth(key), n)))
function measured(event: Event) {
  return (event.currentTarget as HTMLElement).parentElement!.offsetWidth
}
function begin(event: PointerEvent, key: string) {
  if (event.button !== 0 || dragging.value) return
  const handle = event.currentTarget as HTMLElement
  const width = measured(event)
  handle.setPointerCapture(event.pointerId)
  dragging.value = { key, start: event.clientX, width, next: width, pointer: event.pointerId }
}
function move(event: PointerEvent) {
  const d = dragging.value
  if (d && d.pointer === event.pointerId) d.next = clamp(d.key, d.width + event.clientX - d.start)
}
function finish(event: PointerEvent) {
  const d = dragging.value
  if (!d || d.pointer !== event.pointerId) return
  if (d.next !== d.width) options.widths[d.key] = d.next
  dragging.value = undefined
}
function adjust(event: KeyboardEvent, key: string) {
  if (event.key === 'Enter' || event.key === 'Home') delete options.widths[key]
  else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
    options.widths[key] = clamp(key, measured(event) + (event.key === 'ArrowLeft' ? -10 : 10))
  else return
  event.preventDefault()
}
const widthOf = (k: string) => (dragging.value?.key === k ? dragging.value.next : options.widths[k])
// Only tighten defaults when the standard columns don't fit. User widths always win.
const compactWidths: Record<string, number> = {
  name: 176,
  tracker: 94,
  size: 76,
  state: 82,
  progress: 84,
  dlspeed: 84,
  upspeed: 84,
  uploaded: 80,
  ratio: 64,
}
const grid = computed(() => {
  let min = 50
  const defaults = tableWidth.value < 1060 ? compactWidths : colWidths
  const widths = options.columns.map((k) => {
    const custom = widthOf(k)
    const width = custom
      ? clamp(k, custom)
      : defaults[k] || colWidths[k] || Math.max(111, columns[k].length * 14 + 30)
    min += width
    return k === 'name' && !custom ? `minmax(${width}px,1fr)` : width + 'px'
  })
  return {
    '--template': '50px ' + widths.join(' '),
    '--min': min + 'px',
    '--row': options.dense ? '36px' : '47px',
  }
})
function showMenu(hash: string) {
  open('actions', ui.selected.has(hash) ? [...ui.selected] : [hash])
}
// Recheck on Tab so scrolling and column resizing don't leave hidden controls in the tab order.
function updateHeaderStops() {
  const area = workspace.value
  const pinned = table.value?.querySelector('.dhead')
  if (!area || !pinned) return
  const drawer = ui.detail && area.querySelector('.inspector')
  const left = pinned.getBoundingClientRect().right
  // The drawer may still be sliding in. Its width already reflects the final position.
  const right = area.getBoundingClientRect().right - (drawer ? drawer.getBoundingClientRect().width : 0)
  for (const control of area.querySelectorAll<HTMLElement>('.thead .sort-column, .thead .resize-column')) {
    const bounds = control.getBoundingClientRect()
    const start = pinned.contains(control) ? bounds.left : Math.max(left, bounds.left)
    control.tabIndex = drawer && start >= Math.min(right, bounds.right) ? -1 : 0
  }
}
watch(() => !!ui.detail, updateHeaderStops, { flush: 'post' })
async function inspectWithKeyboard(t: Torrent) {
  await inspect(t)
  await nextTick()
  if (ui.detail === t.hash) {
    workspace.value?.querySelector<HTMLElement>('.inspect-head button')?.focus({ preventScroll: true })
  }
}
// Restore the active row before Vue removes its marker. Filters and search keep their own focus.
watch(
  () => ui.detail,
  (hash) => {
    if (hash || (document.activeElement !== document.body && !document.activeElement?.closest('.inspector')))
      return
    table.value?.querySelector<HTMLElement>('.row-active')?.focus({ preventScroll: true })
  },
  { flush: 'sync' },
)
</script>
<template>
  <div class="pc-frame">
    <aside v-if="ui.sidebar" class="leftbar">
      <button title="收起侧栏" @click="ui.sidebar = false"><Brand /></button>
      <div class="left-scroll">
        <div class="pc-section">
          <button
            v-for="(icon, k) in statuses"
            :key="k"
            class="side-row"
            :class="{ 'side-here': filter.state === k }"
            @click="filter.state = k"
          >
            <component :is="icon" :size="16" />{{ k === 'all' ? '全部任务' : states[k]
            }}<small>{{ number(counts[k]) }}</small>
          </button>
        </div>
        <div v-for="s in sections" :key="s.key" class="pc-section">
          <button class="side-heading" @click="open(s.key)">
            {{ facetsNames[s.key] }}<span class="grow" /><ChevronRight :size="13" />
          </button>
          <button
            v-for="[v, count] in facets[s.key].slice(0, s.limit)"
            :key="v"
            class="side-row"
            :class="{ 'side-here': filter[s.key].includes(v) }"
            @click="chooseFacet(s.key, v)"
            :title="facetLabel(s.key, v)"
          >
            <component :is="s.icon" :size="16" /><span>{{ facetLabel(s.key, v) }}</span
            ><small>{{ number(count) }}</small>
          </button>
        </div>
      </div>
      <div class="pc-tools">
        <button class="side-row" aria-label="设置" @click="open('settings')">
          <Settings :size="16" />设置<small v-if="availableUpdate">有新版本</small>
        </button>
      </div>
    </aside>
    <main class="pc-main">
      <header class="pc-top">
        <button v-if="!ui.sidebar" class="iconbtn pc-icon" aria-label="打开侧栏" @click="ui.sidebar = true">
          <PanelLeft :size="17" />
        </button>
        <h1>{{ filter.state === 'all' ? '全部任务' : states[filter.state] }}</h1>
        <span class="count-total">{{ number(rows.length) }}</span>
        <button
          class="pc-speeds"
          aria-label="全局概览"
          aria-describedby="desktop-speeds"
          title="全局概览"
          @click="open('global')"
        >
          <SpeedSummary id="desktop-speeds" compact />
        </button>
        <span class="grow" />
        <div class="pc-search"><SearchBox /></div>
        <button class="iconbtn pc-icon" aria-label="筛选与排序" title="筛选与排序" @click="open('filters')">
          <SlidersHorizontal :size="17" />
        </button>
        <button class="iconbtn pc-icon" aria-label="自选显示列" title="自选显示列" @click="open('columns')">
          <Columns3 :size="17" />
        </button>
        <button class="primary add-top" aria-label="添加任务" @click="openAdd()">
          <Plus :size="17" /><span>添加任务</span>
        </button>
        <button
          v-if="wide"
          class="iconbtn pc-icon"
          :title="overviewLabel"
          :aria-label="overviewLabel"
          :aria-expanded="!options.overviewCollapsed"
          :disabled="!!ui.detail"
          @click="options.overviewCollapsed = !options.overviewCollapsed"
        >
          <PanelRight :size="17" />
        </button>
      </header>
      <ActiveFilters />
      <div v-if="ui.selected.size" class="pc-select">
        <button aria-label="取消选择" @click="cancelSelect"><X :size="17" /></button>
        <b>已选 {{ number(ui.selected.size) }} 项</b>
        <button class="scope-btn" @click="list?.selectViewport()">本屏</button>
        <button @click="allFiltered">{{ ui.selected.size === rows.length ? '取消全选' : '全选结果' }}</button>
        <span class="grow" /><BatchButtons />
      </div>
      <div ref="workspace" class="pc-workspace">
        <div
          ref="table"
          id="table-box"
          class="table-min"
          :style="grid"
          @keydown.tab.capture="ui.detail && updateHeaderStops()"
        >
          <VirtualList ref="list" :height="options.dense ? 36 : 47" :header-height="40">
            <template #header>
              <div class="thead">
                <button class="dcheck" aria-label="全选筛选结果" @click="allFiltered">
                  <span class="check" :class="{ checked: ui.selected.size }"
                    ><Check v-if="ui.selected.size === rows.length && rows.length" :size="12" /><span
                      v-else-if="ui.selected.size"
                      >−</span
                    ></span
                  >
                </button>
                <div v-for="k in options.columns" :key="k" :class="['dhead', { sorted: filter.sort === k }]">
                  <button class="sort-column" @click="sortBy(k)">
                    <span class="ellipsis">{{ columns[k] }}</span><component
                      v-if="filter.sort === k"
                      :is="filter.desc ? ChevronDown : ChevronUp"
                      :size="13"
                    />
                  </button>
                  <span
                    class="resize-column"
                    :class="{ sizing: dragging?.key === k }"
                    role="separator"
                    tabindex="0"
                    aria-orientation="vertical"
                    :aria-label="'调整' + columns[k] + '列宽'"
                    title="拖动调整列宽，双击复原"
                    @pointerdown="begin($event, k)"
                    @pointermove="move"
                    @pointerup="finish"
                    @pointercancel="dragging = undefined"
                    @lostpointercapture="dragging = undefined"
                    @keydown="adjust($event, k)"
                    @dblclick="delete options.widths[k]"
                  />
                </div>
              </div>
            </template>
            <template #default="{ t }">
              <div
                :key="t.hash"
                :class="[
                  'drow',
                  bucket(t.state),
                  { 'row-select': ui.selected.has(t.hash), 'row-active': ui.detail === t.hash },
                ]"
                tabindex="0"
                @keydown.enter.self.prevent="inspectWithKeyboard(t)"
                @keydown.space.self.prevent="toggleSelect(t.hash, $event.shiftKey)"
                @click="
                  $event.ctrlKey || $event.metaKey || $event.shiftKey
                    ? toggleSelect(t.hash, $event.shiftKey)
                    : inspect(t)
                "
                @contextmenu.prevent="showMenu(t.hash)"
              >
                <button
                  class="dcheck"
                  :aria-label="'选择 ' + t.name"
                  @click.stop="toggleSelect(t.hash, $event.shiftKey)"
                >
                  <span class="check" :class="{ checked: ui.selected.has(t.hash) }"
                    ><Check v-if="ui.selected.has(t.hash)" :size="12"
                  /></span>
                </button>
                <div
                  v-for="k in options.columns"
                  :key="k"
                  :class="['cell', 'key-' + k]"
                  :title="k === 'tracker' ? t.sites.join(' · ') : cell(t, k)"
                >
                  <TitleText v-if="k === 'name'" :name="t.name" />
                  <StateLabel v-else-if="k === 'state'" :state="t.state" />
                  <span v-else-if="k === 'progress' && t.progress < 1" class="cell-progress"
                    ><span class="meter"><i :style="{ width: percent(t.progress) }" /></span
                    >{{ percent(t.progress) }}</span
                  >
                  <span v-else-if="(k === 'upspeed' || k === 'dlspeed') && !t[k]" class="na">—</span>
                  <span v-else class="ellipsis" :class="{ 'done-progress': k === 'progress' }"
                    >{{ cell(t, k)
                    }}{{ k === 'tracker' && t.sites.length > 1 ? ' +' + (t.sites.length - 1) : '' }}</span
                  >
                </div>
              </div>
            </template>
          </VirtualList>
        </div>
        <aside
          v-if="wide && !options.overviewCollapsed"
          class="pc-overview"
          aria-label="全局概览"
          :inert="!!ui.detail"
        >
          <Overview compact />
        </aside>
        <slot />
      </div>
    </main>
  </div>
</template>
