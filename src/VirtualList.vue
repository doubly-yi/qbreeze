<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted, watch, nextTick } from 'vue'
import { SearchX, Inbox } from '@lucide/vue'
import { rows, ui, all, clearFilter, toggleSelect, openAdd, filter, mobile } from './store.ts'
import { vShift } from './motion.ts'
const p = defineProps<{ height: number; headerHeight?: number }>()
const list = ref<HTMLElement>(),
  top = ref(0),
  view = ref(850)
const first = computed(() => Math.max(0, Math.min(rows.value.length - 1, Math.floor(top.value / p.height)) - 5))
const visible = computed(() =>
  rows.value.slice(first.value, first.value + Math.ceil(view.value / p.height) + 11),
)
function measure() {
  if (!list.value) return
  view.value = Math.max(0, list.value.clientHeight - (p.headerHeight || 0))
  top.value = list.value.scrollTop
}
function scrolled() {
  measure()
  ui.peek = ''
}
const observer = new ResizeObserver(measure)
onMounted(() => {
  observer.observe(list.value!)
  measure()
})
onUnmounted(() => observer.disconnect())
watch(
  () => ui.scrollReset,
  () => {
    if (list.value) list.value.scrollTop = top.value = 0
  },
)
watch(
  () => rows.value.length,
  () => nextTick(measure),
)
function selectViewport() {
  const start = Math.floor(top.value / p.height),
    end = Math.ceil((view.value + top.value) / p.height)
  const range = rows.value.slice(start, end)
  const unselect = range.every((t) => ui.selected.has(t.hash))
  for (const t of range) if (unselect === ui.selected.has(t.hash)) toggleSelect(t.hash)
}
defineExpose({ selectViewport })
</script>
<template>
  <div
    ref="list"
    class="scroller"
    v-shift="mobile ? ['all', 'down', 'seed', 'stopped'].indexOf(filter.state) : 0"
    @scroll.passive="scrolled"
    aria-label="任务列表"
  >
    <slot name="header" />
    <div
      v-if="rows.length"
      class="list-spacer"
      :style="{ height: rows.length * height + 'px', paddingTop: first * height + 'px' }"
    >
      <slot v-for="(t, i) of visible" :key="t.hash" :t="t" :i="i + first" />
    </div>
    <div v-else-if="!all.length" class="empty">
      <Inbox :size="34" /><strong>还没有任务</strong>
      <button class="soft" @click="openAdd()">添加第一个任务</button>
    </div>
    <div v-else class="empty">
      <SearchX :size="34" /><strong>没有匹配的任务</strong>
      <button class="soft" @click="clearFilter">清空筛选</button>
    </div>
  </div>
</template>
