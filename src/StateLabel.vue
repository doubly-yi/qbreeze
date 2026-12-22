<script setup lang="ts">
import { computed } from 'vue'
import { ArrowDown, ArrowUp, Pause, CircleAlert, Clock3 } from '@lucide/vue'
import { bucket, stateLabel } from './model.ts'
const p = defineProps<{ state: string }>()
const icons = { down: ArrowDown, seed: ArrowUp, stopped: Pause, error: CircleAlert, busy: Clock3 }
const kind = computed(() => bucket(p.state))
</script>
<template>
  <span
    class="status"
    :class="kind"
    :title="state === 'stalledUP' ? '做种中，等待用户连接' : stateLabel(state)"
  >
    <component :is="icons[kind]" :size="14" />{{ stateLabel(state) }}
  </span>
</template>
