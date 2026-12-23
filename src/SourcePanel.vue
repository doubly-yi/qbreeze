<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { Pencil, Trash2, Plus, RefreshCw, Eye, EyeOff } from '@lucide/vue'
import { api, lines } from './api.ts'
import { hostOf, duration } from './model.ts'
import { ask, run, site, ui } from './store.ts'
import { usePoll } from './poll.ts'
import { useSubpage } from './navigation.ts'
const p = defineProps<{ hash: string; web: boolean }>()
interface Endpoint {
  name: string
  msg: string
  updating: boolean
  status: number
  bt_version: number
  next_announce: number
}
interface Tracker extends Endpoint {
  url: string
  tier: number
  num_peers: number
  num_seeds: number
  num_leeches: number
  num_downloaded: number
  endpoints?: Endpoint[]
}
const rows = shallowRef<Tracker[]>([])
const { pending, error, reload } = usePoll(async () => {
  rows.value = await api.get(p.web ? 'torrents/webseeds' : 'torrents/trackers', { hash: p.hash })
}, 10000)
const adding = ref(false),
  editing = ref(''),
  input = ref(''),
  tier = ref(0),
  reveal = ref('')
const title = computed(() => (p.web ? 'Web 种子' : 'Tracker'))
useSubpage(() => (editing.value ? '编辑 ' + title.value : adding.value ? '添加 ' + title.value : ''), cancel, 0)
const status = (r: Endpoint) =>
  r.updating
    ? '正在汇报'
    : ['已禁用', '未联系', '正常', '正在汇报', '不可用', '站点错误', '无法连接'][r.status] || '未知'
const n = (val: number) => (val >= 0 ? val : '—')
const mask = (msg: string) =>
  msg?.replace(/\b(?:https?|udp):\/\/\S+/gi, (u) => hostOf(u) || '…').replace(/[a-z\d_-]{24,}/gi, '…')
function edit(row?: Tracker) {
  adding.value = !row
  editing.value = row?.url || ''
  input.value = editing.value
  tier.value = Math.max(0, row?.tier || 0)
}
function cancel() {
  editing.value = ''
  adding.value = false
  input.value = ''
}
async function save() {
  if (!input.value.trim()) return
  const hash = p.hash,
    urls = lines(input.value)
  if (!urls.every((v) => !!hostOf(v)) || (editing.value && urls.length !== 1)) {
    ui.error = '请输入有效地址'
    return
  }
  const ok = await run(
    () => {
      if (editing.value) {
        if (p.web) return api.post('torrents/editWebSeed', { hash, origUrl: editing.value, newUrl: urls[0] })
        return api.post('torrents/editTracker', { hash, url: editing.value, newUrl: urls[0], tier: tier.value })
      }
      if (p.web) return api.post('torrents/addWebSeeds', { hash, urls: urls.join('|') })
      return api.post('torrents/addTrackers', { hash, urls: input.value.trim() })
    },
    '已提交更新',
    false,
    false,
  )
  if (ok) {
    cancel()
    await reload()
  }
}
async function remove(url: string) {
  if (!(await ask(`移除 ${hostOf(url)} 的 ${title.value} 地址？`, true))) return
  if (
    await run(
      () =>
        api.post(p.web ? 'torrents/removeWebSeeds' : 'torrents/removeTrackers', { hash: p.hash, urls: url }),
      '已移除地址',
      false,
      false,
    )
  )
    await reload()
}
async function announce() {
  if (await run(() => api.post('torrents/reannounce', { hashes: p.hash }), '已请求重新汇报', false, false))
    await reload()
}
</script>
<template>
  <div class="detail-list">
    <form v-if="adding || editing" @submit.prevent="save" class="stack">
      <label class="form-field"
        >{{ editing ? '编辑' : '添加' }} {{ title }}
        <textarea
          class="control"
          spellcheck="false"
          autocapitalize="off"
          required
          rows="4"
          :placeholder="editing ? '地址' : '每行一个地址'"
          v-model="input"
        />
      </label>
      <label v-if="!web && editing" class="form-field"
        >层级
        <input type="number" class="control" min="0" max="255" v-model.number="tier" required />
      </label>
      <p class="explain">地址可能包含私人密钥，请勿对外分享。</p>
      <div class="pair">
        <button type="button" class="outline" @click="cancel">取消</button
        ><button class="primary" :disabled="ui.saving">保存</button>
      </div>
    </form>
    <template v-else>
      <div class="flex">
        <button class="text-link" @click="edit()"><Plus :size="16" />添加 {{ title }}</button
        ><span class="grow" />
        <button v-if="!web" class="text-link" @click="announce"><RefreshCw :size="15" />重新汇报</button>
      </div>
      <p class="alert" v-if="error">{{ error }}</p>
      <p class="note" v-if="!rows.length">{{ pending ? '正在读取…' : '暂无地址' }}</p>
      <div v-for="r in rows" :key="r.url" class="source-row">
        <div class="flex">
          <strong class="wrap grow">{{
            hostOf(r.url) ? site(hostOf(r.url)) : r.url.replace(/[*[\]]/g, '').trim()
          }}</strong>
          <span v-if="!web" :class="r.status >= 4 ? 'danger' : r.status === 2 ? 'accent' : 'sub'">{{
            status(r)
          }}</span>
        </div>
        <div v-if="!web" class="explain">
          用户 {{ n(r.num_peers) }} · 做种 {{ n(r.num_seeds) }} · 下载 {{ n(r.num_leeches) }} · 完成
          {{ n(r.num_downloaded) }}
          <p v-if="r.msg" class="wrap">{{ mask(r.msg) }}</p>
        </div>
        <div v-if="hostOf(r.url)" class="flex">
          <span class="grow explain">{{ !web ? '层级 ' + r.tier : '' }}</span>
          <button class="mini" aria-label="查看地址" @click="reveal = reveal === r.url ? '' : r.url">
            <component :is="reveal === r.url ? EyeOff : Eye" :size="16" />
          </button>
          <button class="mini" aria-label="编辑地址" @click="edit(r)"><Pencil :size="15" /></button>
          <button class="mini danger" aria-label="移除地址" @click="remove(r.url)">
            <Trash2 :size="15" />
          </button>
        </div>
        <div class="note wrap copy" v-if="reveal === r.url">
          {{ r.url }}
          <p v-for="e in r.endpoints" :key="e.name + e.bt_version">
            {{ e.name }} · v{{ e.bt_version }} · {{ status(e) }} · 下次汇报 {{ duration(e.next_announce) }}
            {{ mask(e.msg) }}
          </p>
        </div>
      </div>
    </template>
  </div>
</template>
<style>
.source-row {
  font-size: 13px;
  border-bottom: 1px solid var(--line);
  padding: 12px 0;
  line-height: 1.7;
}
.source-row .explain {
  margin-top: 4px;
}
.source-row .mini {
  min-height: 36px;
}
</style>
