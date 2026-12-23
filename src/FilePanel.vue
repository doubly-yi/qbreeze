<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowReactive, watch } from 'vue'
import { ArrowUp, Ellipsis, Folder, ListChecks, Pencil, Search, X } from '@lucide/vue'
import { api, errorText } from './api.ts'
import { bytes, run, ui, ask } from './store.ts'
import { entries, renamePath, type RawFile, type FileItem } from './fileTree.ts'
import { createFileDraft, type FileDraft } from './filePlan.ts'
import { priorityOptions } from './columns.ts'
import { numericItems } from './choice.ts'
import { percent, fraction } from './model.ts'
import { usePoll } from './poll.ts'
import { useSubpage } from './navigation.ts'
import Choice from './Choice.vue'
import LineField from './LineField.vue'

const p = defineProps<{ hash: string; draft?: FileDraft }>()
const emit = defineEmits<{ dirty: [value: boolean] }>()
const local = createFileDraft()
const plan = computed(() => shallowReactive(p.draft ?? local))
const priorities = numericItems(priorityOptions).filter(([value]) => value > 0)
const expanded = ref(''),
  more = ref(false),
  renameError = ref(''),
  saveFailed = ref(false)
const batch = computed(() => plan.value.batch)
const edit = computed(() => plan.value.edit)
const editing = computed(() => {
  if (edit.value) return edit.value.name !== edit.value.initial
  return !!batch.value && (batch.value.selected.size > 0 || batch.value.priority !== 1)
})
const dirty = computed(() => plan.value.pending > 0)
const locked = computed(() => ui.saving || plan.value.conflict)
const total = computed(() => plan.value.summary())
watch(
  () => dirty.value || editing.value,
  (value) => {
    emit('dirty', value)
    if (!value) saveFailed.value = false
  },
  { immediate: true, flush: 'sync' },
)
watch(
  () => edit.value?.name,
  () => (renameError.value = ''),
)
useSubpage(
  () => (edit.value ? '重命名' : batch.value ? '批量设置优先级' : ''),
  async () => {
    const draft = plan.value
    if (editing.value && !(await ask(edit.value ? '放弃本次重命名？' : '放弃本次批量优先级调整？', true)))
      return
    if (draft !== plan.value) return
    draft.edit = undefined
    draft.batch = undefined
  },
  0,
)

// Invalidate outstanding reads when a write starts or the panel changes task.
let revision = 0
const read = (hash: string) => api.get<RawFile[]>('torrents/files', { hash })
const { error, pending, reload } = usePoll(async () => {
  if (ui.saving) return
  const request = revision
  const files = await read(p.hash)
  if (request === revision && !ui.saving) plan.value.update(files)
}, 7000)
onBeforeUnmount(() => revision++)
watch([() => p.hash, () => p.draft], ([hash, draft], [before, previous]) => {
  revision++
  if (hash !== before && draft === previous) {
    Object.assign(plan.value, createFileDraft())
  }
  expanded.value = ''
  more.value = false
  saveFailed.value = false
  renameError.value = ''
  void reload()
})
watch(
  () => ui.saving,
  (saving) => {
    if (!saving && !plan.value.files.length) void reload()
  },
)
watch([() => plan.value.dir, () => plan.value.query], () => {
  more.value = false
  expanded.value = ''
  plan.value.limit = 100
})
watch([plan, () => plan.value.files], ([draft, files], [previous, before]) => {
  const active = batch.value
  if (draft !== previous || !active?.selected.size) return
  const old = new Map(before.map((f) => [f.index, f]))
  active.selected = new Set(
    files
      .filter((f) => {
        const was = old.get(f.index)
        return (
          active.selected.has(f.index) &&
          plan.value.priority(f.index) &&
          was?.name === f.name &&
          was.size === f.size &&
          was.priority === f.priority
        )
      })
      .map((f) => f.index),
  )
})

const items = computed(() => entries(plan.value.files, plan.value.dir, plan.value.query))
function selection(ids: number[], wanted = plan.value.summary(ids).count) {
  const selected = batch.value?.selected
  const target = selected ? ids.filter((id) => plan.value.priority(id)) : ids
  const count = selected ? target.filter((id) => selected.has(id)).length : wanted
  return { target, count, all: !!target.length && count === target.length }
}
const scope = computed(() => selection(items.value.flatMap((f) => f.ids)))
const rows = computed(() =>
  items.value.slice(0, plan.value.limit).map((item) => {
    const status = plan.value.summary(item.ids)
    return {
      item,
      ...selection(item.ids, status.count),
      wanted: status.count,
      priority: status.priority,
      label: priorityOptions[status.priority] ?? '混合',
    }
  }),
)

