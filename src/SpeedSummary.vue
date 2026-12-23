<script setup lang="ts">
import { computed } from 'vue'
import { ArrowDown, ArrowUp } from '@lucide/vue'
import { db, rate } from './store.ts'
import { speedsPaused } from './speeds.ts'
import SpeedChart from './SpeedChart.vue'
import MetricValue from './MetricValue.vue'

defineProps<{ compact?: boolean; inline?: boolean }>()
const directions = [
  { key: 'down', label: '下载速度', icon: ArrowDown, field: 'dl_info_speed' },
  { key: 'up', label: '上传速度', icon: ArrowUp, field: 'up_info_speed' },
] as const
const rates = computed(() =>
  directions.map((d) => {
    const current = db.value.server[d.field]
    return { ...d, value: !speedsPaused.value && Number.isFinite(current) ? rate(current) : '—' }
  }),
)
</script>
<template>
  <span class="speed-summary" :class="{ mini: compact, inline }">
    <span v-for="d of rates" :key="d.key" class="direction" :class="d.key" :title="d.label + ' ' + d.value">
      <span class="speed-label">
        <component :is="d.icon" :size="14" aria-hidden="true" />
        <span v-if="!compact" :class="{ 'sr-only': inline }">{{ d.label }}</span>
      </span>
      <MetricValue :value="d.value" />
      <SpeedChart v-if="compact" :direction="d.key" mini />
    </span>
    <SpeedChart v-if="!compact && !inline" class="combined" />
  </span>
</template>
<style scoped>
.speed-summary {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 14px;
  min-width: 0;
  --value-size: clamp(25px, 8vw, 32px);
}
.combined {
  grid-column: 1 / -1;
}
.speed-label {
  display: flex;
  align-items: center;
  gap: 2px;
  font-size: 12.5px;
  margin-bottom: 4px;
}
.direction {
  color: var(--accent);
  min-width: 0;
}
.up {
  color: var(--up);
}
.mini {
  width: 285px;
  max-width: 100%;
}
.mini,
.inline {
  --value-size: 13px;
  --unit-size: 11px;
}
.mini .direction,
.inline .direction {
  display: flex;
  align-items: center;
  gap: 3px;
  white-space: nowrap;
}
.mini .speed-label,
.inline .speed-label {
  margin: 0;
}
.inline {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 1px 12px;
}
.inline .direction {
  flex: none;
}
@container (max-width: 160px) {
  .inline {
    flex-direction: column;
  }
}
</style>
