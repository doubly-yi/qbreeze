<script setup lang="ts">
import { ref, shallowRef, computed, onMounted, onUnmounted } from 'vue'
import { Search, Plus, ExternalLink, Trash2, RefreshCw } from '@lucide/vue'
import { api } from './api.ts'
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
  try {
    plugins.value = await api.get('search/plugins')
  } catch (e) {
    report(e)
  } finally {
    loaded.value = true
  }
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
async function results() {
  clearTimeout(timer)
  const id = searchId.value
  if (id === null || disposed) return
  if (document.hidden) {
    timer = setTimeout(results, 2500)
    return
  }
  try {
    const data = await api.get<Results>('search/results', { id, limit: limit.value, offset: 0 })
    if (disposed || id !== searchId.value) return
    total.value = data.total
    hits.value = data.results
    busy.value = data.status === 'Running'
    if (busy.value) timer = setTimeout(results, 1700)
  } catch (e) {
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
  if (
    await run(
      () =>
        remove
          ? api.post('search/uninstallPlugin', { names: p.name })
          : api.post('search/enablePlugin', { names: p.name, enable: !p.enabled }),
      '插件状态已更新',
      false,
      false,
    )
  ) {
    plugin.value = 'enabled'
    category.value = 'all'
    await load()
  }
}
async function update() {
  if (await ask('让 qB 检查并更新已安装的搜索插件？插件会在服务器上运行，请仅更新可信来源。')) {
    await run(() => api.post('search/updatePlugins'), '已请求更新插件', false, false)
    await load()
  }
}
function add(hit: Hit) {
  const p = plugins.value.find((p) => p.fullName === hit.engineName || p.name === hit.engineName)
  openAdd(hit.fileUrl, [], /^magnet:/i.test(hit.fileUrl) ? '' : p?.name)
}
onMounted(load)
onUnmounted(() => {
  disposed = true
  void cleanup()
})
</script>
<template>
  <div class="toolbar">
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
    <div class="panel-main flush">
      <button class="text-link" @click="update"><RefreshCw :size="15" />检查更新</button>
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
      <p class="note">使用 qB 服务器上已有的插件。新插件请通过可信渠道在服务器端安装。</p>
    </div>
  </template>
  <div v-else class="panel-main flush">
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
        <select aria-label="搜索源" class="control" v-model="plugin" @change="category = 'all'">
          <option value="enabled">所有已启用插件</option>
          <option v-for="p in plugins.filter((p) => p.enabled)" :key="p.name" :value="p.name">
            {{ p.fullName }}
          </option>
        </select>
        <select aria-label="搜索类型" class="control" v-model="category">
          <option v-for="[id, v] in categories" :key="id" :value="id">{{ v }}</option>
        </select>
      </div>
    </form>
    <p class="note" style="margin-top: 16px" v-if="loaded && !plugins.some((p) => p.enabled)">
      当前没有启用的搜索插件。
    </p>
    <template v-if="searchId !== null">
      <div class="flex" style="margin: 16px 0">
        <span class="grow sub">{{ busy ? '搜索中 · ' : '' }}{{ total }} 条结果</span>
        <select class="control" v-model="sort" aria-label="结果排序" style="max-width: 120px">
          <option value="nbSeeders">做种数</option>
          <option value="fileSize">大小</option>
          <option value="pubDate">发布时间</option>
          <option value="fileName">名称</option>
        </select>
      </div>
      <article v-for="(hit, i) in ordered" :key="i" class="menu-row">
        <span class="grow copy"
          >{{ hit.fileName }}
          <small
            >{{ hit.engineName }} · {{ bytes(hit.fileSize) }} · 做种 {{ hit.nbSeeders }} · 下载
            {{ hit.nbLeechers }} {{ hit.pubDate ? date(hit.pubDate) : '' }}</small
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
        <button class="iconbtn accent" aria-label="添加搜索结果" :disabled="!hit.fileUrl" @click="add(hit)">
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