function choose({ target, all }: ReturnType<typeof selection>) {
  if (locked.value) return
  if (!batch.value) return plan.value.check(target, !all)
  const next = new Set(batch.value.selected)
  for (const id of target) {
    if (all) next.delete(id)
    else next.add(id)
  }
  batch.value.selected = next
}
function browse(f: FileItem) {
  if (f.folder) plan.value.dir = f.path
  else expanded.value = expanded.value === f.path ? '' : f.path
}
function up() {
  plan.value.dir = plan.value.dir.split('/').slice(0, -1).join('/')
  plan.value.query = ''
}
function startBatch() {
  more.value = false
  plan.value.batch = shallowReactive({ selected: new Set<number>(), priority: 1 })
}
function finishBatch(commit: boolean) {
  if (commit && batch.value && !locked.value) plan.value.setPriority(batch.value.selected, batch.value.priority)
  plan.value.batch = undefined
}

async function savePriority() {
  const hash = p.hash,
    draft = plan.value
  if (locked.value || !dirty.value) return
  const skipped = draft.groups().find((group) => group.priority === 0)
  if (
    skipped &&
    !(await ask('将 ' + skipped.ids.length + ' 个文件设为不下载？已下载的数据可能会被移动到未选择目录。'))
  )
    return
  if (draft !== plan.value || hash !== p.hash || locked.value) return
  revision++
  saveFailed.value = false
  const verify = () => {
    if (ui.session !== 'ready' || ui.detail !== hash || draft !== plan.value) throw new Error('任务已切换')
  }
  const saved = await run(
    () =>
      draft.apply(
        async () => {
          verify()
          const files = await read(hash)
          verify()
          return files
        },
        async (ids, priority) => {
          verify()
          await api.post('torrents/filePrio', { hash, id: ids.join('|'), priority })
        },
      ),
    '已更新文件选择和优先级',
    false,
    false,
  )
  if (!saved && draft === plan.value && draft.pending) saveFailed.value = true
}

function startRename(item: FileItem) {
  // Keep the original file identities across polling refreshes.
  const ids = new Set(item.ids)
  const source = new Map(plan.value.files.filter((f) => ids.has(f.index)).map((f) => [f.index, f]))
  const initial = item.path.split('/').at(-1) || ''
  plan.value.edit = shallowReactive({ item, source, initial, name: initial })
}

