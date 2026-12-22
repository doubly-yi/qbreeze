<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  Check,
  ChevronRight,
  Search,
  Globe,
  Tag,
  Folder,
  FolderOpen,
  ArrowDown,
  ArrowUp,
  Pencil,
  ChevronUp,
  ChevronDown,
} from '@lucide/vue'
import { columns, defaultColumns } from './columns.ts'
import { cleanFilter, states } from './model.ts'
import {
  filter,
  options,
  facets,
  facetsNames,
  facetLabel,
  open,
  ui,
  closePanel,
  number,
  toggleValue,
  chooseFacet,
  type Facet,
} from './store.ts'
const k = ui.panel as Facet
const facetKeys = Object.keys(facetsNames) as Facet[]
const icons = { sites: Globe, labels: Tag, categories: Folder, paths: FolderOpen }
const query = ref(''),
  editing = ref(''),
  aliasDraft = ref('')
const matches = computed(() =>
  facets.value[k].filter(([x]) =>
    [x, facetLabel(k, x)].join(' ').toLowerCase().includes(query.value.trim().toLowerCase()),
  ),
)
const columnDraft = ref([...options.columns])
const restoreWidths = ref(false)
const columnList = computed(() =>
  [...columnDraft.value, ...Object.keys(columns).filter((c) => !columnDraft.value.includes(c))].filter(
    (c) => columns[c].includes(query.value.trim()) || c.includes(query.value.toLowerCase()),
  ),
)
function reorder(key: string, delta: number) {
  const i = columnDraft.value.indexOf(key),
    j = i + delta
  if (i > 0 && j > 0 && j < columnDraft.value.length) {
    columnDraft.value.splice(i, 1)
    columnDraft.value.splice(j, 0, key)
  }
}
const draft = ref(JSON.parse(JSON.stringify(filter)) as typeof filter)
const step = ref<Facet | 'excludeTags' | ''>('')
const selectedFacet = computed(() => (step.value === 'excludeTags' ? 'labels' : (step.value as Facet)))
const filteredChoices = computed(() =>
  facets.value[selectedFacet.value]?.filter(([v]) =>
    [v, facetLabel(selectedFacet.value, v)].join(' ').toLowerCase().includes(query.value.trim().toLowerCase()),
  ),
)
function apply() {
  Object.assign(filter, draft.value)
  closePanel()
}
function setAlias(host: string) {
  if (aliasDraft.value.trim()) options.aliases[host] = aliasDraft.value.trim()
  else delete options.aliases[host]
  editing.value = ''
}
const multi = ref(false),
  picks = ref<string[]>([...(filter[k] || [])])
