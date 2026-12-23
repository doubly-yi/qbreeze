<script setup lang="ts">
import Choice from './Choice.vue'
import { namedItems } from './choice.ts'
import { computed, ref, shallowRef, onMounted } from 'vue'
import {
  Folder,
  Rss,
  Plus,
  RefreshCw,
  Trash2,
  Check,
  ChevronRight,
  Settings,
  Pencil,
  Download,
} from '@lucide/vue'
import { api, type QSettings } from './api.ts'
import { hostOf } from './model.ts'
import { ui, prefs, db, ask, run, report, open, openAdd, protectChanges } from './store.ts'
import TagInput from './TagInput.vue'
import PathInput from './PathInput.vue'

type Mode = 'feeds' | 'articles' | 'new' | 'edit' | 'rules' | 'rule'
interface Article {
  id: string
  title: string
  torrentURL: string
  isRead: boolean
  date: string
  author?: string
}
interface Feed {
  path: string
  name: string
  level: number
  url: string
  articles: Article[]
  folder: boolean
  error: boolean
}
import { useSubpage } from './navigation.ts'
import { vShift } from './motion.ts'
const fromArticle = ref(false)
const mode = ref<Mode>('feeds'),
  feeds = shallowRef<Feed[]>([]),
  rules = shallowRef<QSettings>({})
const selected = ref(''),
  kind = ref('feed'),
  path = ref(''),
  url = ref(''),
  interval = ref<number | ''>(''),
  filter = ref(''),
  limit = ref(100)
const current = computed(() => feeds.value.find((f) => f.path === selected.value))
const articles = computed(() =>
  (current.value?.articles || []).filter((a) =>
    a.title.toLowerCase().includes(filter.value.trim().toLowerCase()),
  ),
)
const rule = ref<QSettings>({}),
  oldName = ref(''),
  ruleName = ref(''),
  matches = ref<string[]>([]),
  matching = ref(false)
