<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ArrowDown, ArrowUp, ChevronRight, RefreshCw } from '@lucide/vue'
import {
  db,
  all,
  counts,
  rows,
  bytes,
  rate,
  currentRate,
  ui,
  number,
  open,
  run,
  refresh,
  protectChanges,
} from './store.ts'
import { api, ApiError, errorText } from './api.ts'
import { fraction, date, duration, type Torrent } from './model.ts'
import { speedsPaused, uploadActivity } from './speeds.ts'
import { limitInput, limitEdits, saveGlobalLimits, speedMode } from './globalLimits.ts'
import SpeedSummary from './SpeedSummary.vue'
import SpeedChart from './SpeedChart.vue'
import MetricValue from './MetricValue.vue'

const p = defineProps<{ compact?: boolean; onInspect?: (t: Torrent) => void }>()
const s = computed(() => db.value.server)
const connection: Record<string, string> = {
  connected: '已连接',
  firewalled: '防火墙限制',
  disconnected: '未连接',
}
const status = computed(() =>
  speedsPaused.value ? '同步中断' : connection[s.value.connection_status] || '未知',
)
const disk = (n: number) => (Number.isFinite(n) ? bytes(n) : '—')
const ratio = computed(() => {
  const x = s.value.global_ratio
  return x == null || x === '' ? '—' : x === '∞' ? x : fraction(Number(x))
})
const groups = computed(() =>
  [
    { key: 'down', label: '下载', color: 'var(--accent)' },
    { key: 'seed', label: '做种', color: 'var(--seed-dot)' },
    { key: 'stopped', label: '停止', color: 'var(--fade)' },
    { key: 'busy', label: '处理中', color: 'var(--busy-dot)' },
    { key: 'error', label: '异常', color: 'var(--danger)' },
  ].filter((g) => g.key !== 'busy' || counts.value.busy),
)
const activity = computed(() => uploadActivity(all.value))
const knownSeeds = computed(() => !speedsPaused.value && activity.value.unknownSeeds === 0)
const activeShare = computed(() =>
  knownSeeds.value && counts.value.seed ? (activity.value.activeSeeds / counts.value.seed) * 100 : null,
)
const reportedMode = computed(() => speedMode(s.value.use_alt_speed_limits))
const fallbackMode = ref<ReturnType<typeof speedMode>>(null)
const currentMode = computed(() => reportedMode.value ?? fallbackMode.value)
const limitText = computed(() => {
  const { dl_rate_limit: dl, up_rate_limit: up } = s.value
  if (currentMode.value == null || limitInput(dl) === '' || limitInput(up) === '') return '—'
  const text =
    dl <= 0 && up <= 0
      ? '不限速'
      : [dl > 0 ? '↓ ' + rate(dl) : '', up > 0 ? '↑ ' + rate(up) : ''].filter(Boolean).join('  ')
  return currentMode.value === '1' ? '备用 · ' + text : text
})
const stats = computed(() => [
  ['连接状态', status.value],
  ['当前筛选', number(rows.value.length)],
  ['筛选内容大小', disk(rows.value.reduce((n, t) => n + t.size, 0))],
  ['会话浪费', disk(s.value.total_wasted_session)],
  ['DHT 节点', s.value.dht_nodes],
  ['用户连接数', s.value.total_peer_connections],
  ['队列管理', s.value.queueing == null ? '—' : s.value.queueing ? '开启' : '关闭'],
])
// Unlike torrent progress, qB reports cache statistics as percentages, e.g. "82.60".
const cacheStat = (n: unknown) => (n != null && n !== '' && Number(n) >= 0 ? Number(n) + '%' : '—')
const milliseconds = (n: number) => (Number.isFinite(n) && n >= 0 ? n + ' ms' : '—')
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
async function refreshDetails() {
  void readStatus()
  await refresh(true)
  if (!speedsPaused.value) void readMissingMode()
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
  ['排队写入', disk(s.value.total_queued_size)],
  ['缓冲区大小', disk(s.value.total_buffers_size)],
  ['排队 I/O', s.value.queued_io_jobs],
  ['平均排队时间', milliseconds(s.value.average_time_queue)],
  ['读取命中率', cacheStat(s.value.read_cache_hits)],
  ['读取过载', cacheStat(s.value.read_cache_overload)],
  ['写入过载', cacheStat(s.value.write_cache_overload)],
  ['刷新间隔', milliseconds(s.value.refresh_interval)],
])
const inputs = () => ({ dl: limitInput(s.value.dl_rate_limit), up: limitInput(s.value.up_rate_limit) })
const limits = reactive(inputs())
const initial = ref({ ...limits })
const mode = ref(currentMode.value)
const edits = computed(() => limitEdits(initial.value, limits))
const dirty = computed(() => !edits.value || edits.value.length > 0)
let readingMode = false
async function readMissingMode() {
  if (p.compact || readingMode || reportedMode.value !== null) return
  readingMode = true
  try {
    const result = await api.get('transfer/speedLimitsMode')
    if (reportedMode.value === null) fallbackMode.value = speedMode(result)
  } catch {
    // Leave the editor unavailable until a refresh can confirm the mode.
    fallbackMode.value = null
  } finally {
    readingMode = false
  }
}
function syncInputs() {
  mode.value = currentMode.value
  Object.assign(limits, inputs())
  initial.value = { ...limits }
}
if (!p.compact) {
  protectChanges(() => dirty.value)
  watch(
    reportedMode,
    () => {
      fallbackMode.value = null
      void readMissingMode()
    },
    { immediate: true },
  )
  watch([s, currentMode], () => {
    if (!dirty.value && !ui.saving) syncInputs()
  })
}
async function apply() {
  if (speedsPaused.value || !edits.value?.length || currentMode.value === null) return
  if (mode.value !== currentMode.value) {
    ui.error = '限速模式已变化，请重新打开概览'
    return
  }
  await run(
    () => saveGlobalLimits(api, mode.value, initial.value, { ...limits }),
    '已提交全局限速',
    false,
    false,
  )
}
async function toggle() {
  if (speedsPaused.value || dirty.value || currentMode.value === null) return
  const desired = currentMode.value === '1' ? '0' : '1'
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
    if (reportedMode.value === null) fallbackMode.value = desired
    syncInputs()
  }
}
</script>
<template>
  <div class="overview" :class="{ compact, 'panel-main': !compact }">
    <template v-if="compact">
      <div class="heading">
        <h2>全局概览</h2>
        <span class="rail-status"
          ><i :class="{ connected: !speedsPaused && s.connection_status === 'connected' }" />{{ status }}</span
        >
      </div>
      <div class="chart-key">
        <span class="download"
          ><i />下载 <b>{{ currentRate(s.dl_info_speed) }}</b></span
        >
        <span class="upload"
          ><i />上传 <b>{{ currentRate(s.up_info_speed) }}</b></span
        >
      </div>
      <SpeedChart rail />
    </template>
    <SpeedSummary v-else />
    <div class="block pair totals">
      <div>
        <div>全局分享率</div>
        <MetricValue :value="ratio" />
      </div>
      <div>
        <div>剩余空间</div>
        <MetricValue :value="disk(s.free_space_on_disk)" />
      </div>
    </div>
    <div class="block">
      <div class="heading">
        <h3>任务状态</h3>
        <span>共 {{ number(counts.all) }} 个</span>
      </div>
      <div class="distribution" aria-hidden="true">
        <template v-for="group in groups" :key="group.key">
          <i v-if="counts[group.key]" :style="{ flex: counts[group.key], background: group.color }" />
        </template>
      </div>
      <div class="legend">
        <span v-for="group in groups" :key="group.key">
          <i :style="{ background: group.color }" />{{ group.label }} <b>{{ number(counts[group.key]) }}</b>
        </span>
      </div>
    </div>
    <div v-if="compact" class="block">
      <div class="heading">
        <h3>活跃做种</h3>
        <span
          ><b class="upload">{{ knownSeeds ? number(activity.activeSeeds) : '—' }}</b> /
          {{ number(counts.seed) }}</span
        >
      </div>
      <div v-if="activeShare !== null" class="bar" aria-hidden="true">
        <i :style="{ width: activeShare + '%' }" />
      </div>
      <div class="heading">
        <span v-if="!speedsPaused && activity.unknownSeeds"
          >{{ number(activity.unknownSeeds) }} 个做种任务未报告上传速度</span
        >
        <span v-else>正在上传的做种任务</span>
        <span>{{ activeShare !== null ? Number(activeShare.toFixed(1)) + '%' : '—' }}</span>
      </div>
    </div>
    <div v-else class="block">
      <div class="heading">
        <h3>正在上传</h3>
        <span>按当前速度</span>
      </div>
      <p class="explain" v-if="speedsPaused">同步中断，暂时无法查看排行</p>
      <template v-else>
        <p class="explain" v-if="activity.unknownUploads">
          {{ number(activity.unknownUploads) }} 个任务未报告上传速度
        </p>
        <p class="explain" v-else-if="!activity.leaders.length">暂无上传任务</p>
        <component
          v-for="task in activity.leaders"
          :is="onInspect ? 'button' : 'div'"
          :key="task.hash"
          class="rank"
          :title="task.name"
          :disabled="ui.saving"
          @click="onInspect?.(task)"
        >
          <span class="rank-line">
            <span class="ellipsis">{{ task.name }}</span>
            <b class="upload">{{ rate(task.upspeed) }}</b>
          </span>
          <span class="bar" aria-hidden="true"
            ><i :style="{ width: (task.upspeed / activity.leaders[0].upspeed) * 100 + '%' }"
          /></span>
        </component>
      </template>
    </div>
    <table class="block digest">
      <thead>
        <tr>
          <th>传输量</th>
          <th>本次会话</th>
          <th>全部累计</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row" class="download"><ArrowDown :size="13" /> 下载</th>
          <td>{{ disk(s.dl_info_data) }}</td>
          <td>{{ disk(s.alltime_dl) }}</td>
        </tr>
        <tr>
          <th scope="row" class="upload"><ArrowUp :size="13" /> 上传</th>
          <td>{{ disk(s.up_info_data) }}</td>
          <td>{{ disk(s.alltime_ul) }}</td>
        </tr>
      </tbody>
    </table>
    <button v-if="compact" class="limits-link block" @click="open('global')">
      速度限制<span>{{ limitText }}</span
      ><ChevronRight :size="15" />
    </button>
    <template v-else>
      <div class="heading block">
        <h3>速度限制</h3>
        <span>{{ limitText }}</span>
      </div>
      <label class="switch-row"
        ><span>备用限速<small v-if="currentMode === null">当前模式未知，请刷新</small></span
        ><input
          type="checkbox"
          class="switch"
          aria-label="备用限速"
          :disabled="ui.saving || dirty || speedsPaused || currentMode === null"
          :indeterminate="currentMode === null"
          :checked="currentMode === '1'"
          @click.prevent="toggle"
      /></label>
      <form class="stack limit-form" @submit.prevent="apply">
        <div class="pair">
          <label class="form-field"
            >下载限速 KiB/s<input
              type="number"
              aria-label="全局下载限速"
              :disabled="ui.saving || currentMode === null || initial.dl === ''"
              :placeholder="initial.dl === '' ? '未知' : ''"
              class="control"
              min="0"
              step="any"
              required
              :value="limits.dl"
              @input="limits.dl = ($event.target as HTMLInputElement).value"
          /></label>
          <label class="form-field"
            >上传限速 KiB/s<input
              type="number"
              aria-label="全局上传限速"
              :disabled="ui.saving || currentMode === null || initial.up === ''"
              :placeholder="initial.up === '' ? '未知' : ''"
              class="control"
              min="0"
              step="any"
              required
              :value="limits.up"
              @input="limits.up = ($event.target as HTMLInputElement).value"
          /></label>
        </div>
        <div class="flex">
          <span class="explain grow" :class="{ danger: edits === null }">{{
            edits === null ? '请输入 0 或有效的正数，最小限速为 1 B/s' : '0 表示不限，作用于当前模式'
          }}</span><button
            class="soft"
            :disabled="ui.saving || !edits?.length || speedsPaused || currentMode === null"
          >
            应用限速
          </button>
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
    </template>
  </div>
