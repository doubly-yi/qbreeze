<script setup lang="ts">
import { computed } from 'vue'
import { bucket, duration, eta, fraction, percent, type Torrent } from './model.ts'
import { bytes, number, rate } from './store.ts'
import { speedsPaused } from './speeds.ts'
import MetricValue from './MetricValue.vue'
import SpeedChart from './SpeedChart.vue'

const p = defineProps<{ t: Torrent }>()
const state = computed(() => bucket(p.t.state))
const seed = computed(() => state.value === 'seed')
const downloading = computed(() => state.value === 'down')
const progress = computed(() =>
  p.t.has_metadata === false || !Number.isFinite(p.t.progress) ? '—' : percent(p.t.progress),
)
const currentRate = (n: number) => (!speedsPaused.value && Number.isFinite(n) ? rate(n) : '—')
const peers = (n: number) => (!speedsPaused.value && Number.isFinite(n) && n >= 0 ? number(n) : '—')
const size = (n: number) => (p.t.has_metadata !== false && Number.isFinite(n) ? bytes(n) : '—')
const remaining = computed(() => {
  const { t } = p
  if (speedsPaused.value || t.has_metadata === false || !Number.isFinite(t.eta) || t.eta < 0) return '—'
  return eta(t.eta)
})
</script>
<template>
  <div class="task-trend">
    <template v-if="seed">
      <div class="trend-label">{{ t.upspeed > 0 && !speedsPaused ? '实时上传' : '上传速度' }}</div>
      <MetricValue class="upload-now" :value="currentRate(t.upspeed)" />
      <SpeedChart :hash="t.hash" direction="up" />
    </template>
    <template v-else>
      <div class="progress-line" :class="state">
        <b>{{ progress }}</b>
        <span v-if="t.has_metadata !== false">已完成 {{ size(t.completed) }} / {{ size(t.size) }}</span>
        <span v-else>尚无元数据</span>
      </div>
      <div v-if="progress !== '—'" class="progress-track" :class="state">
        <i :style="{ width: progress }" />
      </div>
    </template>
    <div v-if="downloading" class="trend-pair">
      <div>
        <div class="trend-label">下载速度</div>
        <MetricValue :value="currentRate(t.dlspeed)" />
      </div>
      <div>
        <div class="trend-label">预计剩余</div>
        <b class="remaining">{{ remaining }}</b>
      </div>
    </div>
    <div v-else class="trend-pair">
      <div>
        <div class="trend-label">累计上传</div>
        <MetricValue :value="Number.isFinite(t.uploaded) ? bytes(t.uploaded) : '—'" />
      </div>
      <div>
        <div class="trend-label">分享率</div>
        <MetricValue :value="Number.isFinite(t.ratio) ? fraction(t.ratio) : '—'" />
      </div>
    </div>
    <SpeedChart v-if="downloading" :hash="t.hash" direction="down" />
    <div class="trend-details">
      <template v-if="seed">
        <div class="kv">
          <span>做种时长</span
          ><strong>{{ Number.isFinite(t.seeding_time) ? duration(t.seeding_time) : '—' }}</strong>
        </div>
        <div class="kv">
          <span>已连接用户</span><strong>{{ peers(t.num_leechs) }}</strong>
        </div>
      </template>
      <div class="kv" v-if="!downloading">
        <span>下载速度</span><strong>{{ currentRate(t.dlspeed) }}</strong>
      </div>
      <div class="kv" v-if="!seed">
        <span>上传速度</span><strong>{{ currentRate(t.upspeed) }}</strong>
      </div>
      <div class="kv" v-if="downloading">
        <span>做种者 / 用户</span><strong>{{ peers(t.num_seeds) }} / {{ peers(t.num_leechs) }}</strong>
      </div>
      <div class="kv" v-if="seed">
        <span>已完成 {{ progress }}</span
        ><strong>{{ size(t.completed) }} / {{ size(t.size) }}</strong>
      </div>
      <div class="kv" v-else>
        <span>剩余大小</span><strong>{{ size(t.amount_left) }}</strong>
      </div>
    </div>
  </div>
</template>
<style scoped>
.task-trend {
  --value-size: 22px;
}
.trend-label,
.progress-line span {
  font-size: 12.5px;
  color: var(--sub);
}
.trend-label {
  margin-bottom: 3px;
}
.progress-line {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  color: var(--sub);
}
.progress-line.down {
  color: var(--accent);
}
.progress-line.error {
  color: var(--danger);
}
.progress-line b,
.upload-now {
  font-size: 30px;
  letter-spacing: -0.035em;
  line-height: 1.25;
}
.upload-now {
  --unit-size: 14px;
  color: var(--up);
}
.progress-line span {
  text-align: right;
}
.progress-track {
  height: 5px;
  margin-top: 9px;
  border-radius: 5px;
  background: var(--track);
}
.progress-track i {
  display: block;
  height: 100%;
  background: var(--fade);
  border-radius: inherit;
}
.progress-track.down i {
  background: var(--accent);
}
.progress-track.error i {
  background: var(--danger);
}
.trend-pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin-block: 18px;
}
.trend-pair > div + div {
  padding-left: 18px;
  border-left: 1px solid var(--line);
}
.trend-pair > div:first-child {
  padding-right: 8px;
}
.remaining {
  font-size: var(--value-size);
  line-height: 1.3;
  overflow-wrap: anywhere;
}
.trend-details {
  margin-top: 12px;
  border-top: 1px solid var(--line);
}
.speed-chart + .trend-pair {
  border-top: 1px solid var(--line);
  padding-top: 14px;
}
@media (max-width: 359px) {
  .task-trend {
    --value-size: 19px;
  }
  .trend-pair > div + div {
    padding-left: 12px;
  }
}
</style>
