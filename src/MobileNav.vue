<script setup lang="ts">
import { availableUpdate } from './updates.ts'
import { ArrowDownUp, ChartNoAxesColumn, Plus, Settings } from '@lucide/vue'
import { ui, openAdd, phonePage, switchPage, showingPage, selectingTransfers } from './store.ts'
import BatchButtons from './BatchButtons.vue'
const destinations = [
  ['transfers', '传输', '传输', ArrowDownUp],
  ['global', '概览', '全局概览', ChartNoAxesColumn],
  ['settings', '设置', '设置', Settings],
] as const
</script>
<template>
  <footer class="mobile-foot" :inert="!!ui.confirm || !!ui.detail || (!!ui.panel && !showingPage)">
    <div v-if="selectingTransfers" class="multi-foot"><BatchButtons /></div>
    <div v-else role="navigation" aria-label="主导航">
      <button
        v-for="[id, title, label, icon] in destinations"
        :key="id"
        class="navitem"
        :class="{ 'nav-on': phonePage === id, 'has-update': id === 'settings' && availableUpdate }"
        :aria-description="id === 'settings' && availableUpdate ? '有新版本' : undefined"
        :aria-label="label"
        :aria-current="phonePage === id ? 'page' : undefined"
        :disabled="ui.saving"
        @click="switchPage(id)"
      >
        <component :is="icon" :size="21" />{{ title }}
      </button>
      <button class="main-plus" aria-label="添加任务" :disabled="!!ui.panel && ui.saving" @click="openAdd()">
        <span><Plus :size="24" /></span>
      </button>
    </div>
  </footer>
</template>
<style scoped>
.has-update {
  position: relative;
}
.has-update::after {
  content: '';
  position: absolute;
  top: calc(50% - 21px);
  left: calc(50% + 9px);
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--accent);
  box-shadow: 0 0 0 2px var(--paper);
}
</style>
