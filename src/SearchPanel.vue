<script setup lang="ts">
import Choice from './Choice.vue'
import { ref, shallowRef, computed, onMounted, onUnmounted } from 'vue'
import { Search, Plus, ExternalLink, Trash2, RefreshCw, Download } from '@lucide/vue'
import { api } from './api.ts'
import { pluginSource } from './admin.ts'
import PathInput from './PathInput.vue'
import { useSubpage } from './navigation.ts'
import { vShift } from './motion.ts'
import { date } from './model.ts'
import { ui, openAdd, report, bytes, run, ask } from './store.ts'

interface Plugin {
  name: string
  fullName: string
  enabled: boolean
  version: string
  url?: string
  supportedCategories: { id: string; name: string }[]
}
interface Hit {
  fileName: string
  fileUrl: string
  fileSize: number
  nbSeeders: number
  nbLeechers: number
  engineName: string
  descrLink?: string
  pubDate?: number
}
interface Results {
  status: string
  results: Hit[]
  total: number
}
const plugins = shallowRef<Plugin[]>([]),
  installing = ref(false),
  source = ref(''),
  installNote = ref(''),
  checking = ref(false),
  manage = ref(false),
  loaded = ref(false),
  busy = ref(false),
  pattern = ref(''),
  plugin = ref('enabled'),
  category = ref('all')
const hits = shallowRef<Hit[]>([]),
  total = ref(0),
  limit = ref(100),
  searchId = ref<number | null>(null),
  sort = ref('nbSeeders')
let timer: ReturnType<typeof setTimeout>,
  checkTimer: ReturnType<typeof setTimeout>,
  loadId = 0,
  disposed = false