async function rename() {
  if (!edit.value || locked.value) return
  const { item, source } = edit.value
  const hash = p.hash,
    oldPath = item.path
  let newPath: string
  try {
    newPath = renamePath(oldPath, edit.value.name)
  } catch (e) {
    renameError.value = errorText(e)
    return
  }
  if (newPath === oldPath) {
    plan.value.edit = undefined
    return
  }
  renameError.value = ''
  const request = ++revision
  function verifyTask() {
    if (request !== revision || ui.session !== 'ready' || p.hash !== hash || ui.detail !== hash)
      throw new Error('任务已切换')
  }
  function reject(message: string): never {
    renameError.value = message
    throw new Error(message)
  }
  if (
    await run(
      async () => {
        verifyTask()
        const latest = await read(hash)
        verifyTask()
        plan.value.update(latest)
        if (latest.some((f) => f.name === newPath || f.name.startsWith(newPath + '/')))
          reject('同一目录下已存在这个名称，请换一个。')
        const expected = new Map<number, string>()
        for (const f of latest) {
          if (f.name !== oldPath && !f.name.startsWith(oldPath + '/')) continue
          const before = source.get(f.index)
          if (before?.name !== f.name || before.size !== f.size) reject('原始路径已变化，请重新选择。')
          expected.set(f.index, newPath + f.name.slice(oldPath.length))
        }
        if (!expected.size || expected.size !== source.size || source.size !== item.ids.length)
          reject('原始路径已变化，请重新选择。')
        if (plan.value.conflict) reject('文件或优先级已变化，请取消改动后重新选择。')
        await api.post(item.folder ? 'torrents/renameFolder' : 'torrents/renameFile', {
          hash,
          oldPath,
          newPath,
        })
        // qB accepts a rename before libtorrent reports filesystem errors.
        for (const delay of [100, 350, 700, 1300, 1800]) {
          await new Promise((resolve) => setTimeout(resolve, delay))
          verifyTask()
          const list = await read(hash)
          verifyTask()
          plan.value.update(list, expected)
          if (list.filter((f) => expected.get(f.index) === f.name).length === expected.size) return
        }
        renameError.value = '尚未确认重命名。请检查目标名称是否已存在、目录权限和 qB 运行日志。'
        throw new Error('重命名结果待核对')
      },
      '已重命名',
      false,
      false,
    )
  )
    plan.value.edit = undefined
}
</script>
<template>
  <div class="file-panel detail-list">
    <form v-if="edit" class="stack" @submit.prevent="rename">
      <label class="form-field">
        {{ edit.item.folder ? '目录名称' : '文件名称' }}
        <LineField v-model="edit.name" :disabled="ui.saving" required />
      </label>
      <p v-if="renameError || plan.conflict" role="alert" class="alert">
        {{ renameError || '文件已变化，请取消后重新选择' }}
      </p>
      <div class="pair">
        <button type="button" class="outline" :disabled="ui.saving" @click="plan.edit = undefined">取消</button>
        <button class="primary" :disabled="locked">保存</button>
      </div>
    </form>
    <template v-else>
      <div class="flex file-tools">
        <div class="search-box">
          <Search :size="15" />
          <input
            v-model="plan.query"
            placeholder="查找文件"
            aria-label="查找文件"
            type="search"
            autocomplete="off"
            autocapitalize="off"
            enterkeyhint="search"
            @keydown.enter="!$event.isComposing && ($event.target as HTMLInputElement).blur()"
          />
          <button v-if="plan.query" class="iconbtn" aria-label="清空文件搜索" @click="plan.query = ''">
            <X :size="15" />
          </button>
        </div>
        <button class="text-link" @click="choose(scope)" :disabled="locked || !scope.target.length">
          {{ scope.all ? '取消全选' : '全选' }}
        </button>
        <button
          v-if="!batch"
          class="iconbtn"
          aria-label="文件更多操作"
          :aria-expanded="more"
          :disabled="locked"
          @click="more = !more"
        >
          <Ellipsis :size="20" />
        </button>
      </div>
      <button v-if="more" class="menu-row" :disabled="locked || !total.count" @click="startBatch">
        <ListChecks :size="17" />批量设置优先级
      </button>
      <p v-if="batch" class="explain file-hint">只调整已勾选文件的优先级，可跨目录选择。</p>
      <div class="flex file-path" v-if="plan.dir || plan.query.trim()">
        <button v-if="plan.dir" class="text-link" @click="up"><ArrowUp :size="15" />上级</button>
        <span class="grow ellipsis" :title="plan.dir">{{ plan.dir || '全部文件' }}</span>
        <span>{{ plan.query.trim() ? '匹配 ' : '' }}{{ scope.count }} / {{ scope.target.length }}</span>
      </div>
      <p v-if="error" class="alert" role="alert">{{ error }}</p>
      <p v-if="!items.length" class="note">
        {{ pending ? '正在读取…' : plan.query ? '没有匹配文件' : '暂无文件信息' }}
      </p>
      <div v-else>
        <div v-for="row in rows" :key="row.item.path" class="file-entry">
          <div class="flex">
            <label class="file-box">
              <input
                type="checkbox"
                :aria-label="(batch ? '调整 ' : '选择 ') + row.item.name"
                :checked="row.all"
                :indeterminate="row.count > 0 && !row.all"
                :disabled="locked || !row.target.length"
                @change="choose(row)"
              />
            </label>
            <button
              class="file-name grow"
              :class="{ skipped: !row.wanted }"
              :title="row.item.name"
              :aria-expanded="row.item.file ? expanded === row.item.path : undefined"
              @click="browse(row.item)"
            >
              <Folder v-if="row.item.folder" :size="17" />
              <span class="wrap">
                <span :class="{ folder: row.item.folder }">{{ row.item.name }}</span>
                <small>
                  <template v-if="row.item.folder">{{ row.wanted }} / {{ row.item.ids.length }} · </template>
                  {{ bytes(row.item.size) }} · {{ percent(row.item.progress) }}
                </small>
              </span>
            </button>
            <template v-if="!batch">
              <Choice
                class="file-level"
                :aria-label="row.item.name + ' 优先级'"
                :title="row.item.folder ? '仅设置目录内已勾选文件' : '文件优先级'"
                :model-value="locked || row.priority <= 0 ? row.label : row.priority"
                :items="locked || !row.wanted ? [] : priorities"
                @update:model-value="plan.setPriority(row.item.ids, Number($event))"
              />
              <button
                class="iconbtn file-rename"
                aria-label="重命名文件或目录"
                :title="'重命名 ' + row.item.name"
                :disabled="locked"
                @click="startRename(row.item)"
              >
                <Pencil :size="15" />
              </button>
            </template>
            <span v-else class="sub">{{ row.label }}</span>
          </div>
          <div class="note" v-if="row.item.file && expanded === row.item.path">
            文件索引 {{ row.item.file.index }} · 分片 {{ row.item.file.piece_range?.join('–') || '—' }} · 可用性
            {{ fraction(row.item.file.availability ?? -1) }}
          </div>
        </div>
        <button v-if="items.length > plan.limit" class="text-link full" @click="plan.limit += 100">
          显示更多
        </button>
      </div>
      <footer v-if="plan.files.length || dirty" class="file-footer">
        <p v-if="plan.conflict" role="alert">文件或优先级已变化，请取消改动后重新选择。</p>
        <p v-else-if="saveFailed && dirty" role="alert">还有 {{ plan.pending }} 项未确认，请核对后重试。</p>
        <div class="flex" v-if="batch">
          <span class="grow" aria-live="polite">调整 {{ batch.selected.size }} 项</span>
          <Choice class="file-level" aria-label="批量优先级" v-model="batch.priority" :items="priorities" />
          <button class="outline" :disabled="ui.saving" @click="finishBatch(false)">取消</button>
          <button class="primary" :disabled="locked || !batch.selected.size" @click="finishBatch(true)">
            完成
          </button>
        </div>
        <div class="flex" v-else>
          <span class="grow" aria-live="polite">已选 {{ total.count }} 项 · {{ bytes(total.size) }}</span>
          <template v-if="dirty">
            <button class="outline" :disabled="ui.saving" @click="plan.reset()">取消</button>
            <button class="primary" :disabled="locked" @click="savePriority">应用</button>
          </template>
        </div>
      </footer>
    </template>
  </div>