function choose(v: string) {
  if (multi.value) toggleValue(picks.value, v)
  else chooseFacet(k, v)
}
</script>
<template>
  <template v-if="ui.panel === 'columns'">
    <div class="toolbar"><input class="control" v-model="query" type="search" placeholder="查找列" /></div>
    <div class="panel-main flush">
      <div v-for="c in columnList" :key="c" class="menu-row">
        <label class="flex grow"
          ><input type="checkbox" v-model="columnDraft" :value="c" :disabled="c === 'name'" />{{
            columns[c]
          }}</label
        >
        <template v-if="columnDraft.includes(c) && c !== 'name'">
          <button
            aria-label="上移"
            class="mini"
            :disabled="columnDraft.indexOf(c) <= 1"
            @click="reorder(c, -1)"
          >
            <ChevronUp :size="16" />
          </button>
          <button aria-label="下移" class="mini" :disabled="columnDraft.at(-1) === c" @click="reorder(c, 1)">
            <ChevronDown :size="16" />
          </button>
        </template>
      </div>
    </div>
    <div class="panel-actions">
      <button
        class="outline"
        @click="
          () => {
            columnDraft = [...defaultColumns]
            restoreWidths = true
          }
        "
      >
        恢复默认
      </button>
      <button
        class="primary"
        @click="
          () => {
            options.columns = columnDraft
            if (restoreWidths) options.widths = {}
            closePanel()
          }
        "
      >
        完成
      </button>
    </div>
  </template>
  <template v-else-if="ui.panel === 'filters'">
    <template v-if="step">
      <div class="toolbar">
        <button
          class="text-link"
          @click="
            () => {
              step = ''
              query = ''
            }
          "
        >
          返回
        </button>
        <input
          class="control"
          type="search"
          v-model="query"
          :placeholder="'搜索' + facetsNames[selectedFacet]"
        />
        <button class="text-link" @click="draft[step] = []">清空</button>
      </div>
      <div class="panel-main flush">
        <label v-for="[v, count] in filteredChoices" :key="v" class="menu-row">
          <input type="checkbox" :value="v" v-model="draft[step]" /><span class="grow">{{
            facetLabel(selectedFacet, v)
          }}</span>
          <small>{{ number(count) }}</small>
        </label>
      </div>
      <div class="panel-actions">
        <button
          class="primary"
          @click="
            () => {
              step = ''
              query = ''
            }
          "
        >
          选好了
        </button>
      </div>
    </template>
    <template v-else>
      <div class="panel-main">
        <div class="section-label">排序</div>
        <div class="flex">
          <select class="control" v-model="draft.sort" aria-label="排序字段">
            <option v-for="(label, key) in columns" :key="key" :value="key">{{ label }}</option>
          </select>
          <button class="outline" @click="draft.desc = !draft.desc">
            <component :is="draft.desc ? ArrowDown : ArrowUp" :size="16" />{{ draft.desc ? '降序' : '升序' }}
          </button>
        </div>
        <div class="section-label">状态</div>
        <div class="chips">
          <button
            v-for="(v, c) in states"
            :key="c"
            class="chip"
            :aria-pressed="draft.state === c"
            @click="draft.state = c"
          >
            {{ v }}
          </button>
        </div>
        <div class="section-label">组合条件</div>
        <button v-for="f in facetKeys" :key="f" class="menu-row" @click="step = f">
          <component :is="icons[f]" :size="17" />{{ facetsNames[f] }}<span class="grow" />
          <small class="ellipsis">{{
            draft[f].map((v) => facetLabel(f, v)).join('、') || '全部'
          }}</small><ChevronRight :size="16" />
        </button>
        <button class="menu-row" @click="step = 'excludeTags'">
          排除标签<span class="grow" /><small class="ellipsis">{{ draft.excludeTags.join('、') || '无' }}</small
          ><ChevronRight :size="16" />
        </button>
        <label class="switch-row" v-if="draft.labels.length > 1"
          >同时包含所选标签<input class="switch" type="checkbox" v-model="draft.requireAll"
        /></label>
      </div>
      <div class="panel-actions">
        <button class="outline" @click="draft = cleanFilter()">重置</button>
        <button class="primary" @click="apply">应用筛选</button>
      </div>
    </template>
  </template>
  <template v-else>
    <div class="toolbar">
      <div class="search-box">
        <Search :size="17" /><input v-model="query" type="search" :placeholder="'搜索' + facetsNames[k]" />
      </div>
      <button class="text-link" @click="multi = !multi">{{ multi ? '单选' : '多选' }}</button>
    </div>
    <div class="panel-main flush">
      <button
        class="menu-row"
        @click="
          () => {
            filter[k] = []
            closePanel()
          }
        "
      >
        全部{{ facetsNames[k] }}<span class="grow" /><Check v-if="!filter[k].length" :size="16" />
      </button>
      <template v-for="[v, count] in matches" :key="v">
        <form v-if="editing && editing === v" @submit.prevent="setAlias(v)" class="flex menu-row">
          <input v-model="aliasDraft" class="control" maxlength="32" :placeholder="v" aria-label="站点简称" />
          <button class="text-link">保存</button
          ><button type="button" class="text-link" @click="editing = ''">取消</button>
        </form>
        <div v-else class="facet-line">
          <button
            :class="['menu-row', { 'is-on': (multi ? picks : filter[k]).includes(v) }]"
            @click="choose(v)"
          >
            <component :is="icons[k]" :size="17" />
            <span class="grow"
              >{{ facetLabel(k, v) }}<small v-if="k === 'sites' && options.aliases[v]">{{ v }}</small></span
            >
            <Check v-if="(multi ? picks : filter[k]).includes(v)" :size="16" /><small>{{
              number(count)
            }}</small>
          </button>
          <button
            class="iconbtn sub"
            v-if="k === 'sites' && v"
            :aria-label="'编辑简称 ' + v"
            @click="
              () => {
                editing = v
                aliasDraft = options.aliases[v] || ''
              }
            "
          >
            <Pencil :size="15" />
          </button>
        </div>
      </template>
      <p v-if="!matches.length" class="empty">没有匹配项</p>
    </div>
    <div class="panel-actions" v-if="multi">
      <button class="outline" @click="picks = []">清空</button>
      <button
        class="primary"
        @click="
          () => {
            filter[k] = picks
            closePanel()
          }
        "
      >
        应用 {{ picks.length }} 项
      </button>
    </div>
    <div v-else-if="k === 'labels' || k === 'categories'" class="panel-actions">
      <button class="soft full" @click="open('manage', [], k)">管理{{ facetsNames[k] }}</button>
    </div>
  </template>
</template>
<style>
.toolbar {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 12px var(--pad);
  flex: none;
}
.facet-line {
  display: flex;
  align-items: center;
  border-bottom: 1px solid var(--line);
  gap: 4px;
}
.facet-line .menu-row {
  border-bottom: none;
  min-width: 0;
}
.mini {
  min-width: 30px;
  min-height: 28px;
  color: var(--sub);
  font-size: 13px;
}
</style>
