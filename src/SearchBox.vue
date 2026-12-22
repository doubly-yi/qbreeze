<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { X, Search } from '@lucide/vue'
import { filter, mobile } from './store.ts'
const input = ref<HTMLInputElement>()
onMounted(() => {
  if (mobile.value) input.value?.focus()
})
</script>
<template>
  <div class="search-box">
    <Search :size="17" />
    <input
      ref="input"
      id="task-search"
      v-model="filter.text"
      type="search"
      autocomplete="off"
      autocapitalize="off"
      placeholder="搜索任务、站点或标签"
      enterkeyhint="search"
      aria-label="搜索任务、站点或标签"
      @keydown.enter="!$event.isComposing && $event.keyCode !== 229 && input?.blur()"
    />
    <button
      v-if="filter.text"
      class="iconbtn"
      aria-label="清空搜索"
      @click="
        () => {
          filter.text = ''
          input?.focus()
        }
      "
    >
      <X :size="16" />
    </button>
    <kbd v-else-if="!mobile">/</kbd>
  </div>
</template>
