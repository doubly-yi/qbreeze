<script setup lang="ts">
import Choice from './Choice.vue'
import { computed, ref, shallowRef, triggerRef } from 'vue'
import { Plus, Ban } from '@lucide/vue'
import { api, lines } from './api.ts'
import { percent } from './model.ts'
import { ask, bytes, rate, run, ui, toast } from './store.ts'
import { usePoll } from './poll.ts'
import { useSubpage } from './navigation.ts'
const p = defineProps<{ hash: string }>()
const peers = shallowRef(new Map<string, Record<string, any>>())
const adding = ref(false),
  input = ref(''),
  query = ref(''),
  order = ref('up_speed'),
  limit = ref(80)
let rid = 0
useSubpage(
  () => (adding.value ? '添加用户' : ''),
  () => {
    adding.value = false
  },
  0,
)
const { pending, error, reload } = usePoll(async () => {
  const s = await api.get('sync/torrentPeers', { hash: p.hash, rid })
  if (s.full_update) peers.value.clear()
  rid = s.rid || 0
  for (const k of s.peers_removed || []) peers.value.delete(k)
  for (const k of Object.keys(s.peers || {})) peers.value.set(k, { ...peers.value.get(k), ...s.peers[k] })
  triggerRef(peers)
}, 4000)
const list = computed(() =>
  [...peers.value]
    .filter(([id, r]) =>
      [id, r.client, r.country, r.host_name].join(' ').toLowerCase().includes(query.value.trim().toLowerCase()),
    )
    .sort(([, a], [, b]) => b[order.value] - a[order.value]),
)
async function add() {
  if (
    await run(
      async () => {
        const result = await api.post('torrents/addPeers', {
          hashes: p.hash,
          peers: lines(input.value).join('|'),
        })
        toast(
          result?.[p.hash] ? `已添加 ${result[p.hash].added}，失败 ${result[p.hash].failed}` : '已提交用户地址',
        )
      },
      '',
      false,
      false,
    )
  ) {
    adding.value = false
    input.value = ''
    await reload()
  }
}
async function ban(id: string) {
  if (!(await ask(`将 ${id} 加入 qB 全局封禁列表？所有任务都会受影响。`, true))) return
  if (await run(() => api.post('transfer/banPeers', { peers: id }), '已提交封禁请求', false, false))
    await reload()
}
</script>
<template>
  <div class="detail-list stack">
    <form v-if="adding" class="stack" @submit.prevent="add">
      <label class="form-field"
        >用户地址<textarea class="control" v-model="input" placeholder="IP:端口，每行一个" required />
      </label>
      <div class="pair">
        <button class="outline" type="button" @click="adding = false">取消</button
        ><button :disabled="ui.saving" class="primary">添加</button>
      </div>
    </form>
    <template v-else>
      <div class="flex">
        <span class="sub grow">{{ peers.size }} 个连接</span>
        <button class="text-link" @click="adding = true"><Plus :size="16" />添加用户</button>
      </div>
      <div class="flex">
        <input class="control grow" type="search" v-model="query" placeholder="查找用户" />
        <Choice
          v-model="order"
          aria-label="用户排序"
          style="width: 112px"
          :items="[
            ['up_speed', '上传速度'],
            ['dl_speed', '下载速度'],
            ['progress', '进度'],
            ['uploaded', '已上传'],
            ['downloaded', '已下载'],
          ]"
        />
      </div>
      <p v-if="error" class="alert">{{ error }}</p>
      <p class="note" v-if="!list.length">{{ pending ? '正在读取…' : '暂无用户' }}</p>
      <div>
        <details v-for="[id, r] in list.slice(0, limit)" :key="id" class="peer">
          <summary>
            <span class="wrap">{{ id }}</span>
            <small class="explain"
              >{{ r.country }} {{ r.client }} · {{ percent(r.progress) }} · ↓ {{ rate(r.dl_speed) }} · ↑
              {{ rate(r.up_speed) }}</small
            >
          </summary>
          <div class="explain copy wrap">
            <p>{{ r.host_name }} {{ r.connection }} {{ r.flags }} {{ r.flags_desc }}</p>
            <p>
              已下载 {{ bytes(r.downloaded) }} · 已上传 {{ bytes(r.uploaded) }} · 相关性
              {{ percent(r.relevance) }}
            </p>
            <p>{{ Array.isArray(r.files) ? r.files.join(' · ') : r.files }}</p>
          </div>
          <button class="text-link danger" @click="ban(id)"><Ban :size="15" />全局封禁</button>
        </details>
        <button v-if="list.length > limit" class="text-link full" @click="limit += 80">显示更多</button>
      </div>
    </template>
  </div>
</template>
<style>
.peer {
  border-bottom: 1px solid var(--line);
}
.peer summary {
  line-height: 1.5;
  padding-block: 10px;
  font-size: 13px;
}
.peer small {
  display: block;
}
</style>