</template>
<style scoped>
.overview {
  --seed-dot: color-mix(in srgb, var(--up) 68%, var(--paper));
  --busy-dot: color-mix(in srgb, var(--accent) 45%, var(--fade));
  min-width: 0;
}
.overview.compact {
  --value-size: 21px;
  --unit-size: 11px;
  padding: 14px 17px;
  overflow: auto;
  overscroll-behavior: contain;
  min-height: 0;
  flex: auto;
  scrollbar-width: thin;
}
.block {
  border-top: 1px solid var(--line);
  margin-top: 17px;
  padding-top: 15px;
}
.compact .block {
  margin-top: 13px;
  padding-top: 12px;
}
.heading,
.legend,
.rank-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.heading,
.legend,
.totals > div > div {
  color: var(--sub);
  font-size: 12.5px;
}
.compact .heading,
.compact .legend,
.compact .totals > div > div {
  font-size: 12px;
}
.heading > span:last-child {
  text-align: right;
}
h2,
h3 {
  font-weight: 600;
  color: var(--ink);
  flex: none;
}
h2 {
  font-size: 16px;
}
h3 {
  font-size: 14px;
}
.compact h3 {
  font-size: 13px;
}
.rail-status,
.legend span,
.chart-key,
.chart-key span {
  display: flex;
  align-items: center;
  gap: 5px;
}
.rail-status i,
.legend i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--fade);
}
.rail-status i.connected {
  background: var(--accent);
}
.download {
  color: var(--accent);
}
.upload {
  color: var(--up);
}
.chart-key {
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 4px 8px;
  margin-top: 13px;
  font-size: 12px;
}
.chart-key b {
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.chart-key i {
  height: 2px;
  width: 13px;
  background: currentColor;
}
.totals > div > div {
  margin-bottom: 4px;
}
.distribution {
  display: flex;
  gap: 2px;
  height: 6px;
  overflow: hidden;
  border-radius: 3px;
  margin: 11px 0 12px;
}
.distribution:empty {
  background: var(--muted);
}
.distribution i {
  min-width: 2px;
}
.legend {
  flex-wrap: wrap;
  gap: 6px 10px;
}
.legend b {
  color: var(--ink);
  font-size: 1.08em;
  font-weight: 550;
}
.heading b {
  font-size: 16px;
}
.bar {
  display: block;
  width: 100%;
  height: 5px;
  margin: 8px 0;
  background: var(--muted);
  border-radius: 3px;
}
.bar i {
  display: block;
  background: var(--seed-dot);
  height: 100%;
  border-radius: inherit;
}
.rank {
  display: block;
  width: 100%;
  text-align: left;
  font-size: 13px;
  padding-top: 10px;
  min-height: 44px;
}
.rank-line b {
  white-space: nowrap;
  font-weight: 570;
}
.rank .bar {
  height: 4px;
  margin: 6px 0;
}
button.rank:hover {
  color: var(--accent);
}
.block > .explain {
  margin-top: 10px;
}
.digest {
  width: 100%;
  text-align: right;
  color: var(--body);
  border-spacing: 0;
  font-size: 13px;
}
.compact .digest {
  font-size: 12px;
}
.digest th {
  text-align: left;
  font-weight: 500;
}
.digest thead th {
  color: var(--sub);
  font-size: 12px;
  font-weight: 400;
}
.digest th + th {
  text-align: right;
}
.digest tbody tr > * {
  padding: 6px 0 0;
}
.limits-link {
  width: 100%;
  font-size: 13px;
  min-height: 36px;
}
.limits-link span {
  margin-left: auto;
  color: var(--sub);
  white-space: normal;
  font-size: 12px;
  text-align: right;
}
.limits-link:hover,
.limits-link:hover span {
  color: var(--accent);
}
.limit-form {
  padding-top: 12px;
  gap: 8px;
}
.limit-form .soft {
  min-height: 36px;
}
</style>
