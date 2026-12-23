<script setup lang="ts">
import Choice from './Choice.vue'
import { numericItems } from './choice.ts'
import { ref, computed, shallowRef, watch } from 'vue'
import { ArrowUp, Folder, File, Pencil, Search, Check } from '@lucide/vue'
import { api, errorText } from './api.ts'
import { bytes, run, ui, ask } from './store.ts'
import { entries, renamePath, type RawFile, type FileItem } from './fileTree.ts'
import { priorityOptions } from './columns.ts'
import { percent, fraction } from './model.ts'
import { usePoll } from './poll.ts'
import { useSubpage } from './navigation.ts'
import LineField from './LineField.vue'
const p = defineProps<{ hash: string }>()
const raw = shallowRef<RawFile[]>([])
const dir = ref(''),
  query = ref(''),
  prio = ref(1),
  selected = ref(new Set<number>()),
  expanded = ref(''),
  limit = ref(100)
const edit = ref<FileItem>(),
  newName = ref(''),
  renameError = ref('')
watch([edit, newName], () => (renameError.value = ''))
useSubpage(
  () => (edit.value ? '重命名' : ''),
  () => {
    edit.value = undefined
  },
  0,
)
const { error, pending, reload } = usePoll(async () => {
  raw.value = await api.get('torrents/files', { hash: p.hash })
}, 7000)
const items = computed(() => entries(raw.value, dir.value, query.value))
const ids = computed(() => items.value.flatMap((row) => row.ids))
watch([dir, query], () => {
  selected.value.clear()
  edit.value = undefined
  expanded.value = ''
  limit.value = 100
})
function choose(ids: number[]) {
  const clear = ids.every((id) => selected.value.has(id))
  for (const id of ids) {
    if (clear) selected.value.delete(id)
    else selected.value.add(id)
  }
}
function browse(f: FileItem) {
  if (f.folder) dir.value = f.path
  else expanded.value = expanded.value === f.path ? '' : f.path
}
async function savePriority() {
  if (!selected.value.size) return
  const id = [...selected.value].join('|')
  if (prio.value === 0 && !(await ask('将选中的文件设为不下载？已下载的数据可能会被移动到未选择目录。'))) return
  if (
    await run(
      () => api.post('torrents/filePrio', { hash: p.hash, id, priority: prio.value }),
      '已更新文件优先级',
      false,
      false,
    )
  ) {
    selected.value.clear()
    await reload()
  }
}
async function rename() {
  const item = edit.value
  if (!item) return
  const hash = p.hash,
    oldPath = item.path
  let newPath: string
  try {
    newPath = renamePath(oldPath, newName.value)
  } catch (e) {
    renameError.value = errorText(e)
    return
  }
  if (newPath === oldPath) {
    edit.value = undefined
    return
  }
  if (raw.value.some((f) => f.name === newPath || f.name.startsWith(newPath + '/'))) {
    renameError.value = '同一目录下已存在这个名称，请换一个。'
    return
  }
  renameError.value = ''
  // qB accepts a rename before libtorrent reports filesystem errors.
  const expected = new Map(
    raw.value
      .filter((f) => f.name === oldPath || f.name.startsWith(oldPath + '/'))
      .map((f) => [f.index, newPath + f.name.slice(oldPath.length)]),
  )
  if (!expected.size) {
    renameError.value = '原始路径已变化，请重新选择。'
    return
  }
  if (
    await run(
      async () => {
        await api.post(item.folder ? 'torrents/renameFolder' : 'torrents/renameFile', {
          hash,
          oldPath,
          newPath,
        })
        for (const delay of [100, 350, 700, 1300, 1800]) {
          await new Promise((resolve) => setTimeout(resolve, delay))
          if (ui.session !== 'ready') return
          const list = await api.get<RawFile[]>('torrents/files', { hash })
          raw.value = list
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
    edit.value = undefined
}
</script>
<template>
  <div class="stack detail-list">
    <div class="search-box">
      <Search :size="15" /><input v-model="query" placeholder="查找文件" type="search" />
    </div>
    <template v-if="edit">
      <form class="stack" @submit.prevent="rename">
        <label class="form-field"
          >{{ edit.folder ? '目录名称' : '文件名称'
          }}<LineField v-model="newName" :disabled="ui.saving" required
        /></label>
        <p v-if="renameError" role="alert" class="alert">{{ renameError }}</p>
        <div class="pair">
          <button type="button" class="outline" :disabled="ui.saving" @click="edit = undefined">取消</button>
          <button class="primary" :disabled="ui.saving">保存</button>
        </div>
      </form>
    </template>
    <template v-else>
      <div class="flex">
        <button
          class="text-link"
          v-if="dir"
          @click="
            () => {
              dir = dir.split('/').slice(0, -1).join('/')
              query = ''
            }
          "
        >
          <ArrowUp :size="16" />上级
        </button>
        <span class="grow ellipsis sub">{{ dir || '全部文件' }}</span>
        <button class="text-link" @click="choose(ids)" :disabled="!ids.length">
          {{ ids.length && ids.every((id) => selected.has(id)) ? '取消全选' : '全选' }} {{ ids.length }}
        </button>
      </div>
      <div class="flex file-priority" v-if="selected.size">
        <span class="explain" style="flex: none">已选 {{ selected.size }}</span>
        <Choice aria-label="文件优先级" v-model="prio" :items="numericItems(priorityOptions)" />
        <button class="primary" :disabled="ui.saving" @click="savePriority"><Check :size="15" />应用</button>
      </div>
      <div v-if="error" class="alert">{{ error }}</div>
      <p v-if="!items.length" class="note">
        {{ pending ? '正在读取…' : query ? '没有匹配文件' : '暂无文件信息' }}
      </p>
      <div v-else>
        <div v-for="f in items.slice(0, limit)" :key="f.path" class="file-entry">
          <div class="flex">
            <label class="file-box">
              <input
                type="checkbox"
                :aria-label="'选择 ' + f.name"
                :checked="f.ids.every((i) => selected.has(i))"
                :indeterminate="f.ids.some((i) => selected.has(i)) && !f.ids.every((i) => selected.has(i))"
                @change="choose(f.ids)"
              />
            </label>
            <button class="file-name grow" @click="browse(f)">
              <component :is="f.folder ? Folder : File" :size="16" />
              <span class="wrap"
                ><span>{{ f.name }}</span>
                <small
                  >{{ bytes(f.size) }} · {{ percent(f.progress) }} ·
                  {{ priorityOptions[f.priority] || '混合优先级' }}</small
                >
              </span>
            </button>
            <button
              class="mini"
              aria-label="重命名文件或目录"
              @click="
                () => {
                  edit = f
                  newName = f.path.split('/').at(-1) || ''
                }
              "
            >
              <Pencil :size="15" />
            </button>
          </div>
          <div class="note" v-if="f.file && expanded === f.path">
            文件索引 {{ f.file.index }} · 分片 {{ f.file.piece_range?.join('–') || '—' }} · 可用性
            {{ fraction(f.file.availability ?? -1) }}
          </div>
        </div>
        <button v-if="items.length > limit" class="text-link full" @click="limit += 100">显示更多</button>
      </div>
    </template>
  </div>
</template>
<style>
.file-entry {
  border-bottom: 1px solid var(--line);
  padding-block: 9px;
}
.file-entry .flex {
  gap: 6px;
}
.file-box {
  min-height: 40px;
  min-width: 22px;
  display: flex;
  align-items: center;
}
.file-name {
  justify-content: flex-start;
  text-align: left;
  font-size: 13.5px;
  line-height: 1.5;
}
.file-name > svg {
  color: var(--sub);
}
.file-name small {
  display: block;
  color: var(--sub);
  font-size: 12px;
}
</style>
