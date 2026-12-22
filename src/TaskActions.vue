<script setup lang="ts">
import { computed, ref, reactive } from 'vue'
import {
  Pencil,
  Folder,
  Tags,
  Play,
  Pause,
  Gauge,
  RefreshCw,
  Globe,
  FileSearch,
  ArrowUpToLine,
  ArrowDownToLine,
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Trash2,
  ListOrdered,
  MessageSquare,
  Copy,
  Download,
  SlidersHorizontal,
  FastForward,
} from '@lucide/vue'
import { ui, target, prefs, command, run, open, db, ask, toast, closePanel, report } from './store.ts'
import { api, hashes, lines } from './api.ts'
import { hostOf } from './model.ts'
import { copyText } from './clipboard.ts'
import { shareActions } from './columns.ts'
import { shareRemovalNotice } from './settings.ts'
import TagInput from './TagInput.vue'
import PathInput from './PathInput.vue'

const prefsQueue = computed(() => !!(db.value.server.queueing ?? prefs.value.queueing_enabled))
const ids = [...ui.actionIds],
  single = ids.length === 1
const t = target.value[0]
const valid = computed(() => ids.length > 0 && target.value.length === ids.length)
const isComment = ui.command === 'comment'
const name = ref(isComment ? t?.comment || '' : t?.name || '')
const category = ref<string | null>(null)
const mode = ref('addTags'),
  tags = ref<string[]>([])
const path = ref(single ? t?.save_path || '' : ''),
  locationType = ref('setLocation')
const trackerMode = ref('addTrackers'),
  urls = ref('')
