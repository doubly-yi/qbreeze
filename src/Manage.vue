<script setup lang="ts">
import Choice from './Choice.vue'
import { ref, computed } from 'vue'
import { Pencil, Plus, Trash2, Folder, Tag } from '@lucide/vue'
import { api } from './api.ts'
import { ui, db, ask, run, facets, chooseFacet, protectChanges } from './store.ts'
import PathInput from './PathInput.vue'
import { useSubpage } from './navigation.ts'
import { vShift } from './motion.ts'

const labels = ref(ui.command === 'labels'),
  q = ref(''),
  input = ref('')
const editing = ref(false),
  creating = ref(false),
  category = ref(''),
  savePath = ref(''),
  useDownload = ref('default'),
  downloadPath = ref('')
const categoryDraft = () =>
  JSON.stringify([category.value, savePath.value, useDownload.value, downloadPath.value])
let initialCategory = ''
const categoryChanged = () => editing.value && categoryDraft() !== initialCategory
protectChanges(() => categoryChanged() || !!input.value.trim())
useSubpage(() => (editing.value ? (creating.value ? '新建分类' : '修改分类') : ''), cancelEdit)
async function cancelEdit() {
  if (ui.saving) return
  if (!categoryChanged() || (await ask('放弃还没有保存的分类更改？', true))) editing.value = false
}
async function filterBy(name: string) {
  if (ui.saving || (input.value.trim() && !(await ask('放弃还没有创建的标签？', true)))) return
  chooseFacet(labels.value ? 'labels' : 'categories', name)
}
const items = computed(() => {
  const names = labels.value ? [...db.value.tags] : [...db.value.categories.keys()]
  const counts = new Map(labels.value ? facets.value.labels : facets.value.categories)
  return names
    .filter((n) => n.toLowerCase().includes(q.value.toLowerCase().trim()))
    .sort((a, b) => a.localeCompare(b, 'zh-CN'))
    .map((name) => ({ name, count: counts.get(name) || 0 }))
})
function edit(name = '') {
  const current = db.value.categories.get(name)
  category.value = name
  savePath.value = current?.savePath || ''
  const temp = current?.download_path
  useDownload.value = temp == null ? 'default' : temp === false ? 'disabled' : 'enabled'
  downloadPath.value = typeof temp === 'string' ? temp : ''
  initialCategory = categoryDraft()
  creating.value = !current
  editing.value = true
  ui.error = ''
}
async function save() {
  if (!creating.value && !(await ask('修改分类路径可能使自动管理的任务移动文件。确定保存？'))) return
  const name = category.value.trim()
  if (
    await run(
      async () => {
        await api.post(creating.value ? 'torrents/createCategory' : 'torrents/editCategory', {
          category: name,
          savePath: savePath.value.trim(),
          downloadPathEnabled: useDownload.value === 'default' ? undefined : useDownload.value === 'enabled',
          downloadPath: useDownload.value === 'enabled' ? downloadPath.value.trim() : undefined,
        })
        const saved = await api.get('torrents/categories')
        if (!Object.hasOwn(saved, name)) throw new Error('新分类尚未出现在 qB 中，请刷新核对')
      },
      '分类已更新',
      false,
      false,
    )
  )
    editing.value = false
}
async function remove(name: string, n: number) {
  const tag = labels.value
  const kind = tag ? '标签' : '分类'
  if (
    !(await ask(
      `删除${kind}「${name}」？当前有 ${n} 项任务使用它。` +
        (labels.value ? '标签会从任务中移除。' : '子分类也可能被移除，自动管理的内容可能移动。'),
      true,
    ))
  )
    return
  await run(
    () => (tag ? changeTags([name], false) : api.post('torrents/removeCategories', { categories: name })),
    '已移除' + kind,
    false,
    false,
  )
}
async function changeTags(names: string[], create: boolean) {
  await api.post(create ? 'torrents/createTags' : 'torrents/deleteTags', { tags: names.join(',') })
  const current = await api.get<string[]>('torrents/tags')
  if (!Array.isArray(current) || names.some((t) => current.includes(t) !== create))
    throw new Error('标签列表与预期不一致，请核对后再试')
}
async function newTags() {
  const tags = [
    ...new Set(
      input.value
        .split(/[,，\n]/)
        .map((t) => t.trim())
        .filter(Boolean),
    ),
  ]
  if (tags.length && (await run(() => changeTags(tags, true), '已创建标签', false, false))) input.value = ''
}
</script>
<template>
  <form v-if="editing" :inert="ui.saving" @submit.prevent="save">
    <div class="panel-main stack">
      <label class="form-field"
        >分类名称<input
          class="control"
          v-model="category"
          :disabled="!creating"
          placeholder="可用 / 分隔子分类"
          required
      /></label>
      <PathInput label="分类保存路径" v-model="savePath" placeholder="留空使用默认规则" />
      <label class="form-field"
        >未完成下载目录
        <Choice
          v-model="useDownload"
          :items="[
            ['default', '沿用默认'],
            ['disabled', '不启用'],
            ['enabled', '指定目录'],
          ]"
        />
      </label>
      <PathInput label="分类下载目录" v-model="downloadPath" v-if="useDownload === 'enabled'" />
    </div>
    <div class="panel-actions">
      <button type="button" class="outline" @click="cancelEdit">取消</button>
      <button class="primary" :disabled="ui.saving || !category.trim()">保存</button>
    </div>
  </form>
  <template v-else>
    <div class="toolbar">
      <div class="segment full">
        <button
          :aria-pressed="!labels"
          @click="
            () => {
              labels = false
              q = ''
            }
          "
        >
          分类
        </button>
        <button
          :aria-pressed="labels"
          @click="
            () => {
              labels = true
              q = ''
            }
          "
        >
          标签
        </button>
      </div>
    </div>
    <div class="panel-main" v-shift="Number(labels)">
      <input class="control" type="search" v-model="q" :placeholder="labels ? '搜索标签' : '搜索分类'" />
      <div v-if="!items.length" class="note">暂无匹配项</div>
      <div class="facet-line" v-for="{ name, count } in items" :key="name">
        <button class="menu-row" @click="filterBy(name)">
          <component :is="labels ? Tag : Folder" :size="16" /><span class="grow"
            >{{ name }}<small v-if="!labels">{{ db.categories.get(name)?.savePath || '默认路径' }}</small></span
          >
          <small>{{ count }}</small>
        </button>
        <button v-if="!labels" class="iconbtn" aria-label="编辑分类" @click="edit(name)">
          <Pencil :size="16" />
        </button>
        <button class="iconbtn sub" :aria-label="'删除 ' + name" @click="remove(name, count)">
          <Trash2 :size="16" />
        </button>
      </div>
    </div>
    <div class="panel-actions">
      <template v-if="labels">
        <input
          class="control"
          placeholder="新标签，逗号分隔"
          aria-label="新标签"
          v-model="input"
          :disabled="ui.saving"
          @keydown.enter="!$event.isComposing && $event.keyCode !== 229 && newTags()"
        />
        <button class="primary" style="flex: none" @click="newTags" :disabled="ui.saving || !input.trim()">
          创建标签
        </button>
      </template>
      <button v-else class="primary" @click="edit()"><Plus :size="16" />新建分类</button>
    </div>
  </template>
</template>
