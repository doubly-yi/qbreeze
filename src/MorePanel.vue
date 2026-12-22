<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import {
  ChartNoAxesColumn,
  Settings,
  Search,
  Rss,
  FilePlus2,
  Tags,
  Folder,
  NotebookText,
  Info,
  Palette,
  LogOut,
  ChevronRight,
  Globe,
  HardDrive,
  Columns3,
} from '@lucide/vue'
import { open, ui, options, logout, ask, report, mobile, run, filter, type Panel } from './store.ts'
import { readDisplay, displayKey } from './display.ts'
import { api } from './api.ts'
import Brand from './Brand.vue'
import { version } from '../package.json'
const entries: [Panel, string, typeof Settings][] = [
  ['global', '全局概览', ChartNoAxesColumn],
  ['appearance', '界面与显示', Palette],
  ['settings', 'qB 偏好设置', Settings],
  ['sites', '站点与简称', Globe],
  ['categories', '按分类筛选', Folder],
  ['paths', '按路径筛选', HardDrive],
  ['manage', '管理分类与标签', Tags],
  ['search', '种子搜索', Search],
  ['rss', 'RSS 订阅', Rss],
  ['creator', '制作种子', FilePlus2],
  ['logs', '运行日志', NotebookText],
  ['about', '关于 qBreeze', Info],
]
const sections: Record<string, string> = { sites: '整理', search: '工具' }
const modes = { auto: '跟随系统', light: '浅色', dark: '深色' }
const libs = ref<Record<string, string>>({})
const isSecure = window.isSecureContext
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
async function leave() {
  if (await ask('退出当前浏览器中的 qB 登录？')) await logout()
}
async function syncDisplay(save: boolean) {
  const msg = save
    ? '用本设备的主题、列和列宽、排序、刷新间隔、单位和站点简称覆盖 qB 中的显示偏好备份？其他登录此 qB 的设备可以读取备份。'
    : '用 qB 中保存的备份替换本浏览器的显示偏好？'
  if (!(await ask(msg))) return
  await run(
    async () => {
      if (save) {
        await api.post('clientdata/store', { data: JSON.stringify({ [displayKey]: readDisplay(options) }) })
      } else {
        const data = await api.post('clientdata/load', { keys: JSON.stringify([displayKey]) })
        if (!data[displayKey] || typeof data[displayKey] !== 'object')
          throw new Error('qB 中还没有显示偏好备份')
        const restored = readDisplay(data[displayKey])
        Object.assign(options, restored)
        Object.assign(filter, { sort: restored.sort, desc: restored.desc })
      }
    },
    save ? '已备份显示偏好' : '已恢复显示偏好',
    false,
    false,
  )
}
</script>
<template>
  <div class="panel-main" v-if="ui.panel === 'appearance'">
    <div class="section-label">外观</div>
    <div class="segment">
      <button v-for="(v, k) in modes" :key="k" :aria-pressed="options.theme === k" @click="options.theme = k">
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
      <select v-model.number="options.refresh" class="control">
        <option :value="0">跟随 qB</option>
        <option :value="v * 1000" v-for="v in [1, 2, 3, 5, 10, 30]" :key="v">{{ v }} 秒</option>
      </select>
    </label>
    <button class="menu-row" @click="open('columns')">
      <Columns3 :size="17" />桌面显示列<span class="grow" /><ChevronRight :size="15" />
    </button>
    <button class="menu-row" @click="open('sites')">
      <Globe :size="17" />站点简称<span class="grow" /><ChevronRight :size="15" />
    </button>
    <div class="section-label">跨设备使用</div>
    <p class="explain">显示偏好默认只保存在本机。可手动备份到 qB，在另一台设备上恢复。</p>
    <div class="pair" style="margin-top: 12px">
      <button class="outline" :disabled="ui.saving" @click="syncDisplay(true)">备份显示偏好</button>
      <button class="outline" :disabled="ui.saving" @click="syncDisplay(false)">恢复显示偏好</button>
    </div>
  </div>
  <div v-else-if="ui.panel === 'about'" class="panel-main">
    <Brand />
    <div class="section-label">版本</div>
    <div class="kv">
      <span>qBreeze</span><strong>v{{ version }} · MIT</strong>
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
          ? '长按任务进入批量选择，左滑显示启动或停止。轻点左上角标志查看全局状态。'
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
    <template v-for="[key, title, icon] of entries" :key="key">
      <div class="section-label" v-if="sections[key]">{{ sections[key] }}</div>
      <button class="menu-row" :aria-label="title" @click="open(key)">
        <component :is="icon" :size="18" />{{ title }}<span class="grow" />
        <small v-if="key === 'appearance'">{{ modes[options.theme as keyof typeof modes] }}</small>
        <small v-if="key === 'settings'">{{ ui.version }}</small>
        <ChevronRight :size="15" />
      </button>
    </template>
    <button class="menu-row" @click="leave"><LogOut :size="17" />退出登录</button>
  </div>
</template>
