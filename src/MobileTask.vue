<script setup lang="ts">
import { ref, computed, onUnmounted } from 'vue'
import { Check, Clock3, Globe, Pause, Play } from '@lucide/vue'
import { bucket, eta, fraction, percent, type Torrent } from './model.ts'
import { bytes, rate, inspect, toggleSelect, ui, site, command, filter } from './store.ts'
import { onPinch } from './viewport.ts'
import TitleText from './TitleText.vue'
import StateLabel from './StateLabel.vue'
const p = defineProps<{ t: Torrent }>()
const kind = computed(() => bucket(p.t.state))
const complete = computed(() => kind.value === 'seed' || (kind.value !== 'down' && p.t.progress >= 1))
const stopped = computed(() => kind.value === 'stopped')
const primarySite = computed(() => p.t.sites.find((s) => filter.sites.includes(s)) || p.t.sites[0])
const primaryTag = computed(() => p.t.labels.find((s) => filter.labels.includes(s)) || p.t.labels[0])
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
        <span class="main-line"><TitleText :name="t.name" /><StateLabel :state="t.state" /></span>
        <span class="meta-line">
          <span class="metadata">
            <Globe class="ico" :size="13" />
            <b
              >{{ primarySite ? site(primarySite) : '无站点'
              }}{{ t.sites.length > 1 ? ' +' + (t.sites.length - 1) : '' }}</b
            >
            <template v-if="primaryTag || t.category"
              ><i class="dot">·</i
              ><span class="tag-text"
                >{{ primaryTag || t.category
                }}{{ t.labels.length > 1 ? ' +' + (t.labels.length - 1) : '' }}</span
              ></template
            >
            <i class="dot">·</i><span class="sizetxt">{{ bytes(t.size) }}</span>
          </span>
        </span>
        <span v-if="complete" class="stat-line">
          <b class="nums">{{ rate(t.upspeed) }}</b><span class="grow" />
          <span class="seeding-stats"
            ><span
              >已传 <b>{{ bytes(t.uploaded) }}</b></span
            ><span
              >分享率 <b>{{ fraction(t.ratio) }}</b></span
            ></span
          >
        </span>
        <span v-else class="stat-line">
          <b :class="{ percent: kind === 'down' }">{{ percent(t.progress) }}</b>
          <span class="meter"><i :style="{ width: percent(t.progress) }" /></span>
          <template v-if="kind === 'down'">
            <b>{{ rate(t.dlspeed) }}</b><span class="eta"><Clock3 :size="12" />{{ eta(t.eta) }}</span>
          </template>
          <span v-else class="eta">剩余 {{ bytes(t.amount_left) }}</span>
        </span>
      </span>
    </button>
  </div>
</template>
