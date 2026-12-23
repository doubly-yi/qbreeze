<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ArrowDown, ArrowUp, RefreshCw, HardDrive } from '@lucide/vue'
import { db, all, rows, bytes, rate, ui, number, run, refresh } from './store.ts'
import { api, ApiError, errorText } from './api.ts'
import { fraction, date, duration } from './model.ts'
const s = computed(() => db.value.server)
const connection: Record<string, string> = {
  connected: '已连接',
  firewalled: '防火墙限制',
  disconnected: '未连接',
}
const stats = computed(() => [
  ['任务数', number(all.value.length)],
  ['当前筛选', number(rows.value.length)],
  ['筛选内容大小', bytes(rows.value.reduce((n, t) => n + t.size, 0))],
  ['会话下载', bytes(s.value.dl_info_data)],
  ['会话上传', bytes(s.value.up_info_data)],
  ['会话浪费', bytes(s.value.total_wasted_session)],
  ['总下载量', bytes(s.value.alltime_dl)],
  ['总上传量', bytes(s.value.alltime_ul)],
  ['总分享率', fraction(Number(s.value.global_ratio))],
  ['DHT 节点', s.value.dht_nodes],
  ['用户连接数', s.value.total_peer_connections],
  ['队列管理', s.value.queueing ? '开启' : '关闭'],
])
// Unlike torrent progress, qB reports cache statistics as percentages, e.g. "82.60".
const cacheStat = (n: unknown) => (Number(n) >= 0 ? Number(n) + '%' : '—')
const networkOpen = ref(false),
  statsLoading = ref(false),
  snapshotError = ref('')