</template>
<style>
.detail-pages > .panel-main:has(> .file-panel) {
  padding: 0;
  scroll-padding-bottom: 70px;
}
.file-panel {
  min-height: 100%;
  display: flex;
  flex-direction: column;
  padding-top: 10px;
  font-variant-numeric: tabular-nums;
}
.file-panel > :not(.file-footer) {
  margin-inline: var(--pad);
}
.file-panel form {
  padding-block: 10px 24px;
}
.file-panel .file-tools {
  gap: 12px;
  margin-right: calc(var(--pad) - 10px);
  margin-bottom: 4px;
}
.file-tools .text-link {
  min-height: 44px;
  min-width: 40px;
}
.file-tools .iconbtn {
  margin-left: -8px;
}
.file-hint {
  margin-block: 6px;
}
.file-path {
  min-height: 38px;
  font-size: 12px;
  color: var(--sub);
}
.file-entry {
  border-bottom: 1px solid var(--line);
}
.file-entry:last-child {
  border-bottom: 0;
}
.file-entry .flex {
  gap: 2px;
  min-height: 60px;
}
.file-box {
  display: grid;
  flex: none;
  place-items: center;
  width: 40px;
  min-height: 48px;
  margin-left: -10px;
  cursor: pointer;
}
.file-box input[type='checkbox'] {
  width: 18px;
  height: 18px;
}
.file-box:has(:focus-visible) {
  outline: 2px solid var(--accent);
  outline-offset: -6px;
  border-radius: 12px;
}
.file-name {
  justify-content: flex-start;
  text-align: left;
  padding-block: 9px;
  font-size: 14px;
  line-height: 1.45;
}
.file-name .folder {
  font-weight: 590;
}
.file-name[aria-expanded='false'] .wrap > span {
  display: -webkit-box;
  overflow: hidden;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.file-name > svg,
.file-name.skipped,
.file-entry .file-rename {
  color: var(--sub);
}
.file-name small {
  display: block;
  margin-top: 3px;
  color: var(--sub);
  font-size: 12px;
}
.file-entry .file-rename {
  width: 40px;
}
.file-panel button.control.choice-button.file-level {
  flex: none;
  width: auto;
  min-width: 58px;
  min-height: 44px;
  justify-content: flex-end;
  gap: 3px;
  padding: 4px;
  border: 0;
  color: var(--sub);
  background: transparent;
  font-size: 13px;
}
.file-panel button.file-level:disabled {
  opacity: 1;
  color: var(--quiet);
}
.file-level:disabled svg {
  display: none;
}
.file-footer {
  position: sticky;
  bottom: 0;
  margin-top: auto;
  padding: 9px var(--pad);
  border-top: 1px solid var(--line);
  background: var(--paper);
  color: var(--body);
  font-size: 13px;
}
.file-footer .flex {
  min-height: 42px;
  gap: 8px;
}
.file-footer .outline,
.file-footer .primary {
  padding-inline: clamp(10px, 3vw, 16px);
  font-weight: 520;
}
.file-footer [role='alert'] {
  color: var(--danger);
  margin-bottom: 6px;
}
@media (hover: hover) {
  .file-panel button.file-level:hover {
    color: var(--accent);
    background: var(--muted);
  }
}
</style>
