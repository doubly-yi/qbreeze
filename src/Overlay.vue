<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { X } from '@lucide/vue'
import { ui } from './store.ts'
const p = defineProps<{ title: string; tall?: boolean; wide?: boolean }>()
const emit = defineEmits<{ close: [] }>()
const box = ref<HTMLElement>()
const previous = document.activeElement as HTMLElement | null
let start = 0
function down(e: TouchEvent) {
  start = e.touches[0].clientY
}
function up(e: TouchEvent) {
  if (e.changedTouches[0].clientY - start > 75) emit('close')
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
  <div class="scrim" :inert="!!ui.confirm" @click.self="emit('close')">
    <section
      ref="box"
      :class="['sheet', { tall, wide }]"
      role="dialog"
      aria-modal="true"
      :aria-label="p.title"
      tabindex="-1"
      @keydown="trap"
    >
      <div class="sheet-head" @touchstart.passive="down" @touchend.passive="up">
        <h2 class="ellipsis">{{ title }}</h2>
        <span class="grow" /><slot name="right" />
        <button class="iconbtn" aria-label="关闭" :disabled="ui.saving" @click="emit('close')">
          <X :size="19" />
        </button>
      </div>
      <div v-if="ui.error" role="alert" class="alert">{{ ui.error }}</div>
      <slot />
    </section>
  </div>
</template>
