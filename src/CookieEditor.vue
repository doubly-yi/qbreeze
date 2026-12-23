<script setup lang="ts">
import { computed, ref, shallowRef, onMounted, onUnmounted } from 'vue'
import { useSubpage } from './navigation.ts'
import { ChevronRight, Plus, Eye, EyeOff, RefreshCw, Trash2 } from '@lucide/vue'
import { api } from './api.ts'
import { ask, run, ui, report } from './store.ts'
import {
  readCookies,
  cookiePayload,
  sameCookies,
  editCookie,
  localDate,
  unixDate,
  type SiteCookie,
} from './admin.ts'

const emit = defineEmits<{ back: [] }>()
const rows = shallowRef<SiteCookie[] | null>(null)
const pending = ref(false),
  query = ref(''),
  index = ref(-1)
const draft = ref<SiteCookie | null>(null),
  expiry = ref(''),
  initial = ref(''),
  reveal = ref(false)
const snapshot = () => JSON.stringify([draft.value, expiry.value])
const dirty = computed(() => !!draft.value && initial.value !== snapshot())
useSubpage(() => (draft.value ? (index.value < 0 ? '新增 Cookie' : '编辑 Cookie') : ''), back)
defineExpose({ dirty })
const matches = computed(() => {
  const q = query.value.trim().toLowerCase()
  return rows.value
    ?.map((row, i) => ({ row, i }))
    .filter(({ row }) => !q || [row.domain, row.path, row.name].some((v) => v.toLowerCase().includes(q)))
})
let disposed = false
const hide = () => {
  reveal.value = false
}
async function read() {
  return readCookies(await api.get('app/cookies'))
}
async function load() {
  if (pending.value || ui.saving) return
  pending.value = true
  ui.error = ''
  rows.value = null
  try {
    rows.value = await read()
  } catch (e) {
    if (!disposed) report(e)
  } finally {
    pending.value = false
  }
}
function edit(i: number) {
  if (!rows.value) return
  try {
    const row: SiteCookie =
      i === -1 ? { domain: '', name: '', value: '', path: '/', expirationDate: -1 } : { ...rows.value[i] }
    expiry.value = localDate(row.expirationDate)
    index.value = i
    draft.value = row
    initial.value = snapshot()
    ui.error = ''
    hide()
  } catch (e) {
    report(e)
  }
}
function clearDraft() {
  draft.value = null
  initial.value = ''
  expiry.value = ''
  hide()
}
async function back() {
  if (ui.saving) return
  if (dirty.value && !(await ask('放弃还没有保存的 Cookie 更改？', true))) return
  ui.error = ''
  if (draft.value) {
    clearDraft()
  } else emit('back')
}
async function submit(remove = false) {
  const original = rows.value
  if (!draft.value || !original || ui.saving) return
  hide()
  ui.error = ''
  try {
    let row: SiteCookie | null = null
    if (!remove) {
      const old = draft.value.expirationDate
      const expirationDate = localDate(old) === expiry.value ? old : unixDate(expiry.value)
      if (expirationDate !== -1 && expirationDate <= Date.now() / 1000)
        throw new Error('请选择未来的过期时间，或清空以仅在会话中使用')
      row = { ...draft.value, expirationDate }
    }
    const updated = editCookie(original, index.value, row)
    if (sameCookies(original, updated)) return
    const action = remove ? '删除' : index.value < 0 ? '新增' : '修改'
    const item = remove ? original[index.value] : updated[index.value < 0 ? updated.length - 1 : index.value]
    const prompt =
      action +
      '「' +
      item.name +
      '」 · ' +
      item.domain +
      item.path +
      '？\nqB 会替换整份网站 Cookie 列表。保存后共 ' +
      updated.length +
      ' 项。'
    if (!(await ask(prompt, remove))) return
    await run(
      async () => {
        const latest = await read()
        if (disposed) return
        if (!sameCookies(original, latest)) {
          throw new Error('其他操作已改变 Cookie 列表，未提交。请返回列表刷新后再试。')
        }
        await api.post('app/setCookies', { cookies: cookiePayload(updated) })
        const saved = await read()
        if (!sameCookies(updated, saved)) throw new Error('读回的 Cookie 与提交内容不同，请返回列表刷新核对。')
        rows.value = saved
        clearDraft()
        query.value = ''
      },
      '已' + action + ' Cookie',
      false,
      false,
    )
  } catch (e) {
    report(e)
  }
}
onMounted(() => {
  document.addEventListener('visibilitychange', hide)
  void load()
})
onUnmounted(() => {
  disposed = true
  document.removeEventListener('visibilitychange', hide)
})
</script>
<template>
  <template v-if="!draft">
    <div class="panel-main flush">
      <div class="flex">
        <p class="explain grow">供 qB 访问网站使用，与浏览器登录状态无关。</p>
        <button class="iconbtn" aria-label="刷新 Cookie" @click="load" :disabled="pending || ui.saving">
          <RefreshCw :size="16" />
        </button>
      </div>
      <input
        v-if="rows && rows.length > 5"
        v-model="query"
        type="search"
        class="control"
        aria-label="筛选网站 Cookie"
        placeholder="域名、名称或路径"
      />
      <p class="note" v-if="pending">正在读取…</p>
      <p class="note" v-else-if="rows && !matches?.length">
        {{ query ? '没有匹配项' : '尚未添加网站 Cookie' }}
      </p>
      <button class="menu-row" v-for="{ row, i } in matches" :key="i" @click="edit(i)" :disabled="ui.saving">
        <span class="grow wrap"
          >{{ row.name }}<small>{{ row.domain }}{{ row.path }}</small></span
        >
        <small>{{
          row.expirationDate === -1 ? '当前会话' : new Date(row.expirationDate * 1000).toLocaleDateString()
        }}</small><ChevronRight :size="16" />
      </button>
    </div>
    <div class="panel-actions" v-if="rows">
      <button class="primary" @click="edit(-1)" :disabled="ui.saving"><Plus :size="17" />新增 Cookie</button>
    </div>
  </template>
  <form v-else @submit.prevent="submit()" autocomplete="off">
    <div class="panel-main stack" :inert="ui.saving">
      <label class="form-field"
        >域名<input
          v-model="draft.domain"
          class="control"
          placeholder=".example.com"
          autocapitalize="none"
          spellcheck="false"
          required
      /></label>
      <label class="form-field"
        >路径<input v-model="draft.path" class="control" autocapitalize="none" spellcheck="false" required
      /></label>
      <label class="form-field"
        >名称<input v-model="draft.name" class="control" autocapitalize="none" spellcheck="false" required
      /></label>
      <div class="form-field">
        <label for="site-cookie">Cookie 值</label>
        <div class="flex">
          <input
            id="site-cookie"
            class="control"
            :type="reveal ? 'text' : 'password'"
            autocomplete="new-password"
            autocapitalize="none"
            spellcheck="false"
            v-model="draft.value"
          />
          <button
            type="button"
            class="iconbtn"
            :aria-label="reveal ? '隐藏值' : '显示值'"
            @click="reveal = !reveal"
          >
            <component :is="reveal ? EyeOff : Eye" :size="18" />
          </button>
        </div>
      </div>
      <label class="form-field"
        >过期时间<input v-model="expiry" class="control" type="datetime-local" step="1"
      /></label>
      <p class="explain">按本机时区显示。留空仅在当前 qB 会话内使用。</p>
    </div>
    <div class="panel-actions">
      <button
        type="button"
        class="iconbtn danger"
        v-if="index >= 0"
        aria-label="删除 Cookie"
        @click="submit(true)"
        :disabled="ui.saving"
      >
        <Trash2 :size="17" />
      </button>
      <button type="button" class="outline" :disabled="ui.saving" @click="back">取消</button>
      <button class="primary" :disabled="!dirty || ui.saving">保存 Cookie</button>
    </div>
  </form>
</template>
<style scoped>
.flush .explain,
.flush input {
  margin: 5px 0 13px;
}
.menu-row .grow small {
  max-width: 100%;
}
</style>