const categories = computed(() => {
  const result = new Map([['all', '全部类别']])
  for (const p of plugins.value) {
    if (!p.enabled || (plugin.value !== 'enabled' && plugin.value !== p.name)) continue
    for (const c of p.supportedCategories || []) if (c.id !== 'all') result.set(c.id, c.name)
  }
  return result
})
const ordered = computed(() =>
  [...hits.value].sort((a, b) =>
    sort.value === 'fileName'
      ? a.fileName.localeCompare(b.fileName, 'zh-CN', { numeric: true })
      : Number(b[sort.value as keyof Hit]) - Number(a[sort.value as keyof Hit]),
  ),
)
async function load() {
  const id = ++loadId
  try {
    const latest = await api.get<Plugin[]>('search/plugins')
    if (!disposed && id === loadId) plugins.value = latest
  } catch (e) {
    if (!disposed && id === loadId) report(e)
  } finally {
    loaded.value = true
  }
}
function toggleInstall(cancel = false) {
  installing.value = !installing.value
  ui.error = ''
  installNote.value = ''
  if (cancel) source.value = ''
}
useSubpage(
  () => (installing.value && manage.value ? '安装插件' : ''),
  () => toggleInstall(true),
)
function refreshPlugins() {
  installNote.value = ''
  ui.error = ''
  void load()
}
async function install() {
  if (ui.saving || checking.value) return
  ui.error = ''
  let item: ReturnType<typeof pluginSource>
  try {
    item = pluginSource(source.value)
  } catch (e) {
    report(e)
    return
  }
  if (
    !(await ask('安装以下搜索插件？\n' + item.label + '\n插件会在 qB 服务器上运行。请确认你信任此来源。', true))
  )
    return
  const previous = plugins.value.find((p) => p.name === item.name)?.version
  if (
    !(await run(() => api.post('search/installPlugin', { sources: item.source }), '', false, false)) ||
    disposed
  )
    return
  source.value = ''
  installing.value = false
  checking.value = true
  installNote.value = '已提交安装请求，正在核对插件列表…'
  async function check(retries: number) {
    await load()
    if (disposed) return
    const found = plugins.value.find((p) => p.name === item.name)
    if (found && previous !== found.version) {
      installNote.value = '已在插件列表中确认 ' + found.fullName + ' · ' + found.version
    } else if (retries > 0 && item.name) {
      checkTimer = setTimeout(() => check(retries - 1), 1400)
      return
    } else installNote.value = '安装请求已提交，尚未确认结果。请刷新列表或查看运行日志。'
    checking.value = false
  }
  void check(4)
}
function safeLink(url?: string) {
  if (!url) return ''
  try {
    if (/^https?:$/.test(new URL(url).protocol)) return url
  } catch {
    /* invalid search result */
  }
  return ''
}
async function results(poll = false) {
  clearTimeout(timer)
  const id = searchId.value
  if (id === null || disposed) return
  if (document.hidden) {
    timer = setTimeout(() => results(poll), 2500)
    return
  }
  try {
    if (poll) {
      const states = await api.get<{ id: number; status: string; total: number }[]>('search/status', { id })
      if (disposed || id !== searchId.value) return
      const current = states.find((s) => s.id === id)
      if (current?.status === 'Running' && current.total === total.value) {
        timer = setTimeout(() => results(true), 1700)
        return
      }
    }
    const data = await api.get<Results>('search/results', { id, limit: limit.value, offset: 0 })
    if (disposed || id !== searchId.value) return
    total.value = data.total
    hits.value = data.results
    busy.value = data.status === 'Running'
    if (busy.value) timer = setTimeout(() => results(true), 1700)
  } catch (e) {
    if (disposed || id !== searchId.value) return
    busy.value = false
    report(e)
  }
}
async function cleanup() {
  clearTimeout(timer)
  const id = searchId.value
  if (id === null) return
  searchId.value = null
  try {
    if (busy.value) await api.post('search/stop', { id })
    await api.post('search/delete', { id })
  } catch (e) {
    if (!disposed) report(e)
  }
  busy.value = false
}
async function start() {
  if (!pattern.value.trim() || busy.value) return
  await cleanup()
  busy.value = true
  hits.value = []
  total.value = 0
  ui.error = ''
  limit.value = 100
  try {
    const { id } = await api.post('search/start', {
      pattern: pattern.value.trim(),
      plugins: plugin.value,
      category: category.value,
    })
    searchId.value = id
    if (disposed) await cleanup()
    else await results()
  } catch (e) {
    busy.value = false
    report(e)
  }
}
async function stop() {
  if (searchId.value === null) return
  try {
    await api.post('search/stop', { id: searchId.value })
    await results()
  } catch (e) {
    report(e)
  }
}
async function change(p: Plugin, remove = false) {
  if (remove && !(await ask('确认卸载搜索插件 ' + p.fullName + '？', true))) return
  installNote.value = ''
  if (
    await run(
      async () => {
        if (remove) await api.post('search/uninstallPlugin', { names: p.name })
        else await api.post('search/enablePlugin', { names: p.name, enable: !p.enabled })
        const latest = await api.get<Plugin[]>('search/plugins')
        if (disposed) return
        ++loadId
        plugins.value = latest
        const saved = latest.find((item) => item.name === p.name)
        if (remove ? !!saved : !saved || saved.enabled === p.enabled)
          throw new Error('插件状态尚未改变，请刷新列表核对。')
      },
      '插件状态已更新',
      false,
      false,
    )
  ) {
    plugin.value = 'enabled'
    category.value = 'all'
  }
}
async function update() {
  if (await ask('让 qB 检查并更新已安装的搜索插件？插件会在服务器上运行，请仅更新可信来源。')) {
    installNote.value = ''
    await run(() => api.post('search/updatePlugins'), '已请求更新插件', false, false)
    await load()
  }
}
function engine(hit: Hit) {
  return plugins.value.find((p) => p.fullName === hit.engineName || p.name === hit.engineName)
}
function add(hit: Hit) {
  openAdd(hit.fileUrl, [], /^magnet:/i.test(hit.fileUrl) ? '' : engine(hit)?.name)
}
async function quickAdd(hit: Hit) {
  const plugin = engine(hit)
  if (!plugin || !hit.fileUrl || ui.saving) return
  if (!(await ask('按 qB 默认路径和启动设置直接添加？\n' + hit.fileName + '\n来源 · ' + plugin.fullName)))
    return
  await run(
    () => api.post('search/downloadTorrent', { pluginName: plugin.name, torrentUrl: hit.fileUrl }),
    '已向 qB 提交添加请求，请在任务列表核对',
    false,
    false,
  )
}
onMounted(load)
onUnmounted(() => {
  disposed = true
  clearTimeout(checkTimer)
  void cleanup()
})
</script>
<template>
  <div class="toolbar" :inert="ui.saving">
    <div class="segment full">
      <button :aria-pressed="!manage" @click="manage = false">搜索</button>
      <button
        :aria-pressed="manage"
        @click="
          () => {
            manage = true
            load()
          }
        "
      >
        插件 {{ plugins.length }}
      </button>
    </div>
  </div>
  <template v-if="manage">
    <div class="panel-main flush" :inert="ui.saving" v-shift.in="1">
      <div class="flex">
        <button class="text-link" :disabled="checking" @click="toggleInstall()">
          <Plus v-if="!installing" :size="16" />{{ installing ? '收起' : '安装插件' }}
        </button>
        <span class="grow" />
        <button class="text-link" @click="update" :disabled="checking">检查更新</button>
        <button class="iconbtn" aria-label="刷新插件列表" @click="refreshPlugins">
          <RefreshCw :size="15" />
        </button>
      </div>
      <form v-if="installing" @submit.prevent="install" class="stack plugin-form">
        <PathInput
          label="插件来源"
          placeholder="HTTPS 地址或服务器上的 .py 文件"
          files
          file-suffix=".py"
          v-model="source"
        />
        <p class="explain">插件会在服务器运行 Python 代码。请核对来源，仅安装可信插件。</p>
        <div class="pair">
          <button type="button" class="outline" @click="toggleInstall(true)">取消</button>
          <button type="submit" class="primary" :disabled="!source.trim() || ui.saving || checking">
            安装
          </button>
        </div>
      </form>
      <p class="note" v-if="installNote" role="status">{{ installNote }}</p>
      <div class="menu-row" v-for="p in plugins" :key="p.name">
        <span class="grow"
          >{{ p.fullName }}<small>{{ p.name }} · {{ p.version }}</small></span
        >
        <input
          class="switch"
          type="checkbox"
          :aria-label="p.fullName"
          :checked="p.enabled"
          :disabled="ui.saving"
          @click.prevent="change(p)"
        />
        <button class="iconbtn danger" aria-label="卸载插件" @click="change(p, true)">
          <Trash2 :size="16" />
        </button>
      </div>
      <p class="note" v-if="!plugins.length && !installing && !installNote && loaded">
        暂无搜索插件。可以从可信地址或服务器目录安装。
      </p>
    </div>
  </template>
  <div v-else class="panel-main flush" v-shift.in="-1">
    <form class="stack" @submit.prevent="start" style="flex: none">
      <div class="flex">
        <input class="control" v-model="pattern" placeholder="搜索关键词" aria-label="搜索关键词" required />
        <button
          v-if="!busy"
          class="primary"
          aria-label="开始搜索"
          :disabled="!pattern.trim() || !plugins.some((p) => p.enabled)"
        >
          <Search :size="16" />搜索
        </button>
        <button v-else type="button" class="outline" @click="stop">停止</button>
      </div>
      <div class="pair">
        <Choice
          aria-label="搜索源"
          v-model="plugin"
          @change="category = 'all'"
          :items="[
            ['enabled', '所有已启用插件'],
            ...plugins.filter((p) => p.enabled).map((p) => [p.name, p.fullName] as const),
          ]"
        />
        <Choice aria-label="搜索类型" v-model="category" :items="Array.from(categories)" />
      </div>
    </form>
    <p class="note" style="margin-top: 16px" v-if="loaded && !plugins.some((p) => p.enabled)">
      当前没有启用的搜索插件。
      <button class="text-link" @click="manage = true">管理插件</button>
    </p>
    <template v-if="searchId !== null">
      <div class="flex" style="margin: 16px 0">
        <span class="grow sub">{{ busy ? '搜索中 · ' : '' }}{{ total }} 条结果</span>
        <Choice
          v-model="sort"
          aria-label="结果排序"
          style="max-width: 120px"
          :items="[
            ['nbSeeders', '做种数'],
            ['fileSize', '大小'],
            ['pubDate', '发布时间'],
            ['fileName', '名称'],
          ]"
        />
      </div>
      <article v-for="(hit, i) in ordered" :key="i" class="menu-row search-result">
        <span class="grow copy"
          >{{ hit.fileName }}
          <small
            >{{ hit.engineName }} · {{ bytes(hit.fileSize) }} · 做种 {{ hit.nbSeeders }} · 下载
            {{ hit.nbLeechers }} {{ hit.pubDate && hit.pubDate > 0 ? date(hit.pubDate) : '' }}</small
          >
        </span>
        <a
          v-if="safeLink(hit.descrLink)"
          :href="safeLink(hit.descrLink)"
          class="mini"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="查看来源"
          ><ExternalLink :size="15"
        /></a>
        <button
          class="iconbtn sub"
          v-if="engine(hit) && hit.fileUrl"
          title="按默认设置添加"
          aria-label="按默认设置添加"
          :disabled="ui.saving"
          @click="quickAdd(hit)"
        >
          <Download :size="17" />
        </button>
        <button
          class="iconbtn accent"
          aria-label="添加搜索结果"
          :disabled="!hit.fileUrl || ui.saving"
          @click="add(hit)"
        >
          <Plus :size="20" />
        </button>
      </article>
      <button
        v-if="total > hits.length"
        class="text-link full"
        @click="
          () => {
            limit += 100
            results()
          }
        "
      >
        载入更多结果
      </button>
    </template>
  </div>
</template>
<style scoped>
.search-result.menu-row small {
  max-width: 100%;
  line-height: 1.6;
}
.search-result {
  gap: 5px;
}
.plugin-form {
  padding: 10px 0 18px;
  border-bottom: 1px solid var(--line);
}
</style>
