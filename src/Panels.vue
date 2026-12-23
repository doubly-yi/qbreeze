<script setup lang="ts">
import { Ellipsis } from '@lucide/vue'
import { computed, ref } from 'vue'
import { frames, pageDepth, subpage } from './navigation.ts'
import { usePageMotion } from './motion.ts'
import Inspector from './Inspector.vue'
import { speedsPaused } from './speeds.ts'
import { ui, db, open, closePanel, detail, mobile, type Panel, showingPage, inspectRanked } from './store.ts'
import Overlay from './Overlay.vue'
import Filters from './Filters.vue'
import DeletePanel from './DeletePanel.vue'
import AddPanel from './AddPanel.vue'
import TaskActions from './TaskActions.vue'
import Overview from './Overview.vue'
import MorePanel from './MorePanel.vue'
import Logs from './Logs.vue'
import SettingsPanel from './SettingsPanel.vue'
import Creator from './Creator.vue'
import Manage from './Manage.vue'
import SearchPanel from './SearchPanel.vue'
import RssPanel from './RssPanel.vue'
import TorrentCertificate from './TorrentCertificate.vue'
const titles: Record<Panel, string> = {
  add: '添加任务',
  filters: '筛选与排序',
  sites: '站点',
  labels: '标签',
  categories: '分类',
  paths: '保存路径',
  tools: '工具',
  columns: '自选显示列',
  global: '全局概览',
  actions: '任务操作',
  delete: '确认移除',
  organize: '整理任务',
  taskOptions: '任务选项',
  limits: '速度与分享限制',
  location: '修改路径',
  rename: '重命名',
  settings: '设置',
  manage: '分类与标签',
  search: '搜索插件',
  rss: 'RSS 订阅',
  creator: '制作种子',
  logs: '运行日志',
  about: '关于微风',
  trackers: '批量 Tracker',
  appearance: '界面与显示',
  certificate: '种子 SSL 证书',
}
const tall = ['settings', 'logs', 'rss', 'search', 'columns', 'filters', 'sites', 'labels', 'creator']
const wide = ['settings', 'logs', 'rss', 'search']

const states: Record<string, string> = { connected: '已连接', firewalled: '防火墙限制', disconnected: '未连接' }
const status = computed(() =>
  speedsPaused.value || ui.problem ? '同步中断' : (states[db.value.server.connection_status] ?? '状态未知'),
)
const root = ref<HTMLElement>()
const hasDetail = computed(() => mobile.value && !!detail.value)
const depth = computed(() => pageDepth.value + (hasDetail.value ? (ui.fromRanking ? 2 : 1) : 0))
const title = computed(() => {
  if (subpage.value) return subpage.value.title()
  if (ui.panel === 'sites' && ui.command === 'aliases') return '站点简称'
  if (ui.panel === 'rename' && ui.command === 'comment') return '编辑注释'
  return ui.panel ? titles[ui.panel] : '任务详情'
})
usePageMotion(root, depth)
</script>
<template>
  <Overlay
    :title="title"
    :page="showingPage"
    :nested="depth > 1"
    :wide="frames.some((f) => wide.includes(f.name))"
    :tall="hasDetail || frames.some((f) => tall.includes(f.name))"
    @close="closePanel"
  >
    <template #trailing>
      <span
        v-if="showingPage && ui.panel === 'global'"
        class="page-connection"
        :class="{ accent: status === '已连接' }"
      >
        {{ status }}
      </span>
      <button
        v-if="hasDetail && !ui.panel && !subpage && ui.detailTab === '文件'"
        class="iconbtn"
        aria-label="更多操作"
        @click="open('actions', [ui.detail])"
      >
        <Ellipsis :size="19" />
      </button>
    </template>
    <div class="panel-root" ref="root">
      <div v-if="detail && mobile" class="panel-view" :hidden="!!ui.panel" :inert="!!ui.panel">
        <Inspector :key="detail.hash" :t="detail" />
      </div>
      <div
        v-for="frame of frames"
        :key="frame.id"
        class="panel-view"
        :hidden="frame.name !== ui.panel"
        :inert="frame.name !== ui.panel"
      >
        <Filters v-if="['filters', 'sites', 'labels', 'categories', 'paths', 'columns'].includes(frame.name)" />
        <DeletePanel v-else-if="frame.name === 'delete'" />
        <AddPanel v-else-if="frame.name === 'add'" />
        <Overview v-else-if="frame.name === 'global'" @inspect="inspectRanked" />
        <MorePanel v-else-if="['tools', 'about', 'appearance'].includes(frame.name)" />
        <Logs v-else-if="frame.name === 'logs'" />
        <SettingsPanel v-else-if="frame.name === 'settings'" />
        <Creator v-else-if="frame.name === 'creator'" />
        <Manage v-else-if="frame.name === 'manage'" />
        <SearchPanel v-else-if="frame.name === 'search'" />
        <RssPanel v-else-if="frame.name === 'rss'" />
        <TorrentCertificate v-else-if="frame.name === 'certificate'" />
        <TaskActions
          v-else-if="
            ['actions', 'organize', 'taskOptions', 'limits', 'location', 'rename', 'trackers'].includes(
              frame.name,
            )
          "
        />
      </div>
    </div>
  </Overlay>
</template>
<style>
.page-connection {
  font-size: 12px;
  color: var(--sub);
}
.page-connection::before {
  content: '';
  display: inline-block;
  width: 6px;
  height: 6px;
  background: currentColor;
  border-radius: 50%;
  margin: 0 6px 2px;
}
.panel-root,
.panel-view {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  flex: auto;
}
.panel-root {
  overflow: hidden;
}
.panel-view[hidden] {
  display: none;
}
</style>
