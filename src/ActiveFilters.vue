<script setup lang="ts">
import { computed } from 'vue'
import { X } from '@lucide/vue'
import { filter, clearFilter, facetLabel, toggleValue, type Facet } from './store.ts'
import { states } from './model.ts'
const chips = computed(() => {
  const result: { label: string; remove: () => void }[] = []
  if (!['all', 'down', 'seed', 'stopped'].includes(filter.state))
    result.push({ label: states[filter.state], remove: () => (filter.state = 'all') })
  for (const k of ['sites', 'labels', 'categories', 'paths'] as Facet[])
    for (const v of filter[k]) result.push({ label: facetLabel(k, v), remove: () => toggleValue(filter[k], v) })
  for (const v of filter.excludeTags)
    result.push({ label: '排除 ' + v, remove: () => toggleValue(filter.excludeTags, v) })
  return result
})
</script>
<template>
  <div v-if="chips.length" class="active-filters">
    <button class="clear-all" @click="clearFilter">清空筛选</button>
    <button v-for="(chip, i) in chips" :key="i" class="applied" @click="chip.remove">
      <span class="ellipsis">{{ chip.label }}</span><X :size="12" />
    </button>
  </div>
</template>
