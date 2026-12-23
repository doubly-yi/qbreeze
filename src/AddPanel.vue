<script setup lang="ts">
import Choice from './Choice.vue'
import { choices } from './settings.ts'
import { namedItems, numericItems } from './choice.ts'
import { computed, reactive, ref, shallowRef, watch, onUnmounted } from 'vue'
import { FileUp, X, Download, LoaderCircle, Clipboard } from '@lucide/vue'
import { api, lines, type Params, errorText } from './api.ts'
import { priorityOptions } from './columns.ts'
import { ui, db, prefs, bytes, toast, report, run, closePanel, protectChanges } from './store.ts'
import PathInput from './PathInput.vue'
import TagInput from './TagInput.vue'
const urls = ref(ui.addUrl),
  files = ref<File[]>([...ui.addFiles]),
  tags = ref<string[]>([])
const form = reactive({
  category: '',
  savepath: '',
  downloadPath: '',
  rename: '',
  useDownloadPath: !!prefs.value.temp_path_enabled,
  autoTMM: !!prefs.value.auto_tmm_enabled,
  start: !prefs.value.add_stopped_enabled,
  forced: false,
  sequentialDownload: false,
  firstLastPiecePrio: false,
  skip_checking: false,
  addToTopOfQueue: !!prefs.value.add_to_top_of_queue,
  contentLayout: prefs.value.torrent_content_layout || 'Original',
  stopCondition: prefs.value.torrent_stop_condition || 'None',
  upLimit: 0,
  dlLimit: 0,
  ratioLimit: -2,
  seedingTimeLimit: -2,
  inactiveSeedingTimeLimit: -2,
})
const fileInput = ref<HTMLInputElement>()
const originalForm = JSON.stringify(form)
protectChanges(
  () =>
    !result.value &&
    (!!urls.value.trim() ||
      files.value.length > 0 ||
      tags.value.length > 0 ||
      JSON.stringify(form) !== originalForm),
)
const count = computed(() => lines(urls.value).length + files.value.length)
const canPaste = !!navigator.clipboard?.readText
const defaults = computed(() => db.value.categories.get(form.category)?.savePath || prefs.value.save_path)
const name = computed(() => meta.value?.info?.name || '')
type Metadata = {
  hash: string
  infohash_v2?: string
  infohash_v1?: string
  info: { length: number; name: string; files: { path: string; length: number }[] }
}
const loading = ref(false),
  submitting = ref(false),
  meta = shallowRef<Metadata | null>(null),
  priorities = ref<number[]>([]),
  wanted = ref<boolean[]>([])
const chosen = computed(() => {
  const files = meta.value?.info.files ?? []
  let count = 0,
    size = 0
  for (const [index, file] of files.entries()) {
    if (!wanted.value[index]) continue
    count++
    size += file.length
  }
  return { count, size }
})
const previewError = ref(''),
  showAll = ref(false),
  result = ref('')
