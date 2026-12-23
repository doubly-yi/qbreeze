<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { ArrowDown, ArrowUp, Copy, Download, Ellipsis, Pause, Play, Tags, Trash2, X } from '@lucide/vue'
import {
  mobile,
  ui,
  prefs,
  cell,
  site,
  rate,
  bytes,
  command,
  open,
  report,
  toast,
  chooseFacet,
} from './store.ts'
import { api, type QSettings } from './api.ts'
import { bucket, percent, type Torrent } from './model.ts'
import { pieces } from './fileTree.ts'
import { columns } from './columns.ts'
import { copyText } from './clipboard.ts'
import { usePoll } from './poll.ts'
import FilePanel from './FilePanel.vue'
import SourcePanel from './SourcePanel.vue'
import PeerPanel from './PeerPanel.vue'
import PieceHashes from './PieceHashes.vue'
import StateLabel from './StateLabel.vue'

import { usePager } from './pager.ts'
import { vRail } from './motion.ts'
const tabs = ['概览', '文件', 'Tracker', '用户', '分片', 'Web 种子']
const { tab, select, start, move, end, cancel, enter, leave } = usePager(
  tabs,
  () => mobile.value && !ui.saving && !ui.confirm && !ui.panel,
)
const p = defineProps<{ t: Torrent }>()
const props = shallowRef<QSettings>({}),
  expanded = ref(false)
const pieceState = shallowRef<number[]>([]),
  availability = shallowRef<number[]>([]),
  byAvailability = ref(false)
