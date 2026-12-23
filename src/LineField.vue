<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'

// Paths and names must remain single-line values, even when the preview wraps.
const value = defineModel<string>({ required: true })
const field = ref<HTMLTextAreaElement>()
let width = 0
function fit() {
  const el = field.value
  if (!el?.clientWidth) return
  width = el.clientWidth
  const top = el.scrollTop
  el.style.height = 'auto'
  el.style.height = el.scrollHeight + el.offsetHeight - el.clientHeight + 'px'
  el.scrollTop = top
}
const observer = new ResizeObserver(() => {
  if (field.value?.clientWidth !== width) fit()
})
onMounted(() => {
  fit()
  observer.observe(field.value!)
})
onUnmounted(() => observer.disconnect())
watch(value, fit, { flush: 'post' })
function singleLine(e: Event) {
  const el = e.target as HTMLTextAreaElement
  if (!/[\r\n]/.test(el.value)) return
  const caret = el.value.slice(0, el.selectionStart).replace(/[\r\n]/g, '').length
  el.value = el.value.replace(/[\r\n]/g, '')
  el.setSelectionRange(caret, caret)
}
function enter(e: KeyboardEvent) {
  if (e.isComposing || e.keyCode === 229) return
  e.preventDefault()
  field.value?.blur()
}
</script>
<template>
  <textarea
    class="control line-field"
    ref="field"
    rows="1"
    v-model="value"
    autocapitalize="none"
    autocomplete="off"
    spellcheck="false"
    enterkeyhint="done"
    aria-multiline="false"
    @input.capture="singleLine"
    @keydown.enter="enter"
  />
</template>
<style scoped>
textarea.control.line-field {
  min-height: 44px;
  max-height: 148px;
  overflow-wrap: anywhere;
  resize: none;
  scrollbar-width: thin;
}
</style>