let previewToken = 0
function reset() {
  previewToken++
  loading.value = false
  previewError.value = ''
  meta.value = null
  priorities.value = []
  wanted.value = []
  showAll.value = false
}
watch([urls, files], reset, { deep: true })
onUnmounted(reset)
function pick(event: Event) {
  const el = event.target as HTMLInputElement
  files.value.push(...Array.from(el.files ?? []))
  el.value = ''
}
async function paste() {
  try {
    urls.value = lines(urls.value + '\n' + (await navigator.clipboard.readText())).join('\n')
  } catch {
    toast('请在输入框中长按粘贴')
  }
}
async function preview() {
  reset()
  const token = previewToken
  loading.value = true
  try {
    let data
    if (files.value.length) {
      const fd = new FormData()
      fd.append('torrents', files.value[0])
      data = (await api.post('torrents/parseMetadata', fd))[0]
    } else {
      for (let i = 0; i < 30 && token === previewToken; i++) {
        data = await api.post('torrents/fetchMetadata', {
          source: urls.value.trim(),
          downloader: ui.downloader || undefined,
        })
        if (data?.info?.files) break
        await new Promise((resolve) => setTimeout(resolve, 1500))
      }
    }
    if (token !== previewToken) return
    if (!data?.info?.files) throw new Error('尚未取得元数据，可以稍后重试或直接添加')
    meta.value = data
    priorities.value = data.info.files.map(() => 1)
    wanted.value = data.info.files.map(() => true)
  } catch (e) {
    if (token === previewToken) previewError.value = errorText(e)
  } finally {
    if (token === previewToken) loading.value = false
  }
}
const source = computed(() =>
  files.value.length
    ? meta.value?.infohash_v2 || meta.value?.infohash_v1 || meta.value?.hash || ''
    : urls.value.trim(),
)
async function saveMeta() {
  try {
    await api.download('torrents/saveMetadata', { source: source.value }, name.value + '.torrent', 'POST')
  } catch (e) {
    report(e)
  }
}
async function add() {
  if (ui.saving || loading.value || !count.value || result.value || (meta.value && !chosen.value.count)) return
  const params: Params = {
    category: form.category || undefined,
    tags: tags.value.join(',') || undefined,
    autoTMM: form.autoTMM,
    savepath: form.autoTMM ? undefined : form.savepath.trim() || undefined,
    useDownloadPath: form.autoTMM ? undefined : form.useDownloadPath,
    downloadPath: !form.autoTMM && form.useDownloadPath ? form.downloadPath.trim() || undefined : undefined,
    stopped: !form.start,
    forced: form.start && form.forced,
    rename: count.value === 1 ? form.rename || undefined : undefined,
    skip_checking: form.skip_checking,
    sequentialDownload: form.sequentialDownload,
    firstLastPiecePrio: form.firstLastPiecePrio,
    contentLayout: form.contentLayout,
    stopCondition: form.stopCondition,
    addToTopOfQueue: form.addToTopOfQueue,
    dlLimit: form.dlLimit > 0 ? Math.round(form.dlLimit * 1024) : undefined,
    upLimit: form.upLimit > 0 ? Math.round(form.upLimit * 1024) : undefined,
    ratioLimit: form.ratioLimit,
    seedingTimeLimit: form.seedingTimeLimit,
    inactiveSeedingTimeLimit: form.inactiveSeedingTimeLimit,
    downloader: ui.downloader || undefined,
  }
  const parsed = meta.value
    ? { source: source.value, priorities: priorities.value.map((value, i) => (wanted.value[i] ? value : 0)) }
    : undefined
  let notice = '',
    id = ''
  submitting.value = true
  const success = await run(
    async () => {
      const r = await api.add({ urls: urls.value, files: files.value, options: params, parsed })
      const message =
        r.added === null
          ? '已提交添加请求'
          : `已添加 ${r.added} 项` + (r.pending ? `，${r.pending} 项等待处理` : '')
      if (r.failed) result.value = message + `，${r.failed} 项未添加。请先核对任务列表，避免重复添加。`
      else {
        notice = message
        if (r.ids.length === 1 && !r.pending) id = r.ids[0]
      }
    },
    '',
    false,
    false,
  )
  submitting.value = false
  if (success && !result.value && ui.panel === 'add') {
    closePanel(true)
    toast(notice, ui.panel ? '' : id)
  }
}
const filePriorities = numericItems(priorityOptions).filter(([k]) => k > 0)
</script>
<template>
  <form @submit.prevent="add">
    <div class="panel-main stack" :inert="submitting">
      <div class="form-field">
        <div class="flex">
          <label for="qb-urls">下载链接</label><span class="grow" />
          <button v-if="canPaste" type="button" class="text-link" style="min-height: 22px" @click="paste">
            <Clipboard :size="14" />粘贴
          </button>
        </div>
        <textarea
          class="control"
          id="qb-urls"
          v-model="urls"
          rows="2"
          placeholder="磁力链接、网址或哈希，每行一个"
          spellcheck="false"
          autocapitalize="off"
        />
      </div>
      <input
        hidden
        type="file"
        ref="fileInput"
        multiple
        accept=".torrent,application/x-bittorrent"
        @change="pick"
      />
      <button type="button" class="outline" @click="fileInput?.click()">
        <FileUp :size="18" />选择种子文件
      </button>
      <div v-if="files.length">
        <div class="flex" v-for="(file, i) of files" :key="i">
          <span class="grow ellipsis">{{ file.name }}</span><span class="sub">{{ bytes(file.size) }}</span>
          <button type="button" class="mini" :aria-label="'移除 ' + file.name" @click="files.splice(i, 1)">
            <X :size="16" />
          </button>
        </div>
      </div>
      <div v-if="count === 1" class="stack">
        <button type="button" class="text-link" v-if="!meta" @click="loading ? reset() : preview()">
          <LoaderCircle :size="15" v-if="loading" />{{ loading ? '正在获取，点此取消' : '预览并选择文件' }}
        </button>
        <p v-if="previewError" class="alert">{{ previewError }}</p>
        <template v-if="meta">
          <div class="flex">
            <strong class="wrap grow">{{ name }}</strong><button
              class="mini"
              type="button"
              aria-label="导出元数据"
              @click="saveMeta"
            >
              <Download :size="17" />
            </button>
          </div>
          <p v-if="db.torrents.has(meta.hash)" class="alert">已有相同哈希的任务。</p>
          <div class="flex explain preview-count">
            <span class="grow" aria-live="polite"
              >已选 {{ chosen.count }} / {{ meta.info.files.length }} 项 · {{ bytes(chosen.size) }}</span
            >
            <button class="text-link" type="button" @click="wanted.fill(true)">全选</button>
            <button class="text-link" type="button" @click="wanted.fill(false)">全不选</button>
          </div>
          <div class="metadata-files">
            <div class="flex" v-for="(f, i) in meta.info.files.slice(0, showAll ? undefined : 100)" :key="i">
              <label class="preview-name grow">
                <input type="checkbox" v-model="wanted[i]" :aria-label="'选择 ' + f.path" />
                <span class="grow wrap"
                  >{{ f.path }}<small class="sub">{{ bytes(f.length) }}</small></span
                >
              </label>
              <Choice
                v-if="wanted[i]"
                v-model="priorities[i]"
                class="preview-priority"
                :aria-label="f.path + ' 优先级'"
                :items="filePriorities"
              />
              <span v-else class="sub preview-priority">不下载</span>
            </div>
            <button
              type="button"
              class="text-link full"
              v-if="!showAll && meta.info.files.length > 100"
              @click="showAll = true"
            >
              展开剩余文件
            </button>
          </div>
        </template>
      </div>
      <label class="form-field"
        >分类
        <Choice v-model="form.category" :items="[['', '未分类'], ...namedItems(db.categories.keys())]" />
      </label>
      <TagInput v-model="tags" />
      <PathInput
        label="保存路径"
        v-model="form.savepath"
        :placeholder="form.autoTMM ? '根据分类自动决定' : defaults"
        :disabled="form.autoTMM"
      />
      <div>
        <label class="switch-row"
          >自动管理种子<input type="checkbox" class="switch" v-model="form.autoTMM"
        /></label>
        <label class="switch-row">立即启动<input type="checkbox" class="switch" v-model="form.start" /></label>
      </div>
      <details>
        <summary>更多选项</summary>
        <div class="stack">
          <label class="form-field" v-if="count <= 1"
            >任务名称<input class="control" v-model="form.rename" :placeholder="name || '使用原始名称'"
          /></label>
          <div v-if="!form.autoTMM">
            <label class="switch-row"
              >单独指定未完成目录<input type="checkbox" class="switch" v-model="form.useDownloadPath"
            /></label>
            <PathInput
              v-if="form.useDownloadPath"
              v-model="form.downloadPath"
              label="下载路径"
              :placeholder="prefs.temp_path"
            />
          </div>
          <label class="form-field"
            >内容布局<Choice
              v-model="form.contentLayout"
              :items="Object.entries(choices.torrent_content_layout)"
          /></label>
          <label class="form-field"
            >停止条件<Choice
              v-model="form.stopCondition"
              :items="Object.entries(choices.torrent_stop_condition)"
          /></label>
          <div>
            <label class="switch-row"
              >添加到队首<input type="checkbox" class="switch" v-model="form.addToTopOfQueue"
            /></label>
            <label class="switch-row" v-if="form.start"
              >强制启动<input type="checkbox" class="switch" v-model="form.forced"
            /></label>
            <label class="switch-row"
              >顺序下载<input type="checkbox" class="switch" v-model="form.sequentialDownload"
            /></label>
            <label class="switch-row"
              >首尾块优先<input type="checkbox" class="switch" v-model="form.firstLastPiecePrio"
            /></label>
            <label class="switch-row"
              >跳过哈希校验<input type="checkbox" class="switch" v-model="form.skip_checking"
            /></label>
          </div>
          <div class="pair">
            <label class="form-field"
              >下载限速 KiB/s<input class="control" type="number" min="0" v-model.number="form.dlLimit"
            /></label>
            <label class="form-field"
              >上传限速 KiB/s<input class="control" type="number" min="0" v-model.number="form.upLimit"
            /></label>
          </div>
          <p class="explain">限速为 0 表示不限。下列分享规则填 −2 沿用全局，−1 不限。</p>
          <label class="form-field"
            >分享率上限<input
              class="control"
              type="number"
              step="any"
              min="-2"
              v-model.number="form.ratioLimit"
          /></label>
          <div class="pair">
            <label class="form-field"
              >做种分钟<input class="control" type="number" min="-2" v-model.number="form.seedingTimeLimit"
            /></label>
            <label class="form-field"
              >非活跃分钟<input
                class="control"
                type="number"
                min="-2"
                v-model.number="form.inactiveSeedingTimeLimit"
            /></label>
          </div>
        </div>
      </details>
    </div>
    <p v-if="result" class="alert">{{ result }}</p>
    <div class="panel-actions">
      <button type="button" class="outline" :disabled="submitting" @click="closePanel">
        {{ result ? '完成' : '取消' }}
      </button>
      <button
        v-if="!result"
        class="primary"
        :disabled="ui.saving || !count || loading || (!!meta && !chosen.count)"
      >
        {{ submitting ? '正在提交…' : '确认添加' }}
      </button>
    </div>
  </form>
</template>
<style>
.metadata-files {
  max-height: 245px;
  overflow: auto;
  flex: none;
}
.preview-count .text-link {
  min-height: 38px;
}
.preview-name {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  cursor: pointer;
}
.preview-name small {
  display: block;
  font-size: 12px;
}
.metadata-files .preview-priority {
  width: 80px;
  flex: none;
  text-align: center;
}
.metadata-files .flex {
  padding-block: 5px;
  border-bottom: 1px solid var(--line);
  font-size: 13px;
}
</style>