const tiles = computed(() => pieces(pieceState.value, availability.value, 240))
const detail = computed(() => {
  const t = { ...p.t }
  if (props.value.dl_speed_avg != null) t.avg_download_speed = props.value.dl_speed_avg
  if (props.value.up_speed_avg != null) t.avg_upload_speed = props.value.up_speed_avg
  for (const [key, value] of Object.entries(props.value)) if (t[key] === undefined) t[key] = value
  return t
})
const stopped = computed(() => bucket(p.t.state) === 'stopped')
const rootFields = ['uploaded', 'ratio', 'eta', 'amount_left', 'downloaded', 'added_on']
const sections = [
  [
    '任务与来源',
    [
      'hash',
      'infohash_v1',
      'infohash_v2',
      'private',
      'has_metadata',
      'created_by',
      'creation_date',
      'comment',
      'priority',
      'sites',
      'trackers_count',
    ],
  ],
  [
    '进度与传输',
    [
      'size',
      'total_size',
      'completed',
      'amount_left',
      'downloaded_session',
      'uploaded_session',
      'total_wasted',
      'avg_download_speed',
      'avg_upload_speed',
      'global_speed',
      'global_volume',
      'completion_on',
      'time_active',
      'seeding_time',
      'last_activity',
    ],
  ],
  [
    '连接与做种',
    [
      'num_seeds',
      'num_leechs',
      'connections_count',
      'connections_limit',
      'availability',
      'popularity',
      'seen_complete',
      'reannounce',
      'has_tracker_warning',
      'has_tracker_error',
      'has_other_announce_error',
      'pieces_num',
      'piece_size',
      'pieces_have',
    ],
  ],
  [
    '限速与分享规则',
    [
      'dl_limit',
      'up_limit',
      'ratio_limit',
      'max_ratio',
      'seeding_time_limit',
      'max_seeding_time',
      'inactive_seeding_time_limit',
      'max_inactive_seeding_time',
      'share_limit_action',
    ],
  ],
  [
    '路径与模式',
    [
      'download_path',
      'content_path',
      'root_path',
      'auto_tmm',
      'force_start',
      'seq_dl',
      'f_l_piece_prio',
      'super_seeding',
    ],
  ],
] as const
const { error, reload } = usePoll(async () => {
  const hash = p.t.hash
  if (tab.value === '概览') props.value = await api.get('torrents/properties', { hash })
  else if (tab.value === '分片') {
    const [s, a] = await Promise.all([
      api.get<number[]>('torrents/pieceStates', { hash }),
      api.get<number[]>('torrents/pieceAvailability', { hash }),
    ])
    pieceState.value = s
    availability.value = a
  }
}, 9000)
watch(tab, () => {
  void reload()
})
async function copy(value: string) {
  toast((await copyText(value)) ? '已复制到剪贴板' : '复制失败，请长按文本复制')
}
async function download() {
  try {
    await api.download('torrents/export', { hash: p.t.hash }, p.t.name + '.torrent')
  } catch (e) {
    report(e)
  }
}
function selectKind(k: 'sites' | 'labels' | 'categories', v: string) {
  chooseFacet(k, v)
  ui.detail = ''
}
</script>
<template>
  <div v-if="!mobile" class="inspect-head">
    <h2>任务详情</h2>
    <span class="grow" /><button class="iconbtn" aria-label="关闭" @click="ui.detail = ''">
      <X :size="18" />
    </button>
  </div>
  <div class="detail-top">
    <div class="flex">
      <StateLabel :state="t.state" /><span class="grow" />
      <button v-if="t.sites[0]" class="detail-site" @click="selectKind('sites', t.sites[0])">
        <span class="ellipsis">{{ site(t.sites[0]) }}</span>
      </button>
    </div>
    <h3 class="detail-title">{{ t.name }}</h3>
    <div class="flex detail-progress">
      <span>{{ percent(t.progress) }}</span><span class="grow" />
      <span>{{ bytes(t.completed) }} / {{ bytes(t.size) }}</span>
    </div>
    <div class="meter full" :class="bucket(t.state)"><i :style="{ width: percent(t.progress) }" /></div>
  </div>
  <nav class="clean-tabs inspector-tabs" aria-label="详情分栏" v-rail="tab" ref="nav">
    <button v-for="(v, i) of tabs" :key="v" :aria-pressed="tab === v" @click="select(i)">
      {{ v }}<i v-if="tab === v" class="active-line" aria-hidden="true" />
    </button>
  </nav>
  <div
    class="detail-pages"
    @touchstart.passive="start"
    @touchmove.passive="move"
    @touchend.passive="end"
    @touchcancel.passive="cancel"
  >
    <Transition :css="false" @enter="enter" @leave="leave">
      <div class="panel-main" ref="body" :key="tab">
        <p class="alert" v-if="error">{{ error }}</p>
        <template v-if="tab === '概览'">
          <div class="landscape-info">
            <StateLabel :state="t.state" />
            <h3 class="wrap copy">{{ t.name }}</h3>
            <span class="sub">{{ percent(t.progress) }} · {{ bytes(t.size) }}</span>
          </div>
          <div class="speed-grid">
            <div>
              <span class="flex"><ArrowDown class="accent" :size="15" />下载速度</span
              ><b>{{ rate(t.dlspeed) }}</b>
            </div>
            <div>
              <span class="flex"><ArrowUp :size="15" style="color: var(--up)" />上传速度</span
              ><b>{{ rate(t.upspeed) }}</b>
            </div>
          </div>
          <div class="kv" v-for="k in rootFields" :key="k">
            <span>{{ columns[k] }}</span><strong>{{ cell(t, k) }}</strong>
          </div>
          <div class="section-label">归类与位置</div>
          <div class="kv">
            <span>分类</span
            ><button class="wrap" @click="selectKind('categories', t.category)">
              {{ t.category || '未分类' }}
            </button>
          </div>
          <div class="kv">
            <span>标签</span>
            <div class="chips" v-if="t.labels.length">
              <button class="chip" v-for="label in t.labels" :key="label" @click="selectKind('labels', label)">
                {{ label }}
              </button>
            </div>
            <strong v-else>—</strong>
          </div>
          <div class="kv">
            <span>保存路径</span><strong>{{ t.save_path }}</strong>
          </div>
          <div class="pair detail-tools">
            <button class="outline" :disabled="!t.magnet_uri" @click="copy(t.magnet_uri)">
              <Copy :size="15" />复制磁力链接
            </button>
            <button class="outline" :disabled="t.has_metadata === false" @click="download">
              <Download :size="15" />导出种子
            </button>
          </div>
          <button class="menu-row accent" @click="expanded = !expanded" :aria-expanded="expanded">
            完整信息<span class="grow" /><span aria-hidden="true">{{ expanded ? '−' : '+' }}</span>
          </button>
          <template v-if="expanded">
            <template v-for="[name, fields] in sections" :key="name">
              <div class="section-label">{{ name }}</div>
              <div class="kv" v-for="k in fields" :key="k">
                <span>{{ columns[k] }}</span><strong :class="{ mono: k.includes('hash') }">{{
                  cell(detail, k)
                }}</strong>
                <button v-if="k === 'hash'" class="mini" aria-label="复制哈希" @click="copy(t.hash)">
                  <Copy :size="14" />
                </button>
              </div>
            </template>
            <details v-if="t.magnet_uri">
              <summary>显示磁力链接</summary>
              <p class="note wrap copy">{{ t.magnet_uri }}</p>
            </details>
            <button class="menu-row accent" v-if="prefs.ssl_enabled" @click="open('certificate', [t.hash])">
              种子 SSL 证书
            </button>
          </template>
        </template>
        <FilePanel v-else-if="tab === '文件'" :hash="t.hash" />
        <SourcePanel
          v-else-if="tab === 'Tracker' || tab === 'Web 种子'"
          :key="tab"
          :hash="t.hash"
          :web="tab === 'Web 种子'"
        />
        <PeerPanel v-else-if="tab === '用户'" :hash="t.hash" />
        <template v-else>
          <div class="segment">
            <button
              v-for="(name, i) in ['下载进度', '可用性']"
              :key="name"
              :aria-pressed="byAvailability === !!i"
              @click="byAvailability = !!i"
            >
              {{ name }}
            </button>
          </div>
          <div v-if="tiles.length" class="piece-map">
            <i
              v-for="tile in tiles"
              :key="tile.start"
              :title="
                tile.start + '–' + tile.end + ' · ' + percent(tile.done) + ' · ' + tile.availability.toFixed(2)
              "
              :style="{
                background: byAvailability
                  ? 'var(--up)'
                  : tile.partial && !tile.done
                    ? 'var(--up)'
                    : 'var(--accent)',
                opacity: byAvailability
                  ? 0.1 + 0.9 * Math.min(1, tile.availability / 5)
                  : 0.12 + 0.88 * (tile.done + tile.partial * 0.65),
              }"
            />
          </div>
          <p v-else class="note">暂无分片数据</p>
          <p class="explain">
            {{
              byAvailability ? '颜色越深，副本越多。' : '深绿为已完成，蓝色为下载中，浅色为待下载。'
            }}分片较多时按顺序合并显示。
          </p>
          <div class="kv" v-for="k in ['piece_size', 'pieces_have', 'pieces_num', 'availability']" :key="k">
            <span>{{ columns[k] }}</span><strong>{{ cell(detail, k) }}</strong>
          </div>
          <PieceHashes :hash="t.hash" />
        </template>
      </div>
    </Transition>
  </div>
  <div class="panel-actions detail-buttons">
    <button class="primary" :disabled="ui.saving" @click="command(stopped ? 'start' : 'stop', [t.hash])">
      <component :is="stopped ? Play : Pause" :size="16" />{{ stopped ? '启动任务' : '停止任务' }}
    </button>
    <button class="iconbtn" aria-label="整理任务" title="整理任务" @click="open('organize', [t.hash])">
      <Tags :size="17" />
    </button>
    <button class="iconbtn" aria-label="更多操作" title="更多操作" @click="open('actions', [t.hash])">
      <Ellipsis :size="18" />
    </button>
    <button class="iconbtn danger" aria-label="删除任务" title="删除任务" @click="open('delete', [t.hash])">
      <Trash2 :size="17" />
    </button>
  </div>
