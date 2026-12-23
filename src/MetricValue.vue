<script setup lang="ts">
import { computed } from 'vue'
const p = defineProps<{ value: string }>()
const parts = computed(() => p.value.split(' '))
</script>
<template>
  <b class="metric-value"
    >{{ parts[0] }}<small v-if="parts[1]">{{ ' ' + parts[1] }}</small></b
  >
</template>
<style scoped>
.metric-value {
  font-size: var(--value-size, 22px);
  line-height: 1.28;
  font-weight: 600;
  letter-spacing: -0.025em;
  overflow-wrap: anywhere;
}
small {
  color: var(--sub);
  letter-spacing: 0;
  font-size: var(--unit-size, 12px);
  font-weight: 480;
}
</style>
