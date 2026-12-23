<script setup lang="ts">
import { computed, useId } from 'vue'
import { speedPlot, speedsPaused, type Trace } from './speeds.ts'
import { rate } from './store.ts'

type Direction = 'down' | 'up'
const props = defineProps<{ hash?: string; direction?: Direction; mini?: boolean; rail?: boolean }>()
const id = useId()
const labels = { down: '下载', up: '上传' }
const data = computed(() => speedPlot(props.hash, props.mini || props.rail ? 5 : 15))
const directions = computed<Direction[]>(() => (props.direction ? [props.direction] : ['down', 'up']))
const elapsed = computed(() => data.value.to - data.value.from)
const peaks = computed(() =>
  directions.value.map((key) => {
    let max: number | null = null
    for (const line of data.value[key]) for (const [, value] of line) max = Math.max(max ?? 0, value)
    return { key, max }
  }),
)
const peak = computed(() => Math.max(...peaks.value.map(({ max }) => max ?? 0)))

// Keep the measured time spacing, even when a manual refresh lands between polls.
function path(trace: Trace) {
  const points = trace.map(([time, value]) => {
    const x = elapsed.value ? 4 + (312 * (time - data.value.from)) / elapsed.value : 316
    const y = 96 - (92 * value) / (peak.value || 1)
    return [x.toFixed(2), y.toFixed(2)]
  })
  const last = points.at(-1)!
  const stroke = 'M' + points.join('L')
  return {
    stroke: points.length > 1 ? stroke : '',
    area: points.length > 1 ? stroke + 'V96H' + points[0][0] + 'Z' : '',
    dot: points.length === 1 || trace.at(-1)![0] === data.value.to ? 'M' + last + 'h0' : '',
  }
}
const lines = computed(() =>
  directions.value.map((key) => ({
    key,
    fill: id + key,
    segments: data.value[key].map(path),
  })),
)
const note = computed(() => {
  if (speedsPaused.value) return '同步中断'
  if (!lines.value.some((line) => line.segments.length)) return '暂无速度数据'
  if (!peak.value && peaks.value.some(({ max }) => max === null)) return '部分速度数据缺失'
  if (!peak.value) return props.direction ? '暂无' + labels[props.direction] : '暂无传输'
  if (!lines.value.some((line) => line.segments.some((p) => p.stroke))) return '等待下一次同步'
  return ''
})
function ago(ms: number) {
  const seconds = Math.round(ms / 1000)
  if (seconds < 1) return '不足 1 秒前'
  return seconds < 60 ? seconds + ' 秒前' : Number((seconds / 60).toFixed(1)) + ' 分钟前'
}
const description = computed(() => {
  const title = directions.value.map((key) => labels[key]).join('与') + '速度趋势'
  const summary = peaks.value.map(
    ({ key, max }) => labels[key] + (max === null ? '速度未知' : '峰值 ' + rate(max)),
  )
  return [title, note.value || ago(elapsed.value) + '至今', ...summary].join('，')
})
</script>

<template>
  <span class="speed-chart" :class="{ tiny: mini, rail, single: hash }">
    <span class="chart-plot">
      <svg viewBox="0 0 320 100" preserveAspectRatio="none" role="img" :aria-label="description">
        <path
          v-if="!mini"
          d="M1 4H319 M1 50H319 M1 96H319"
          stroke="var(--edge)"
          stroke-dasharray="3 4"
          vector-effect="non-scaling-stroke"
        />
        <g
          v-for="line of lines"
          :key="line.key"
          :style="{ color: line.key === 'down' ? 'var(--accent)' : 'var(--up)' }"
        >
          <defs v-if="!mini">
            <linearGradient :id="line.fill" x1="0" y1="0" x2="0" y2="1">
              <stop stop-color="currentColor" stop-opacity=".14" />
              <stop offset="1" stop-color="currentColor" stop-opacity=".012" />
            </linearGradient>
          </defs>
          <g v-for="(segment, index) in line.segments" :key="index">
            <path v-if="!mini && segment.area" :d="segment.area" :fill="'url(#' + line.fill + ')'" />
            <path
              v-if="segment.stroke"
              :d="segment.stroke"
              fill="none"
              stroke="currentColor"
              :stroke-width="mini ? 1.4 : 1.9"
              stroke-linejoin="round"
              stroke-linecap="round"
              vector-effect="non-scaling-stroke"
            />
            <path
              v-if="segment.dot"
              :d="segment.dot"
              stroke="currentColor"
              :stroke-width="mini ? 3 : 6"
              stroke-linecap="round"
              vector-effect="non-scaling-stroke"
            />
          </g>
        </g>
      </svg>
      <span class="chart-note" v-if="!mini && note">{{ note }}</span>
    </span>
    <span v-if="hash && peak > 0" class="chart-scale" aria-hidden="true">
      <span>{{ rate(peak) }}</span><span>{{ rate(peak / 2) }}</span
      ><span>0</span>
    </span>
    <span v-if="!mini" class="chart-times" aria-hidden="true">
      <span>{{ elapsed && !speedsPaused ? ago(elapsed) : '' }}</span>
      <template v-if="!speedsPaused && !rail && !hash && elapsed >= 180000">
        <span>{{ ago((elapsed * 2) / 3) }}</span><span>{{ ago(elapsed / 3) }}</span>
      </template>
      <span>{{ speedsPaused ? '上次同步' : '现在' }}</span>
    </span>
  </span>
</template>

<style scoped>
.speed-chart {
  --plot-height: 128px;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 3px 0;
  min-width: 0;
  margin-top: 12px;
  font-size: 11px;
  color: var(--sub);
}
.single,
.rail {
  --plot-height: 100px;
}
.tiny {
  --plot-height: 23px;
  flex: 1;
  margin: 0 1px 0 3px;
}
.chart-plot,
.chart-scale {
  position: relative;
  height: var(--plot-height);
}
svg {
  width: 100%;
  height: 100%;
  display: block;
  overflow: visible;
}
.chart-note {
  position: absolute;
  inset: 50% auto auto 50%;
  transform: translate(-50%, -50%);
  padding: 3px 9px;
  border-radius: 6px;
  background: var(--paper);
  font-size: 12px;
  white-space: nowrap;
}
.chart-scale,
.chart-times {
  display: flex;
  justify-content: space-between;
}
.chart-scale {
  flex-direction: column;
  text-align: right;
  line-height: 1;
  padding-left: 9px;
}
.chart-times {
  grid-column: 1;
}
</style>
