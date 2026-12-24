<script setup lang="ts">
import Choice from './Choice.vue'
import ColumnOrder from './ColumnOrder.vue'
import { ref, computed, watch } from 'vue'
import { useSubpage } from './navigation.ts'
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
} from '@lucide/vue'
import { columns } from './columns.ts'
import { cleanFilter, states } from './model.ts'
import {
  filter,
  options,
  facets,
  facetsNames,
  facetLabel,
  defaultSite,
  open,
  ui,
  ask,
  mobile,
  protectChanges,
  closePanel,
  number,
  toggleValue,
  chooseFacet,
  type Facet,
} from './store.ts'
const k = ui.panel as Facet
const panel = ui.panel
const aliases = panel === 'sites' && ui.command === 'aliases'
const facetKeys = Object.keys(facetsNames) as Facet[]
const icons = { sites: Globe, labels: Tag, categories: Folder, paths: FolderOpen }
const query = ref(''),
  editing = ref(''),
  aliasDraft = ref('')
const aliasChanged = () =>
  mobile.value && !!editing.value && aliasDraft.value.trim() !== (options.aliases[editing.value] || '')
if (panel === 'sites') protectChanges(aliasChanged)
const matches = computed(() =>
  facets.value[k].filter(([x]) =>
    [x, facetLabel(k, x)].join(' ').toLowerCase().includes(query.value.trim().toLowerCase()),
  ),
)
const draft = ref(JSON.parse(JSON.stringify(filter)) as typeof filter)
// Follow background updates only while the corresponding input is untouched.
watch(
  () => [filter.sort, filter.desc] as const,
  ([sort, desc], [oldSort, oldDesc]) => {
    if (draft.value.sort === oldSort && draft.value.desc === oldDesc) Object.assign(draft.value, { sort, desc })
  },
)
watch(
  () => options.aliases,
  (aliases, previous) => {
    const host = editing.value
    if (host && aliasDraft.value === (previous[host] || '')) aliasDraft.value = aliases[host] || ''
  },
)
const step = ref<Facet | 'excludeTags' | ''>('')
const selectedFacet = computed(() => (step.value === 'excludeTags' ? 'labels' : (step.value as Facet)))
function backToFilters() {
  step.value = ''
  query.value = ''
}
useSubpage(
  () => (step.value ? (step.value === 'excludeTags' ? '排除标签' : facetsNames[selectedFacet.value]) : ''),
  backToFilters,
)
useSubpage(
  () => (editing.value ? '编辑站点简称' : ''),
  () => editAlias(''),
)
const filteredChoices = computed(() =>
  facets.value[selectedFacet.value]?.filter(([v]) =>
    [v, facetLabel(selectedFacet.value, v)].join(' ').toLowerCase().includes(query.value.trim().toLowerCase()),
  ),
)
function apply() {
  Object.assign(filter, draft.value)
  closePanel(true)
}
async function editAlias(host: string) {
  if (aliasChanged() && !(await ask('放弃还没有保存的站点简称？', true))) return
  editing.value = host
  aliasDraft.value = options.aliases[host] || ''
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
  <ColumnOrder v-if="panel === 'columns'" />
  <template v-else-if="panel === 'filters'">
    <template v-if="step">
      <div class="toolbar">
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
          <input type="checkbox" :value="v" v-model="draft[step]" /><span class="grow"
            >{{ facetLabel(selectedFacet, v) }}
            <small v-if="step === 'sites' && v && facetLabel('sites', v) !== v">{{ v }}</small>
          </span>
          <small>{{ number(count) }}</small>
        </label>
      </div>
      <div class="panel-actions">
        <button class="primary" @click="backToFilters">选好了</button>
      </div>
    </template>
    <template v-else>
      <div class="panel-main">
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
        <div class="section-label">排序</div>
        <div class="flex">
          <Choice v-model="draft.sort" aria-label="排序字段" :items="Object.entries(columns)" />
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
      <button v-if="!aliases" class="text-link" @click="multi = !multi">{{ multi ? '单选' : '多选' }}</button>
    </div>
    <div class="panel-main flush">
      <p v-if="aliases" class="note">手动设置的简称优先，清空并保存可恢复默认显示。</p>
      <button
        v-if="!aliases"
        class="menu-row"
        @click="
          () => {
            filter[k] = []
            closePanel(true)
          }
        "
      >
        全部{{ facetsNames[k] }}<span class="grow" /><Check v-if="!filter[k].length" :size="16" />
      </button>
      <template v-for="[v, count] in matches" :key="v">
        <form
          v-if="editing && editing === v"
          @submit.prevent="setAlias(v)"
          class="flex menu-row"
          data-inline-page
        >
          <input
            v-model="aliasDraft"
            class="control"
            maxlength="32"
            :placeholder="defaultSite(v) || v"
            aria-label="站点简称"
          />
          <button class="text-link">保存</button
          ><button type="button" class="text-link" @click="editing = ''">取消</button>
        </form>
        <button v-else-if="aliases && v" class="menu-row" :aria-label="'编辑简称 ' + v" @click="editAlias(v)">
          <span class="grow"
            >{{ facetLabel('sites', v) }}<small v-if="facetLabel('sites', v) !== v">{{ v }}</small></span
          >
          <small v-if="options.aliases[v]">自定义</small><small v-else-if="defaultSite(v)">内置</small
          ><Pencil :size="15" />
        </button>
        <div v-else-if="!aliases" class="facet-line">
          <button
            :class="['menu-row', { 'is-on': (multi ? picks : filter[k]).includes(v) }]"
            @click="choose(v)"
          >
            <component :is="icons[k]" :size="17" />
            <span class="grow"
              >{{ facetLabel(k, v)
              }}<small v-if="k === 'sites' && facetLabel('sites', v) !== v">{{ v }}</small></span
            >
            <Check v-if="(multi ? picks : filter[k]).includes(v)" :size="16" /><small>{{
              number(count)
            }}</small>
          </button>
          <button
            class="iconbtn sub"
            v-if="k === 'sites' && v"
            :aria-label="'编辑简称 ' + v"
            @click="editAlias(v)"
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
            closePanel(true)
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