const activeForce = computed(() => target.value.every((row) => row.force_start))
const speedVal = (n: number) => (single ? Math.max(0, n || 0) / 1024 : '')
const speedForm = reactive({ dl: speedVal(t?.dl_limit), up: speedVal(t?.up_limit) })
const initialSpeed = { ...speedForm }
const share = reactive({
  ratioLimit: single ? (t?.ratio_limit ?? -2) : -2,
  seedingTimeLimit: single ? (t?.seeding_time_limit ?? -2) : -2,
  inactiveSeedingTimeLimit: single ? (t?.inactive_seeding_time_limit ?? -2) : -2,
  shareLimitAction: single ? t?.share_limit_action || 'Default' : 'Default',
})
const initialShare = JSON.stringify(share)
const applyShare = ref(single)
const canLimit = computed(
  () =>
    initialSpeed.dl !== speedForm.dl ||
    initialSpeed.up !== speedForm.up ||
    (applyShare.value && (!single || initialShare !== JSON.stringify(share))),
)
const switches = [
  { key: 'auto_tmm', label: '自动管理种子', action: 'setAutoManagement' },
  { key: 'force_start', label: '强制启动', action: 'setForceStart' },
  { key: 'super_seeding', label: '超级做种', action: 'setSuperSeeding' },
  { key: 'seq_dl', label: '顺序下载', action: 'toggleSequentialDownload' },
  { key: 'f_l_piece_prio', label: '首尾块优先', action: 'toggleFirstLastPiecePrio' },
] as const
const queue = [
  ['topPrio', '移到队首', ArrowUpToLine],
  ['increasePrio', '上移', ArrowUp],
  ['decreasePrio', '下移', ArrowDown],
  ['bottomPrio', '移到队尾', ArrowDownToLine],
] as const
function allEnabled(key: string) {
  return target.value.every((row) => !!row[key])
}
function hasEnabled(key: string) {
  return target.value.some((row) => !!row[key])
}
async function toggle(item: (typeof switches)[number]) {
  const on = !allEnabled(item.key)
  if (item.key === 'auto_tmm' && !(await ask('更改自动管理可能会按分类规则移动内容。确定继续？'))) return
  if (item.action.startsWith('toggle')) {
    const changed = target.value.filter((t) => !!t[item.key] !== on).map((t) => t.hash)
    if (changed.length) await command(item.action, changed, {}, '已提交选项更改', false)
  } else {
    await command(
      item.action,
      ids,
      item.key === 'auto_tmm' ? { enable: on } : { value: on },
      '已更新选项',
      false,
    )
  }
}
async function recheck() {
  if (await ask(`重新校验 ${ids.length} 项任务？校验期间传输会暂停，并产生磁盘读取。`))
    await command('recheck', ids)
}
async function organize() {
  if (mode.value === 'setTags' && !(await ask(`将这 ${ids.length} 项任务原有的全部标签替换为所选内容？`)))
    return
  if (
    category.value !== null &&
    target.value.some((row) => row.auto_tmm) &&
    !(await ask('部分任务已启用自动管理。更改分类可能会移动文件，继续吗？'))
  )
    return
  await run(async () => {
    const h = hashes(ids)
    if (category.value !== null) await api.post('torrents/setCategory', { hashes: h, category: category.value })
    if (tags.value.length || mode.value === 'setTags')
      await api.post('torrents/' + mode.value, { hashes: h, tags: tags.value.join(',') })
  }, '已更新分类与标签')
}
async function rename() {
  if (isComment) await command('setComment', ids, { comment: name.value }, '已更新注释')
  else if (name.value.trim())
    await run(() => api.post('torrents/rename', { hash: ids[0], name: name.value.trim() }), '已提交重命名')
}
async function move() {
  const v = path.value.trim()
  const destination = v || (single ? '当前任务的保存目录 ' + t.save_path : '各任务的保存目录')
  if (
    !(await ask(
      `将 ${ids.length} 项任务的${locationType.value === 'setDownloadPath' ? '未完成下载路径' : '保存路径'}改为\n${destination}\n这可能会移动硬盘文件，确定继续？`,
    ))
  )
    return
  if (locationType.value === 'setLocation') await command('setLocation', ids, { location: v }, '已提交移动请求')
  else
    await run(() => api.post('torrents/' + locationType.value, { id: hashes(ids), path: v }), '已提交路径更新')
}
async function applyLimits() {
  const changeShare = applyShare.value && (!single || JSON.stringify(share) !== initialShare)
  const proposed = { ...share }
  if (changeShare) {
    let action: string | number = proposed.shareLimitAction
    if (action === 'Default') {
      try {
        const latest = await api.get('app/preferences')
        if (ui.panel !== 'limits' || !valid.value) return
        action = latest.max_ratio_act
      } catch (e) {
        report(e)
        return
      }
    }
    const notice = shareRemovalNotice(action)
    if (
      notice &&
      !(await ask(
        (proposed.shareLimitAction === 'Default' ? '当前沿用全局动作。' : '') +
          notice +
          `确认应用到 ${ids.length} 个任务？`,
        true,
      ))
    )
      return
    if (!valid.value || ui.panel !== 'limits') return
  }
  await run(async () => {
    const h = hashes(ids)
    for (const key of ['dl', 'up'] as const) {
      if (speedForm[key] !== '' && speedForm[key] !== initialSpeed[key]) {
        const limit = Math.round(Number(speedForm[key]) * 1024)
        await api.post(key === 'dl' ? 'torrents/setDownloadLimit' : 'torrents/setUploadLimit', {
          hashes: h,
          limit,
        })
        const actual = await api.post(key === 'dl' ? 'torrents/downloadLimit' : 'torrents/uploadLimit', {
          hashes: h,
        })
        if (ids.some((id) => Math.max(0, Number(actual[id])) !== limit))
          throw new Error('部分任务限速未生效，请核对当前值')
      }
    }
    if (changeShare) await api.post('torrents/setShareLimits', { hashes: h, ...proposed })
  }, '已更新限制')
}
async function trackers() {
  const value = lines(urls.value)
  if (!value.length || !value.every((v) => hostOf(v))) {
    ui.error = '请输入有效 Tracker 地址'
    return
  }
  const remove = trackerMode.value === 'removeTrackers'
  if (
    !(await ask(
      `为 ${ids.length} 项任务${remove ? '移除' : '添加'} ${value.length} 个 Tracker 地址？请遵守站点的隐私规则。`,
      remove,
    ))
  )
    return
  await run(() =>
    api.post('torrents/' + trackerMode.value, {
      hash: hashes(ids),
      urls: remove ? value.join('|') : urls.value.trim(),
    }),
  )
}
async function copy(type: 'hash' | 'magnet_uri') {
  const values = target.value.map((row) => row[type]).filter(Boolean)
  if (!values.length) {
    ui.error = '无可复制内容'
    return
  }
  if (await copyText(values.join('\n'))) {
    closePanel()
    toast(`已复制 ${values.length} 项`)
  } else ui.error = '当前浏览器无法写入剪贴板，请在详情页打开完整信息复制'
}
async function download() {
  try {
    await api.download('torrents/export', { hash: t.hash }, t.name + '.torrent')
  } catch (e) {
    report(e)
  }
}
</script>
<template>
  <div v-if="!valid" class="panel-main"><p class="alert">任务已变化，请重新选择。</p></div>
  <template v-else-if="ui.panel === 'actions'">
    <div class="panel-main">
      <div class="ellipsis sub">{{ single ? t.name : '已选 ' + ids.length + ' 项任务' }}</div>
      <div class="action-grid">
        <button class="soft" @click="command('start', ids)"><Play :size="16" />启动</button>
        <button class="soft" @click="command('stop', ids)"><Pause :size="16" />停止</button>
        <button class="soft" @click="command('setForceStart', ids, { value: !activeForce })">
          <FastForward :size="16" />{{ activeForce ? '取消强制' : '强制启动' }}
        </button>
      </div>
      <button v-if="single" class="menu-row" @click="open('rename')">
        <Pencil :size="17" />重命名<span class="grow" /><ChevronRight :size="15" />
      </button>
      <button class="menu-row" @click="open('organize')">
        <Tags :size="17" />分类与标签<span class="grow" /><ChevronRight :size="15" />
      </button>
      <button class="menu-row" @click="open('location')">
        <Folder :size="17" />修改路径<span class="grow" /><ChevronRight :size="15" />
      </button>
      <button class="menu-row" @click="open('limits')">
        <Gauge :size="17" />速度与分享限制<span class="grow" /><ChevronRight :size="15" />
      </button>
      <button class="menu-row" @click="open('taskOptions')">
        <SlidersHorizontal :size="17" />任务选项<span class="grow" /><ChevronRight :size="15" />
      </button>
      <button class="menu-row" @click="open('trackers')">
        <Globe :size="17" />管理 Tracker<span class="grow" /><ChevronRight :size="15" />
      </button>
      <button class="menu-row" @click="open('rename', ids, 'comment')">
        <MessageSquare :size="17" />编辑注释<span class="grow" /><ChevronRight :size="15" />
      </button>
      <div class="section-label"><ListOrdered :size="15" />队列优先级</div>
      <div class="queue-grid">
        <button
          class="chip"
          v-for="[key, label, icon] in queue"
          :key="key"
          :disabled="!prefsQueue"
          @click="command(key, ids)"
        >
          <component :is="icon" :size="14" />{{ label }}
        </button>
      </div>
      <p class="explain" v-if="!prefsQueue">qB 未开启队列管理</p>
      <button class="menu-row" @click="command('reannounce', ids)"><RefreshCw :size="17" />重新汇报</button>
      <button class="menu-row" @click="recheck"><FileSearch :size="17" />强制重新校验</button>
      <button class="menu-row" @click="copy('hash')"><Copy :size="17" />复制哈希</button>
      <button class="menu-row" @click="copy('magnet_uri')"><Copy :size="17" />复制磁力链接</button>
      <button class="menu-row" v-if="single" @click="download"><Download :size="17" />导出种子</button>
      <button class="menu-row danger" @click="open('delete')"><Trash2 :size="17" />删除任务</button>
    </div>
  </template>
  <template v-else-if="ui.panel === 'taskOptions'">
    <div class="panel-main">
      <label v-for="s in switches" :key="s.key" class="switch-row">
        <span>{{ s.label }}<small v-if="hasEnabled(s.key) && !allEnabled(s.key)">部分任务已开启</small></span>
        <input
          type="checkbox"
          class="switch"
          :checked="allEnabled(s.key)"
          :disabled="ui.saving"
          @click.prevent="toggle(s)"
        />
      </label>
      <p class="note">更改会立即应用到 {{ ids.length }} 项任务。</p>
    </div>
  </template>
  <form v-else-if="ui.panel === 'organize'" @submit.prevent="organize">
    <div class="panel-main stack">
      <p class="explain wrap">{{ single ? t.name : '已选 ' + ids.length + ' 项任务' }}</p>
      <label class="form-field"
        >分类
        <select class="control" v-model="category">
          <option :value="null">保持原分类{{ single ? ' · ' + (t.category || '未分类') : '' }}</option>
          <option value="">移除分类</option>
          <option v-for="c in db.categories.keys()" :key="c" :value="c">{{ c }}</option>
        </select>
      </label>
      <div v-if="single && t.labels.length" class="explain">当前标签 · {{ t.labels.join('，') }}</div>
      <div class="segment">
        <button
          type="button"
          v-for="(v, k) in { addTags: '添加标签', removeTags: '移除标签', setTags: '替换全部' }"
          :key="k"
          :aria-pressed="mode === k"
          @click="
            () => {
              mode = k
              tags = []
            }
          "
        >
          {{ v }}
        </button>
      </div>
      <TagInput v-model="tags" :existing-only="mode === 'removeTags'" />
      <p class="alert" v-if="mode === 'setTags'">替换会覆盖原有标签。留空将清除全部标签。</p>
    </div>
    <div class="panel-actions">
      <button type="button" class="outline" @click="closePanel">取消</button>
      <button
        class="primary"
        :disabled="ui.saving || (category === null && !tags.length && mode !== 'setTags')"
      >
        应用
      </button>
    </div>
  </form>
  <form v-else-if="ui.panel === 'rename'" @submit.prevent="rename">
    <div class="panel-main">
      <label v-if="isComment" class="form-field"
        >任务注释<textarea class="control" v-model="name" rows="6" />
      </label>
      <label v-else class="form-field">任务名称<input class="control" v-model="name" required /></label>
    </div>
    <div class="panel-actions"><button class="primary" :disabled="ui.saving">保存</button></div>
  </form>
  <form v-else-if="ui.panel === 'location'" @submit.prevent="move">
    <div class="panel-main stack">
      <label class="form-field"
        >路径类型<select
          class="control"
          v-model="locationType"
          @change="
            path = single ? (locationType === 'setDownloadPath' ? t.download_path : t.save_path) || '' : ''
          "
        >
          <option value="setLocation">移动内容并设置位置</option>
          <option value="setSavePath">更改保存路径</option>
          <option value="setDownloadPath">更改未完成下载路径</option>
        </select></label
      >
      <PathInput
        label="目标目录"
        v-model="path"
        :placeholder="locationType === 'setDownloadPath' ? '留空使用任务的保存目录' : undefined"
      />
      <p v-if="hasEnabled('auto_tmm')" class="alert">
        包含自动管理的任务。请先在任务选项里改为手动管理，再更改路径。
      </p>
    </div>
    <div class="panel-actions">
      <button
        class="primary"
        :disabled="ui.saving || hasEnabled('auto_tmm') || (!path.trim() && locationType !== 'setDownloadPath')"
      >
        应用
      </button>
    </div>
  </form>
  <form v-else-if="ui.panel === 'limits'" @submit.prevent="applyLimits">
    <div class="panel-main stack">
      <p class="note">
        限速填 0 表示不限。{{ single ? '' : '留空保持现状。' }}本次修改作用于 {{ ids.length }} 项任务。
      </p>
      <div class="pair">
        <label class="form-field"
          >下载限速 KiB/s<input type="number" min="0" step="any" class="control" v-model.number="speedForm.dl"
        /></label>
        <label class="form-field"
          >上传限速 KiB/s<input type="number" min="0" step="any" class="control" v-model.number="speedForm.up"
        /></label>
      </div>
      <label v-if="!single" class="switch-row"
        >统一修改分享限制<input type="checkbox" class="switch" v-model="applyShare"
      /></label>
      <template v-if="applyShare">
        <p class="explain">分享限制填 −2 沿用全局，−1 不限。时间以分钟计。</p>
        <label class="form-field"
          >分享率上限<input
            class="control"
            type="number"
            min="-2"
            step="any"
            required
            v-model.number="share.ratioLimit"
        /></label>
        <div class="pair">
          <label class="form-field"
            >做种时长上限<input
              class="control"
              type="number"
              min="-2"
              required
              v-model.number="share.seedingTimeLimit"
          /></label>
          <label class="form-field"
            >非活跃时长上限<input
              class="control"
              type="number"
              min="-2"
              required
              v-model.number="share.inactiveSeedingTimeLimit"
          /></label>
        </div>
        <label class="form-field"
          >达限后动作<select class="control" v-model="share.shareLimitAction">
            <option v-for="(v, k) in shareActions" :key="k" :value="k">{{ v }}</option>
          </select></label
        >
      </template>
    </div>
    <div class="panel-actions"><button class="primary" :disabled="!canLimit || ui.saving">应用</button></div>
  </form>
  <form v-else @submit.prevent="trackers">
    <div class="panel-main stack">
      <div class="segment">
        <button
          type="button"
          v-for="(v, k) in { addTrackers: '添加地址', removeTrackers: '移除地址' }"
          :key="k"
          :aria-pressed="trackerMode === k"
          @click="trackerMode = k"
        >
          {{ v }}
        </button>
      </div>
      <label class="form-field"
        >Tracker 地址<textarea
          class="control"
          v-model="urls"
          rows="6"
          placeholder="每行一个地址"
          autocapitalize="off"
          spellcheck="false"
          required
        />
      </label>
      <p class="note">将应用到 {{ ids.length }} 项任务，请勿跨站混用私人 Tracker。</p>
    </div>
    <div class="panel-actions"><button class="primary" :disabled="!urls.trim() || ui.saving">应用</button></div>
  </form>
</template>
<style>
.action-grid,
.queue-grid {
  display: grid;
  gap: 7px;
  grid-template-columns: repeat(3, 1fr);
  margin: 16px 0 6px;
}
.action-grid .soft {
  font-size: 13px;
  padding-inline: 5px;
}
.queue-grid {
  grid-template-columns: repeat(4, 1fr);
  margin-top: 9px;
}
.queue-grid .chip {
  padding-inline: 3px;
  font-size: 12px;
  flex-direction: column;
  padding-block: 8px;
}
</style>