const snapshot = ref<{ started: number; count: number; v4?: string; v6?: string } | null>(null)
async function readStatus() {
  if (!networkOpen.value || statsLoading.value) return
  statsLoading.value = true
  snapshotError.value = ''
  try {
    const [proc, count, transfer] = await Promise.all([
      api.get<{ launch_time: number }>('app/processInfo'),
      api.get<string>('torrents/count'),
      api.get('transfer/info'),
    ])
    if (!Number.isFinite(proc?.launch_time) || !/^\d+$/.test(count)) throw new Error('无法确认服务状态')
    snapshot.value = {
      started: proc.launch_time,
      count: Number(count),
      v4: transfer.last_external_address_v4,
      v6: transfer.last_external_address_v6,
    }
  } catch (e) {
    snapshot.value = null
    snapshotError.value = errorText(e)
  } finally {
    statsLoading.value = false
  }
}
function expand(e: Event) {
  networkOpen.value = (e.currentTarget as HTMLDetailsElement).open
  if (networkOpen.value) void readStatus()
}
function refreshDetails() {
  void refresh(true)
  void readStatus()
}
const extra = computed(() => [
  ...(snapshot.value
    ? [
        ['启动时间', date(snapshot.value.started)],
        ['运行时长', duration(Math.max(0, Math.floor(Date.now() / 1000) - snapshot.value.started))],
        ['服务端任务数', number(snapshot.value.count)],
      ]
    : []),
  ['IPv4', snapshot.value?.v4 ?? s.value.last_external_address_v4],
  ['IPv6', snapshot.value?.v6 ?? s.value.last_external_address_v6],
  ['排队写入', bytes(s.value.total_queued_size)],
  ['缓冲区大小', bytes(s.value.total_buffers_size)],
  ['排队 I/O', s.value.queued_io_jobs],
  ['平均排队时间', s.value.average_time_queue + ' ms'],
  ['读取命中率', cacheStat(s.value.read_cache_hits)],
  ['读取过载', cacheStat(s.value.read_cache_overload)],
  ['写入过载', cacheStat(s.value.write_cache_overload)],
  ['刷新间隔', s.value.refresh_interval + ' ms'],
])
const lim = (x: number) => Math.max(0, x || 0) / 1024
const limits = reactive({ dl: lim(s.value.dl_rate_limit), up: lim(s.value.up_rate_limit) })
const initial = ref({ ...limits })
const mode = ref(!!s.value.use_alt_speed_limits)
const dirty = computed(() => limits.dl !== initial.value.dl || limits.up !== initial.value.up)
watch(s, (state) => {
  if (dirty.value || ui.saving) return
  mode.value = !!state.use_alt_speed_limits
  limits.dl = lim(state.dl_rate_limit)
  limits.up = lim(state.up_rate_limit)
  initial.value = { ...limits }
})
async function apply() {
  if (mode.value !== !!s.value.use_alt_speed_limits) {
    ui.error = '限速模式已变化，请重新打开概览'
    return
  }
  const ok = await run(
    async () => {
      for (const k of ['dl', 'up'] as const) {
        if (limits[k] === initial.value[k]) continue
        const limit = Math.round(limits[k] * 1024)
        await api.post(k === 'dl' ? 'transfer/setDownloadLimit' : 'transfer/setUploadLimit', { limit })
        const actual = Number(await api.get(k === 'dl' ? 'transfer/downloadLimit' : 'transfer/uploadLimit'))
        if (Math.max(actual, 0) !== limit) throw new Error('全局限速未生效，请重新查看当前模式和服务器限制')
      }
    },
    '已提交全局限速',
    false,
    false,
  )
  if (ok) initial.value = { ...limits }
}
async function toggle() {
  const desired = mode.value ? '0' : '1'
  if (
    await run(
      async () => {
        try {
          await api.post('transfer/setSpeedLimitsMode', { mode: desired })
        } catch (e) {
          // Older versions expose only the toggle. A timeout may have already applied the change.
          if (!(e instanceof ApiError) || ![404, 405].includes(e.status)) throw e
          const before = await api.get<string>('transfer/speedLimitsMode')
          if (before !== '0' && before !== '1') throw new Error('不能确认当前限速模式')
          if (before !== desired) await api.post('transfer/toggleSpeedLimitsMode')
        }
        if ((await api.get('transfer/speedLimitsMode')) !== desired)
          throw new Error('限速模式尚未切换，请核对计划设置')
      },
      '已切换限速模式',
      false,
      false,
    )
  ) {
    mode.value = !!s.value.use_alt_speed_limits
    limits.dl = lim(s.value.dl_rate_limit)
    limits.up = lim(s.value.up_rate_limit)
    initial.value = { ...limits }
  }
}
</script>
<template>
  <div class="panel-main">
    <div class="speed-grid">
      <div>
        <span class="flex"><ArrowDown class="accent" :size="16" />下载速度</span
        ><b>{{ rate(s.dl_info_speed) }}</b>
      </div>
      <div>
        <span class="flex"><ArrowUp :size="16" />上传速度</span><b>{{ rate(s.up_info_speed) }}</b>
      </div>
    </div>
    <div class="kv">
      <span class="flex"><HardDrive :size="16" />剩余空间</span
      ><strong>{{ bytes(s.free_space_on_disk) }}</strong>
    </div>
    <div class="kv">
      <span>连接状态</span><strong>{{ connection[s.connection_status] || '未知' }}</strong>
    </div>
    <label class="switch-row"
      >备用限速<input
        type="checkbox"
        class="switch"
        :disabled="ui.saving || dirty"
        :checked="s.use_alt_speed_limits"
        @click.prevent="toggle"
    /></label>
    <form class="stack limit-form" @submit.prevent="apply">
      <div class="pair">
        <label class="form-field"
          >下载限速 KiB/s<input
            type="number"
            aria-label="全局下载限速"
            :disabled="ui.saving"
            class="control"
            min="0"
            step="any"
            required
            v-model.number="limits.dl"
        /></label>
        <label class="form-field"
          >上传限速 KiB/s<input
            type="number"
            aria-label="全局上传限速"
            :disabled="ui.saving"
            class="control"
            min="0"
            step="any"
            required
            v-model.number="limits.up"
        /></label>
      </div>
      <div class="flex">
        <span class="explain grow">0 表示不限，作用于当前模式</span
        ><button class="soft" :disabled="ui.saving || !dirty">应用限速</button>
      </div>
    </form>
    <div class="section-label">
      传输与连接<span class="grow" /><button class="mini" aria-label="刷新" @click="refreshDetails">
        <RefreshCw :size="15" />
      </button>
    </div>
    <div v-for="[k, v] in stats" :key="k" class="kv">
      <span>{{ k }}</span><strong>{{ v ?? '—' }}</strong>
    </div>
    <details @toggle="expand">
      <summary>网络与缓存</summary>
      <p class="explain" v-if="statsLoading">正在读取服务状态…</p>
      <p class="explain" v-else-if="snapshotError">{{ snapshotError }}</p>
      <div v-for="[k, v] in extra" :key="k" class="kv">
        <span>{{ k }}</span><strong>{{ v === '' ? '—' : (v ?? '—') }}</strong>
      </div>
    </details>
  </div>
</template>
<style>
.limit-form {
  padding-top: 12px;
  gap: 8px;
}
.limit-form .soft {
  min-height: 36px;
}
</style>
