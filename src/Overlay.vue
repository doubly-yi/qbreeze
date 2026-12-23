<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { ChevronLeft, X } from '@lucide/vue'
import { ui } from './store.ts'
const p = defineProps<{ title: string; tall?: boolean; wide?: boolean; nested: boolean }>()
const emit = defineEmits<{ close: [] }>()
const box = ref<HTMLElement>()
const previous = document.activeElement as HTMLElement | null
let start: Touch | undefined
function down(e: TouchEvent) {
  start = e.touches.length === 1 ? e.touches[0] : undefined
}
function up(e: TouchEvent) {
  if (!start) return
  const point = e.changedTouches[0]
  const dy = point.clientY - start.clientY
  if (dy > 75 && dy > Math.abs(point.clientX - start.clientX) * 1.4) emit('close')
  start = undefined
}
function trap(e: KeyboardEvent) {
  if (e.key !== 'Tab' || !box.value) return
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
  <div class="scrim" :inert="!!ui.confirm">
    <section
      ref="box"
      :class="['sheet', { tall, wide }]"
      role="dialog"
      aria-modal="true"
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
        <span class="grow" />
        <button v-if="!nested" class="iconbtn" aria-label="关闭" :disabled="ui.saving" @click="emit('close')">
          <X :size="19" />
        </button>
      </div>
      <div v-if="ui.error" role="alert" class="alert">{{ ui.error }}</div>
      <slot />
    </section>
  </div>
</template>
