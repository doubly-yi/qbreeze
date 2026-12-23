<script setup lang="ts">
import { ref, computed, onUnmounted } from 'vue'
import { ArrowDown, ArrowUp, Check, Pause, Play } from '@lucide/vue'
import { bucket, eta, fraction, percent, stateLabel, type Torrent } from './model.ts'
import { bytes, rate, inspect, toggleSelect, ui, site, command, filter } from './store.ts'
import { onPinch } from './viewport.ts'
import { speedsPaused } from './speeds.ts'
import TitleText from './TitleText.vue'
const p = defineProps<{ t: Torrent }>()
const kind = computed(() => bucket(p.t.state))
const hasMetadata = computed(
  () => p.t.has_metadata !== false && p.t.state !== 'metaDL' && p.t.state !== 'forcedMetaDL',
)
const known = (value: number) => Number.isFinite(value) && value >= 0
const complete = computed(() => kind.value === 'seed' || (kind.value !== 'down' && p.t.progress >= 1))
const stopped = computed(() => kind.value === 'stopped')
const primarySite = computed(() => p.t.sites.find((s) => filter.sites.includes(s)) || p.t.sites[0])
const siteName = computed(() => (primarySite.value ? site(primarySite.value) : '无站点'))
const primaryTag = computed(() => {
  const { labels, category } = p.t
  const distinct = (label: string) => label.toLowerCase() !== siteName.value.toLowerCase()
  if (!labels.length) return category && distinct(category) ? category : ''
  return labels.find((s) => filter.labels.includes(s) && distinct(s)) || labels.find(distinct)
})
const movingRate = computed(() => {
  if (speedsPaused.value || !hasMetadata.value) return ''
  const n = kind.value === 'down' ? p.t.dlspeed : kind.value === 'seed' ? p.t.upspeed : 0
  return Number.isFinite(n) && n > 0 ? rate(n) : ''
})
const showState = computed(
  () => !movingRate.value || !['downloading', 'uploading', 'stalledUP'].includes(p.t.state),
)
const remaining = computed(() => {
  const t = p.t
  if (kind.value === 'down' && movingRate.value && t.eta > 0) {
    const time = eta(t.eta)
    if (time !== '∞') return '剩 ' + time
  }
  return known(t.amount_left) && t.amount_left > 0 ? '剩余 ' + bytes(t.amount_left) : ''
})
const chosen = computed(() => ui.selected.has(p.t.hash))
let timer: ReturnType<typeof setTimeout>,
  origin: Touch | undefined,
  start = 0,
  suppress = false
const offset = ref<number>()
const peek = computed(() => ui.peek === p.t.hash)
function cancel() {
  if (!origin) return
  clearTimeout(timer)
  origin = undefined
  offset.value = undefined
  suppress = true
}
onPinch(cancel)
function begin(e: TouchEvent) {
  cancel()
  if (e.touches.length !== 1) return
  suppress = false
  if (ui.selecting) return
  origin = e.touches[0]
  start = peek.value ? -76 : 0
  timer = setTimeout(() => {
    suppress = true
    toggleSelect(p.t.hash)
  }, 500)
}
function move(e: TouchEvent) {
  if (!origin) return
  const point = e.touches[0]
  if (e.touches.length !== 1 || point.identifier !== origin.identifier || ui.selecting) return cancel()
  const dx = point.clientX - origin.clientX,
    dy = point.clientY - origin.clientY
  if (Math.abs(dy) + Math.abs(dx) > 7) clearTimeout(timer)
  if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.5) {
    suppress = true
    offset.value = Math.min(0, Math.max(-76, start + dx))
  }
}
function finish(e: TouchEvent) {
  if (!origin || e.touches.length || e.changedTouches[0]?.identifier !== origin.identifier) return cancel()
  clearTimeout(timer)
  origin = undefined
  if (offset.value !== undefined) ui.peek = offset.value < -35 ? p.t.hash : ''
  offset.value = undefined
}
function pointerDown(e: PointerEvent) {
  if (e.pointerType === 'mouse') suppress = false
}
function click(e: MouseEvent) {
  if (suppress && e.detail) {
    suppress = false
    return
  }
  inspect(p.t)
}
function swipeAction() {
  ui.peek = ''
  void command(stopped.value ? 'start' : 'stop', [p.t.hash])
}
onUnmounted(() => clearTimeout(timer))
</script>
<template>
  <div class="swipe-wrap" :class="[{ peek, dragging: offset !== undefined }, kind]">
    <button v-if="peek || offset !== undefined" class="swipe-act" @click="swipeAction">
      <component :is="stopped ? Play : Pause" :size="19" />{{ stopped ? '启动' : '停止' }}
    </button>
    <button
      class="task"
      :class="{ selected: chosen }"
      :style="offset === undefined ? {} : { transform: 'translateX(' + offset + 'px)', transition: 'none' }"
      @pointerdown="pointerDown"
      @click="click"
      @contextmenu.prevent
      @touchstart.passive="begin"
      @touchmove.passive="move"
      @touchend.passive="finish"
      @touchcancel.passive="cancel"
      :aria-pressed="ui.selecting ? chosen : undefined"
    >
      <span class="check" v-if="ui.selecting" :class="{ checked: chosen }"
        ><Check v-if="chosen" :size="14"
      /></span>
      <span class="task-body">
        <span class="main-line"><TitleText :name="t.name" /></span>
        <span class="metadata">
          <b>{{ siteName }}</b>
          <template v-if="primaryTag">
            <i class="dot">·</i><span class="tag-text">{{ primaryTag }}</span>
          </template>
          <template v-if="hasMetadata && known(t.size) && t.size > 0">
            <i class="dot">·</i><span class="sizetxt">{{ bytes(t.size) }}</span>
          </template>
        </span>
        <span class="task-flow">
          <span :class="{ 'sr-only': !showState }">{{ stateLabel(t.state) }}</span>
          <b v-if="movingRate">
            <component :is="kind === 'down' ? ArrowDown : ArrowUp" :size="14" aria-hidden="true" />
            {{ movingRate }}
          </b>
        </span>
        <span v-if="complete && (known(t.uploaded) || known(t.ratio))" class="stat-line seeding-stats">
          <span v-if="known(t.uploaded)"
            >已传 <b>{{ bytes(t.uploaded) }}</b></span
          >
          <span v-if="known(t.ratio)"
            >分享率 <b>{{ fraction(t.ratio) }}</b></span
          >
        </span>
        <span v-else-if="!complete && hasMetadata && (known(t.progress) || remaining)" class="stat-line">
          <template v-if="known(t.progress)">
            <b :class="{ percent: kind === 'down' }">{{ percent(t.progress) }}</b>
            <span class="meter"><i :style="{ width: percent(t.progress) }" /></span>
          </template>
          <span v-if="remaining" class="eta">{{ remaining }}</span>
        </span>
      </span>
    </button>
  </div>
</template>