</template>
<style>
.detail-pages {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  isolation: isolate;
  touch-action: pan-y pinch-zoom;
}
.detail-pages > .panel-main {
  position: absolute;
  inset: 0;
  background: var(--paper);
}
.detail-pages > .panel-main[inert] {
  pointer-events: none;
  z-index: -1;
}
.detail-top {
  padding: 18px var(--pad) 10px;
  flex: none;
}
.detail-title {
  font-size: 17px;
  line-height: 1.5;
  font-weight: 585;
  overflow-wrap: anywhere;
  margin: 10px 0 16px;
  max-height: 14dvh;
  overflow: auto;
}
.detail-site {
  font-size: 12px;
  color: var(--sub);
  max-width: 64%;
}
.detail-progress {
  color: var(--sub);
  font-size: 12px;
}
.detail-progress > span:first-child {
  color: var(--accent);
  font-weight: 600;
}
.detail-top .meter {
  display: block;
  margin-top: 9px;
}
nav.inspector-tabs {
  margin: 0 var(--pad);
  gap: 3px;
}
nav.inspector-tabs button {
  min-width: 35px;
  padding-inline: 2px;
}
.desk .inspector-tabs button {
  font-size: 13px;
}
.touch .inspector-tabs button {
  min-width: 40px;
}
.touch .inspector-tabs {
  margin-inline: calc(var(--pad) - 3px);
}
@media (max-width: 352px) {
  .touch .inspector-tabs button {
    min-width: 34px;
    font-size: 13px;
  }
}
.speed-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  margin-bottom: 10px;
}
.speed-grid > div + div {
  border-left: 1px solid var(--line);
  padding-left: 17px;
}
.speed-grid span {
  font-size: 12.5px;
  color: var(--sub);
  gap: 4px;
}
.speed-grid b {
  display: block;
  margin-top: 4px;
  font-size: 17px;
  font-weight: 560;
}
.detail-tools {
  gap: 8px;
  margin-top: 18px;
}
.detail-tools .outline {
  font-size: 12.5px;
  padding-inline: 5px;
  min-height: 37px;
}
.inspector .kv {
  font-size: 13px;
}
.kv .chips {
  justify-content: flex-end;
}
.kv .chip {
  font-size: 12px;
  padding: 4px 7px;
  min-height: 26px;
}
.inspector .panel-actions {
  padding-inline: 16px;
}
.inspector .panel-actions .iconbtn {
  height: 38px;
  width: 38px;
}
.piece-map {
  margin: 16px 0;
  display: grid;
  grid-template-columns: repeat(16, 1fr);
  gap: 3px;
}
.piece-map i {
  display: block;
  aspect-ratio: 1;
  border-radius: 2px;
}
.detail-list .search-box {
  min-height: 38px;
  border-radius: 10px;
}
.detail-list .search-box input {
  font-size: 14px;
}
.landscape-info {
  display: none;
}
@media (max-height: 520px) {
  .detail-top {
    display: none;
  }
  .detail-buttons {
    gap: 6px;
  }
  .touch .sheet .panel-actions {
    padding-block: 7px;
  }
  .landscape-info {
    display: grid;
    gap: 5px;
    margin-bottom: 15px;
  }
}
</style>
