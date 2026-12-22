<script lang="ts">
const ctx = document.createElement('canvas').getContext('2d')
</script>
<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from 'vue'
import { shortName } from './model.ts'
const p = defineProps<{ name: string }>()
const el = ref<HTMLElement>()
const shown = ref(p.name)
function fit() {
  if (!el.value || !ctx) return
  const node = el.value,
    style = getComputedStyle(node)
  ctx.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily
  shown.value = shortName(p.name, node.clientWidth - 2, (text) => ctx.measureText(text).width)
}
const observer = new ResizeObserver(fit)
onMounted(() => {
  fit()
  observer.observe(el.value!)
})
onUnmounted(() => observer.disconnect())
watch(() => p.name, fit, { flush: 'post' })
</script>
<template>
  <span class="filename" ref="el" :title="name">{{ shown }}</span>
</template>
