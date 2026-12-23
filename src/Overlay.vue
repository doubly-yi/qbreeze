<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { ChevronLeft, X } from '@lucide/vue'
import { ui, pageOrder } from './store.ts'
import { onPinch } from './viewport.ts'
import { vShift } from './motion.ts'
const p = defineProps<{ title: string; page?: boolean; tall?: boolean; wide?: boolean; nested: boolean }>()
const emit = defineEmits<{ close: [] }>()
const box = ref<HTMLElement>()
const previous = document.activeElement as HTMLElement | null
let start: Touch | undefined
onPinch(() => {
  start = undefined
})
function down(e: TouchEvent) {
  if (p.page) return
  start = e.touches.length === 1 ? e.touches[0] : undefined
}
function up(e: TouchEvent) {
  const origin = start
  start = undefined
  const point = e.changedTouches[0]
  if (!origin || e.touches.length || !point || point.identifier !== origin.identifier) return
  const dy = point.clientY - origin.clientY
  if (dy > 75 && dy > Math.abs(point.clientX - origin.clientX) * 1.4) emit('close')
}
function trap(e: KeyboardEvent) {
  if (p.page || e.key !== 'Tab' || !box.value) return
  const elements = [
    ...box.value.querySelectorAll<HTMLElement>('a,button,input,select,textarea,summary,[tabindex="0"]'),
  ].filter((el) => el.offsetWidth && !el.hasAttribute('disabled'))
  if (!elements.length) return
  if (
    !box.value.contains(document.activeElement) ||
    (e.shiftKey && elements[0] === document.activeElement) ||
    (!e.shiftKey && elements.at(-1) === document.activeElement)
  ) {
    e.preventDefault()
    elements[e.shiftKey ? elements.length - 1 : 0].focus()
  }
}
onMounted(() => box.value?.focus({ preventScroll: true }))
onUnmounted(() => previous?.focus({ preventScroll: true }))
</script>
<template>
  <div :class="page ? 'page-host' : 'scrim'" :inert="!!ui.confirm" v-shift.in="page ? pageOrder : 0">
    <section
      ref="box"
      :class="['sheet', { tall, wide }]"
      :role="page ? 'region' : 'dialog'"
      :aria-modal="page ? undefined : true"
      :aria-label="p.title"
      tabindex="-1"
      @keydown="trap"
    >
      <div
        class="sheet-head"
        :class="{ nested }"
        @touchstart.passive="down"
        @touchend.passive="up"
        @touchcancel="start = undefined"
      >
        <button
          v-if="nested"
          type="button"
          class="back-link"
          aria-label="返回上一级"
          :disabled="ui.saving"
          @click="emit('close')"
        >
          <ChevronLeft :size="20" />返回
        </button>
        <h2 :key="title" class="ellipsis">{{ title }}</h2>
        <span v-if="!nested" class="grow" />
        <slot name="trailing" />
        <button
          v-if="!nested && !page"
          class="iconbtn"
          aria-label="关闭"
          :disabled="ui.saving"
          @click="emit('close')"
        >
          <X :size="19" />
        </button>
      </div>
      <div v-if="ui.error" role="alert" class="alert">{{ ui.error }}</div>
      <slot />
    </section>
  </div>
</template>
