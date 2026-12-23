<script setup lang="ts">
import Choice from './Choice.vue'
import { numericItems } from './choice.ts'
import { vShift } from './motion.ts'
import { ref, computed, shallowRef, watch } from 'vue'
import { api } from './api.ts'
import { date } from './model.ts'
import { usePoll } from './poll.ts'
const peer = ref(false),
  query = ref(''),
  level = ref(0),
  privateView = ref(true),
  limit = ref(100)
const types: Record<number, string> = { 1: '常规', 2: '信息', 4: '警告', 8: '严重' }
interface Entry {
  id: number
  type: number
  timestamp: number
  message: string
  blocked: boolean
  ip: string
  reason: string
}
const logs = shallowRef<Entry[]>([])
function text(r: Entry) {
  const raw = r.message || (r.ip || '') + ' ' + (r.reason || '')
  return privateView.value
    ? raw.replace(/(?:https?|udp|magnet):\S+/gi, '[链接已隐藏]').replace(/[a-z0-9_-]{32,}/gi, '…')
    : raw
}
const filtered = computed(() =>
  logs.value.filter(
    (r) =>
      (peer.value || !level.value || r.type === level.value) &&
      text(r).toLowerCase().includes(query.value.trim().toLowerCase()),
  ),
)
const { error, pending, reload } = usePoll(async () => {
  const page = peer.value
  const data = await api.get<Entry[]>(page ? 'log/peers' : 'log/main', {
    last_known_id: logs.value[0]?.id ?? -1,
  })
  if (peer.value === page) logs.value = [...data.reverse(), ...logs.value].slice(0, 5000)
}, 6000)
watch(peer, () => {
  logs.value = []
  limit.value = 100
  void reload()
})
</script>
<template>
  <div class="stack toolbar">
    <div class="segment full">
      <button :aria-pressed="!peer" @click="peer = false">运行日志</button
      ><button :aria-pressed="peer" @click="peer = true">用户日志</button>
    </div>
    <div class="flex full">
      <input class="control" type="search" placeholder="过滤日志" v-model="query" />
      <Choice
        style="max-width: 120px"
        aria-label="日志级别"
        v-if="!peer"
        v-model="level"
        :items="[[0, '所有级别'], ...numericItems(types)]"
      />
    </div>
    <label class="flex full explain"><input type="checkbox" v-model="privateView" />隐藏链接与长标识符</label>
  </div>
  <div class="panel-main flush" v-shift="Number(peer)">
    <p v-if="error" class="alert">{{ error }}</p>
    <p class="note" v-if="!filtered.length">{{ pending ? '正在读取…' : '暂无日志' }}</p>
    <div v-for="r in filtered.slice(0, limit)" :key="r.id" class="log-row">
      <span class="explain" :class="{ danger: r.type === 8 || r.blocked }"
        >{{ date(r.timestamp) }} · {{ peer ? (r.blocked ? '封禁' : '用户') : types[r.type] }}</span
      >
      <p class="wrap">{{ text(r) }}</p>
    </div>
    <button class="text-link full" v-if="filtered.length > limit" @click="limit += 100">显示更多</button>
  </div>
</template>
<style>
.log-row {
  border-top: 1px solid var(--line);
  padding: 10px 0;
  line-height: 1.65;
  font-size: 13px;
}
</style>