function draft() {
  if (mode.value === 'rule') return JSON.stringify([ruleName.value, rule.value])
  if (mode.value === 'new' || mode.value === 'edit')
    return JSON.stringify([kind.value, path.value, url.value, interval.value])
  return ''
}
let initial = ''
const changed = () => draft() !== initial
protectChanges(changed)
function flatten(data: QSettings, root = '', level = 0): Feed[] {
  if (level > 40) return []
  const rows: Feed[] = []
  for (const [key, f] of Object.entries(data)) {
    if (!f || typeof f !== 'object') continue
    const path = (root ? root + '\\' : '') + key,
      folder = typeof f.url !== 'string'
    rows.push({
      path,
      name: hostOf(key) || key,
      level,
      url: f.url || '',
      articles: f.articles || [],
      folder,
      error: !!f.hasError,
    })
    if (folder) rows.push(...flatten(f, path, level + 1))
  }
  return rows
}
async function reload() {
  try {
    const [items, r] = await Promise.all([api.get('rss/items', { withData: true }), api.get('rss/rules')])
    feeds.value = flatten(items)
    rules.value = r
  } catch (e) {
    report(e)
  }
}
function select(f: Feed) {
  selected.value = f.path
  filter.value = ''
  limit.value = 100
  if (f.folder) edit(f)
  else mode.value = 'articles'
}
function edit(f?: Feed) {
  fromArticle.value = mode.value === 'articles'
  selected.value = f?.path || ''
  kind.value = f?.folder ? 'folder' : 'feed'
  path.value = f?.path || ''
  url.value = f?.url || ''
  interval.value = ''
  mode.value = f ? 'edit' : 'new'
  initial = draft()
}
useSubpage(
  () => (mode.value === 'articles' || (mode.value === 'edit' && fromArticle.value) ? '订阅文章' : ''),
  back,
)
useSubpage(
  () =>
    mode.value === 'rule'
      ? '编辑规则'
      : mode.value === 'new'
        ? '添加订阅'
        : mode.value === 'edit'
          ? '编辑订阅'
          : '',
  cancelEdit,
)
async function cancelEdit() {
  if (ui.saving) return
  if (!changed() || (await ask('放弃还没有保存的 RSS 更改？', true))) back()
}
function back() {
  mode.value =
    mode.value === 'edit' && fromArticle.value ? 'articles' : mode.value === 'rule' ? 'rules' : 'feeds'
  fromArticle.value = false
  initial = ''
  ui.error = ''
}
async function save() {
  const name = path.value.trim(),
    link = url.value.trim(),
    isFeed = kind.value === 'feed'
  if (!name) return
  if (isFeed && (!/^https?:\/\//i.test(link) || !hostOf(link))) {
    ui.error = '请输入 HTTP 或 HTTPS 订阅网址'
    return
  }
  const ok = await run(
    async () => {
      if (mode.value === 'new') {
        if (isFeed)
          await api.post('rss/addFeed', { path: name, url: link, refreshInterval: interval.value || 0 })
        else await api.post('rss/addFolder', { path: name })
      } else {
        if (isFeed && current.value?.url !== link)
          await api.post('rss/setFeedURL', { path: selected.value, url: link })
        if (isFeed && interval.value !== '')
          await api.post('rss/setFeedRefreshInterval', {
            path: selected.value,
            refreshInterval: interval.value,
          })
        if (selected.value !== name)
          await api.post('rss/moveItem', { itemPath: selected.value, destPath: name })
      }
    },
    '订阅已更新',
    false,
    false,
  )
  if (ok) {
    if (fromArticle.value) selected.value = name
    back()
    await reload()
  }
}
async function remove() {
  if (!(await ask('移除此订阅或文件夹？其中的子项也将移除。', true))) return
  if (await run(() => api.post('rss/removeItem', { path: selected.value }), '已移除订阅', false, false)) {
    fromArticle.value = false
    back()
    await reload()
  }
}
async function read(articleId?: string) {
  if (!articleId && !(await ask('将此订阅中的所有文章标为已读？'))) return
  if (
    await run(
      () => api.post('rss/markAsRead', { itemPath: selected.value, articleId }),
      '已标为已读',
      false,
      false,
    )
  )
    await reload()
}
async function refreshItem(itemPath: string) {
  if (await run(() => api.post('rss/refreshItem', { itemPath }), '已请求刷新', false, false)) await reload()
}
function editRule(name = '') {
  oldName.value = ruleName.value = name
  matching.value = false
  matches.value = []
  const source = name
    ? JSON.parse(JSON.stringify(rules.value[name]))
    : {
        enabled: false,
        affectedFeeds: [],
        mustContain: '',
        mustNotContain: '',
        useRegex: false,
        priority: 0,
        smartFilter: false,
        episodeFilter: '',
        ignoreDays: 0,
        torrentParams: { category: '', tags: [], save_path: '' },
      }
  source.torrentParams = {
    category: source.assignedCategory || '',
    save_path: source.savePath || '',
    tags: [],
    ...source.torrentParams,
  }
  rule.value = source
  mode.value = 'rule'
  initial = draft()
}
async function matchingArticles() {
  try {
    const data = await api.get<Record<string, string[]>>('rss/matchingArticles', { ruleName: oldName.value })
    matches.value = Object.values(data).flat()
    matching.value = true
  } catch (e) {
    report(e)
  }
}
async function saveRule() {
  const name = ruleName.value.trim()
  if (!name) return
  if (name !== oldName.value && Object.hasOwn(rules.value, name)) {
    ui.error = '同名规则已存在'
    return
  }
  if (rule.value.enabled && !(await ask('启用规则可能会自动添加匹配的任务。请确认订阅范围和匹配条件。'))) return
  const ok = await run(
    async () => {
      if (oldName.value && name !== oldName.value) {
        await api.post('rss/renameRule', { ruleName: oldName.value, newRuleName: name })
        oldName.value = name
      }
      const def = JSON.parse(JSON.stringify(rule.value))
      if (def.torrentParams.save_path) def.torrentParams.use_auto_tmm = false
      await api.post('rss/setRule', { ruleName: name, ruleDef: JSON.stringify(def) })
    },
    '规则已保存',
    false,
    false,
  )
  if (ok) {
    back()
    await reload()
  }
}
async function removeRule() {
  if (!(await ask('删除当前自动下载规则？', true))) return
  if (await run(() => api.post('rss/removeRule', { ruleName: oldName.value }), '规则已移除', false, false)) {
    back()
    await reload()
  }
}
onMounted(reload)
</script>
<template>
  <div class="toolbar" v-if="mode === 'feeds' || mode === 'rules' || mode === 'articles'">
    <template v-if="mode === 'feeds' || mode === 'rules'">
      <div class="segment grow">
        <button :aria-pressed="mode === 'feeds'" @click="mode = 'feeds'">订阅</button
        ><button :aria-pressed="mode === 'rules'" @click="mode = 'rules'">自动下载规则</button>
      </div>
      <button class="iconbtn" aria-label="重新载入" @click="reload"><RefreshCw :size="17" /></button>
    </template>
    <template v-else>
      <span class="grow ellipsis">{{ current?.name }}</span>
      <button
        v-if="mode === 'articles' && current"
        class="iconbtn"
        aria-label="编辑订阅"
        @click="edit(current)"
      >
        <Settings :size="17" />
      </button>
    </template>
  </div>
  <template v-if="mode === 'feeds'">
    <div class="panel-main flush" v-shift.in="-1">
      <button class="note full wrap" v-if="!prefs.rss_processing_enabled" @click="open('settings')">
        RSS 处理已关闭，前往 qB 偏好设置启用 <ChevronRight :size="14" />
      </button>
      <div
        class="facet-line"
        v-for="f in feeds"
        :key="f.path"
        :style="{ paddingLeft: Math.min(f.level, 5) * 12 + 'px' }"
      >
        <button class="menu-row" @click="select(f)">
          <component :is="f.folder ? Folder : Rss" :size="16" />
          <span class="grow"
            >{{ f.name
            }}<small v-if="!f.folder" :class="{ danger: f.error }"
              >{{ hostOf(f.url) }}{{ f.error ? ' · 获取失败' : '' }}</small
            ></span
          >
          <small v-if="!f.folder">{{ f.articles.filter((a) => !a.isRead).length }} 未读</small>
          <ChevronRight :size="15" />
        </button>
        <button class="mini" aria-label="刷新订阅" @click="refreshItem(f.path)">
          <RefreshCw :size="15" />
        </button>
      </div>
      <p class="empty" v-if="!feeds.length">暂无订阅</p>
    </div>
    <div class="panel-actions">
      <button class="primary" @click="edit()"><Plus :size="16" />添加订阅或文件夹</button>
    </div>
  </template>
  <template v-else-if="mode === 'articles'">
    <div class="panel-main flush">
      <div class="flex">
        <input type="search" v-model="filter" class="control" placeholder="查找文章" />
        <button class="text-link" @click="read()">全部已读</button>
      </div>
      <div class="menu-row" v-for="a in articles.slice(0, limit)" :key="a.id">
        <span class="grow" :class="{ sub: a.isRead }"
          >{{ a.title }}<small>{{ a.date }} {{ a.author }}</small></span
        >
        <button class="iconbtn sub" aria-label="标为已读" v-if="!a.isRead" @click="read(a.id)">
          <Check :size="17" />
        </button>
        <button
          class="iconbtn accent"
          aria-label="添加此任务"
          :disabled="!a.torrentURL"
          @click="openAdd(a.torrentURL)"
        >
          <Download :size="17" />
        </button>
      </div>
      <button class="text-link full" v-if="articles.length > limit" @click="limit += 100">显示更多</button>
      <p class="empty" v-if="!articles.length">暂无文章</p>
    </div>
  </template>
  <template v-else-if="mode === 'rules'">
    <div class="panel-main flush" v-shift.in="1">
      <button v-if="!prefs.rss_auto_downloading_enabled" class="note full wrap" @click="open('settings')">
        自动下载已关闭，前往 qB 偏好设置启用 <ChevronRight :size="15" />
      </button>
      <button class="menu-row" v-for="(item, name) in rules" :key="name" @click="editRule(String(name))">
        <span class="grow"
          >{{ name
          }}<small
            >{{ item.enabled ? '启用' : '停用' }} · {{ item.affectedFeeds?.length || 0 }} 个订阅</small
          ></span
        ><Pencil :size="15" />
      </button>
    </div>
    <div class="panel-actions">
      <button class="primary" @click="editRule()"><Plus :size="16" />新建规则</button>
    </div>
  </template>
  <form v-else-if="mode === 'rule'" :inert="ui.saving" @submit.prevent="saveRule">
    <div class="panel-main stack">
      <label class="form-field">规则名称<input class="control" v-model="ruleName" required /></label>
      <label class="switch-row">启用规则<input type="checkbox" class="switch" v-model="rule.enabled" /></label>
      <label class="form-field">必须包含<input class="control" v-model="rule.mustContain" /></label>
      <label class="form-field">不能包含<input class="control" v-model="rule.mustNotContain" /></label>
      <div>
        <label class="switch-row"
          >使用正则表达式<input type="checkbox" class="switch" v-model="rule.useRegex"
        /></label>
        <label class="switch-row"
          >智能剧集过滤<input type="checkbox" class="switch" v-model="rule.smartFilter"
        /></label>
      </div>
      <label class="form-field">剧集过滤<input class="control" v-model="rule.episodeFilter" /></label>
      <div class="pair">
        <label class="form-field"
          >忽略天数<input type="number" class="control" min="0" v-model.number="rule.ignoreDays"
        /></label>
        <label class="form-field"
          >优先级<input type="number" class="control" v-model.number="rule.priority"
        /></label>
      </div>
      <div>
        <strong>适用订阅</strong>
        <label class="menu-row" v-for="f in feeds.filter((f) => !f.folder)" :key="f.path">
          <input type="checkbox" v-model="rule.affectedFeeds" :value="f.url" /><span>{{ f.name }}</span>
        </label>
      </div>
      <label class="form-field"
        >分类<Choice
          v-model="rule.torrentParams.category"
          :items="[['', '未分类'], ...namedItems(db.categories.keys())]"
      /></label>
      <TagInput v-model="rule.torrentParams.tags" />
      <PathInput label="保存路径" v-model="rule.torrentParams.save_path" />
      <label class="form-field"
        >添加后<Choice
          v-model="rule.torrentParams.stopped"
          :items="[
            [undefined, '沿用默认'],
            [true, '保持停止'],
            [false, '立即启动'],
          ]"
      /></label>
      <button type="button" v-if="oldName" class="text-link" @click="matchingArticles">
        查看已保存规则的匹配结果
      </button>
      <div class="note" v-if="matching">
        <strong>{{ matches.length }} 篇匹配</strong>
        <p v-for="(v, i) in matches" :key="i">{{ v }}</p>
      </div>
    </div>
    <div class="panel-actions">
      <button type="button" v-if="oldName" class="iconbtn danger" aria-label="删除规则" @click="removeRule">
        <Trash2 :size="16" />
      </button>
      <button class="primary" :disabled="ui.saving || !ruleName.trim()">保存规则</button>
    </div>
  </form>
  <form v-else :inert="ui.saving" @submit.prevent="save">
    <div class="panel-main stack">
      <div class="segment" v-if="mode === 'new'">
        <button type="button" :aria-pressed="kind === 'feed'" @click="kind = 'feed'">订阅源</button
        ><button type="button" :aria-pressed="kind === 'folder'" @click="kind = 'folder'">文件夹</button>
      </div>
      <label class="form-field"
        >名称与层级<input class="control" placeholder="文件夹\订阅名称" v-model="path" required
      /></label>
      <template v-if="kind === 'feed'">
        <label class="form-field"
          >订阅网址<input
            v-model="url"
            type="url"
            autocapitalize="off"
            spellcheck="false"
            class="control"
            required
        /></label>
        <label class="form-field"
          >刷新间隔 · 秒<input
            class="control"
            type="number"
            min="0"
            v-model.number="interval"
            placeholder="留空不修改，0 使用默认值"
        /></label>
      </template>
    </div>
    <div class="panel-actions">
      <button v-if="mode === 'edit'" type="button" class="iconbtn danger" aria-label="移除订阅" @click="remove">
        <Trash2 :size="17" />
      </button>
      <button class="primary" :disabled="ui.saving">保存</button>
    </div>
  </form>
</template>
