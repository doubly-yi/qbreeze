<script setup lang="ts">
import { availableUpdate, checking, checkMessage, checkUpdates } from './updates.ts'
import Choice from './Choice.vue'
import { ref, computed, onMounted } from 'vue'
import { Search, Rss, FilePlus2, Tags, NotebookText, ChevronRight, Globe, Columns3 } from '@lucide/vue'
import { open, ui, options, themeLabels, report, mobile, syncEnabled, syncStatus, type Panel } from './store.ts'
import { api } from './api.ts'
import Brand from './Brand.vue'
import { version } from '../package.json'
type Entry = [Panel, string, typeof Search]
const tools: Entry[] = [
  ['search', '种子搜索', Search],
  ['rss', 'RSS 订阅', Rss],
  ['creator', '制作种子', FilePlus2],
  ['manage', '管理分类与标签', Tags],
  ['logs', '运行日志', NotebookText],
]
const libs = ref<Record<string, string>>({})
const isSecure = window.isSecureContext
const panel = ui.panel
const standalone = computed(
  () =>
    matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone,
)
onMounted(async () => {
  if (ui.panel === 'about') {
    try {
      libs.value = await api.get('app/buildInfo')
    } catch (e) {
      report(e)
    }
  }
})
const refreshItems = [
  [0, '跟随 qB'],
  ...[1, 2, 3, 5, 10, 30].map((v) => [v * 1000, v + ' 秒'] as const),
] as const
</script>
<template>
  <div class="panel-main" v-if="panel === 'appearance'">
    <div class="section-label">外观</div>
    <div class="segment">
      <button
        v-for="(v, k) in themeLabels"
        :key="k"
        :aria-pressed="options.theme === k"
        @click="options.theme = k"
      >
        {{ v }}
      </button>
    </div>
    <div class="section-label">列表</div>
    <label class="switch-row">紧凑行高<input type="checkbox" class="switch" v-model="options.dense" /></label>
    <label class="switch-row"
      ><span>使用二进制单位<small>启用后按 1,024 进位，显示 MiB、GiB</small></span
      ><input type="checkbox" class="switch" v-model="options.binary"
    /></label>
    <label class="form-field" style="margin-top: 10px"
      >列表刷新频率
      <Choice v-model="options.refresh" :items="refreshItems" />
    </label>
    <button class="menu-row" @click="open('columns')">
      <Columns3 :size="17" />桌面显示列<span class="grow" /><ChevronRight :size="15" />
    </button>
    <button class="menu-row" @click="open('sites', [], 'aliases')">
      <Globe :size="17" />站点简称<span class="grow" /><ChevronRight :size="15" />
    </button>
    <div class="section-label">显示偏好</div>
    <label class="switch-row">
      <span
        >跨设备同步<small aria-live="polite">{{ syncEnabled ? syncStatus : '仅保存在本机' }}</small></span
      >
      <input class="switch" type="checkbox" aria-label="跨设备同步" v-model="syncEnabled" />
    </label>
  </div>
  <div v-else-if="panel === 'about'" class="panel-main">
    <Brand />
    <div class="section-label">版本</div>
    <div class="kv">
      <span>微风</span><strong>v{{ version }} · MIT</strong>
    </div>
    <div class="kv">
      <div aria-live="polite">
        <span v-if="checkMessage" class="sub">{{ checkMessage }}</span>
        <a
          v-else
          class="text-link"
          :href="'https://github.com/doubly-yi/qbreeze/releases/tag/' + availableUpdate"
          target="_blank"
          rel="noopener noreferrer"
          >查看新版 {{ availableUpdate }}</a
        >
      </div>
      <button class="text-link" :disabled="checking" @click="checkUpdates()">检查更新</button>
    </div>
    <div class="kv">
      <span>qBittorrent</span><strong>{{ ui.version }}</strong>
    </div>
    <div class="kv">
      <span>Web API</span><strong>{{ ui.apiVersion }}</strong>
    </div>
    <div class="kv" v-for="(v, k) of libs" :key="k">
      <span>{{ k }}</span><strong>{{ v }}</strong>
    </div>
    <div class="section-label">添加到主屏幕</div>
    <p class="note">
      {{ standalone ? '正在独立窗口运行。' : 'iPhone 上在 Safari 打开此地址，点击分享，选择「添加到主屏幕」。'
      }}{{ !isSecure ? ' 当前网址不是安全上下文，离线界面和部分剪贴板功能可能不可用。' : '' }}
    </p>
    <div class="section-label">快捷操作</div>
    <p class="explain">
      {{
        mobile
          ? '长按任务进入批量选择，左滑显示启动或停止。在详情中左右滑动切换分栏。点底部「概览」查看全局状态。'
          : '按 / 搜索，Shift 连选，右键打开任务操作。Delete 进入删除确认，Esc 返回。可直接拖入种子文件。拖动列标题右边缘调整宽度，双击边缘复原。'
      }}
    </p>
    <a
      class="text-link"
      href="https://github.com/doubly-yi/qbreeze"
      target="_blank"
      rel="noopener noreferrer"
      style="display: inline-block; margin-top: 16px"
      >GitHub · doubly-yi/qbreeze</a
    >
  </div>
  <div class="panel-main flush" v-else>
    <button
      v-for="[key, title, icon] of tools"
      :key="key"
      class="menu-row"
      :aria-label="title"
      @click="open(key)"
    >
      <component :is="icon" :size="18" />{{ title }}<span class="grow" />
      <ChevronRight :size="15" />
    </button>
  </div>
</template>
