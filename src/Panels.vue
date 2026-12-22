<script setup lang="ts">
import { ui, closePanel, type Panel } from './store.ts'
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
const titles: Record<Panel, string> = {
  add: '添加任务',
  filters: '筛选与排序',
  sites: '站点',
  labels: '标签',
  categories: '分类',
  paths: '保存路径',
  more: '偏好与更多',
  columns: '自选显示列',
  global: '全局概览',
  actions: '任务操作',
  delete: '确认移除',
  organize: '整理任务',
  taskOptions: '任务选项',
  limits: '速度与分享限制',
  location: '修改路径',
  rename: '重命名',
  settings: 'qB 偏好设置',
  manage: '分类与标签',
  search: '搜索插件',
  rss: 'RSS 订阅',
  creator: '制作种子',
  logs: '运行日志',
  about: '关于 qBreeze',
  trackers: '批量 Tracker',
  appearance: '界面与显示',
}
const tall = ['settings', 'logs', 'rss', 'search', 'columns', 'filters', 'sites', 'labels', 'creator']
const wide = ['settings', 'logs', 'rss', 'search']
</script>
<template>
  <Overlay
    v-if="ui.panel"
    :title="ui.panel === 'rename' && ui.command === 'comment' ? '编辑注释' : titles[ui.panel]"
    :wide="wide.includes(ui.panel)"
    :tall="tall.includes(ui.panel)"
    @close="closePanel"
  >
    <Filters v-if="['filters', 'sites', 'labels', 'categories', 'paths', 'columns'].includes(ui.panel)" />
    <DeletePanel v-else-if="ui.panel === 'delete'" />
    <AddPanel v-else-if="ui.panel === 'add'" />
    <Overview v-else-if="ui.panel === 'global'" />
    <MorePanel v-else-if="['more', 'about', 'appearance'].includes(ui.panel)" />
    <Logs v-else-if="ui.panel === 'logs'" />
    <SettingsPanel v-else-if="ui.panel === 'settings'" />
    <Creator v-else-if="ui.panel === 'creator'" />
    <Manage v-else-if="ui.panel === 'manage'" />
    <SearchPanel v-else-if="ui.panel === 'search'" />
    <RssPanel v-else-if="ui.panel === 'rss'" />
    <TaskActions
      v-else-if="
        ['actions', 'organize', 'taskOptions', 'limits', 'location', 'rename', 'trackers'].includes(ui.panel)
      "
    />
  </Overlay>
</template>
