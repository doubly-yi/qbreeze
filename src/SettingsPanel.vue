<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch, shallowRef } from 'vue'
import { Search, Plus, Trash2, ChevronRight, ChevronLeft, Check } from '@lucide/vue'
import { api, ApiError, type QSettings } from './api.ts'
import { ui, report, preferences, ask, run, protectChanges, closePanel } from './store.ts'
import {
  catalog,
  settings,
  settingsDraft,
  diffSettings,
  conflicts,
  choices,
  hidden,
  secrets,
  multiline,
  shareSettingKeys,
  shareRemovalNotice,
} from './settings.ts'
const original = shallowRef<QSettings>({}),
  draft = ref<QSettings>({}),
  initial = shallowRef<QSettings>({})
const query = ref(''),
  group = ref(''),
  loaded = ref(false),
  path = ref(''),
  save = ref(''),
  pathMode = ref('1')
const interfaces = ref<{ name: string; value: string }[]>([]),
  addresses = ref<string[]>([])
const current = computed(() => settings.filter((s) => Object.hasOwn(original.value, s.key)))
const dirty = computed(() =>
  current.value.filter(
    (s) => !s.readonly && JSON.stringify(draft.value[s.key]) !== JSON.stringify(initial.value[s.key]),
  ),
)
const dirtyKeys = computed(() => new Set(dirty.value.map((s) => s.key)))
const groups = computed(() =>
  Object.keys(catalog).filter((name) => current.value.some((s) => s.group === name)),
)
const fields = computed(() => {
  const q = query.value.trim().toLowerCase()
  return current.value.filter((s) =>
    q ? [s.key, s.label, s.group].join(' ').toLowerCase().includes(q) : s.group === group.value,
  )
})
const showing = computed(() => !!(group.value || query.value.trim()))
const main = ref<HTMLElement>()
watch([query, group], () => {
  if (main.value) main.value.scrollTop = 0
})
const hints: Record<string, string> = {
  速度: '限速输入 0 表示不限。计划时间采用 qB 服务器时区。',
  种子与队列: '分享限制也会作用于已有任务。选择自动移除前，请先核实完成条件和文件保留策略。',
  下载: '路径指 qB 所在服务器或容器内的路径。qBreeze 总会在删除任务前请你确认。',
  WebUI:
    '修改地址、认证或替代界面可能中断连接。替代 WebUI 根目录内应有 public/index.html。部分安全选项和密钥在这里不可修改。',
  高级: '更改高级参数可能影响所有任务。部分选项需重启 qB 后生效。',
  通知与外部程序: '这里不显示现有密码或执行命令。密码留空保留原值。',
  '代理与 I2P': '密码留空保留原值。启用代理前请先核对服务器能否访问该地址。',
}
function options(k: string): Record<string, string> {
  if (k === 'current_network_interface')
    return { '': '所有接口', ...Object.fromEntries(interfaces.value.map((i) => [i.value, i.name])) }
  if (k === 'current_interface_address')
    return {
      '': '所有地址',
      '0.0.0.0': '所有 IPv4',
      '::': '所有 IPv6',
      ...Object.fromEntries(addresses.value.map((a) => [a, a])),
    }
  return choices[k]
}
watch(
  () => draft.value.current_network_interface,
  async (value, old) => {
    if (value === undefined) return
    if (old !== undefined) draft.value.current_interface_address = ''
    try {
      addresses.value = await api.get('app/networkInterfaceAddressList', { iface: value })
    } catch {
      addresses.value = []
    }
  },
)
function addPath() {
  const key = path.value.trim()
  if (!key || (!key.startsWith('/') && !/^[a-z]:[\\/]/i.test(key)))
    return void (ui.error = '请输入监视目录的绝对路径')
  if (pathMode.value === 'custom' && !save.value.trim()) return void (ui.error = '请输入保存目录')
  draft.value.scan_dirs[key] = pathMode.value === 'custom' ? save.value.trim() : Number(pathMode.value)
  path.value = ''
  save.value = ''
  ui.error = ''
}
function changeToggle(k: string) {
  if (!k.endsWith('_enabled') || !draft.value[k]) return
  const name = k.slice(0, -8)
  if (['max_ratio', 'max_seeding_time', 'max_inactive_seeding_time'].includes(name) && draft.value[name] < 0)
    draft.value[name] = name === 'max_ratio' ? 1 : 1440
}
onMounted(async () => {
  try {
    original.value = await preferences()
    draft.value = settingsDraft(original.value)
    initial.value = settingsDraft(original.value)
    loaded.value = true
    if ('current_network_interface' in original.value)
      interfaces.value = await api.get('app/networkInterfaceList')
  } catch (e) {
    report(e)
  }
})
protectChanges(() => dirty.value.length > 0)
onUnmounted(() => protectChanges(null))
async function checkWebUI(current: QSettings, patch: QSettings) {
  if (!Object.hasOwn(patch, 'alternative_webui_path') && !Object.hasOwn(patch, 'alternative_webui_enabled'))
    return
  const next = { ...current, ...patch }
  if (!next.alternative_webui_enabled) return
  const root = String(next.alternative_webui_path || '')
    .trim()
    .replace(/[\\/]+$/, '')
  if (!root) throw new Error('请填写替代 WebUI 路径')
  try {
    const files = await api.get<{ name: string; type: string; size: number }[]>('app/getDirectoryContent', {
      dirPath: root + '/public',
      mode: 'files',
      withMetadata: true,
    })
    if (Array.isArray(files) && files.some((f) => f.type === 'file' && f.name === 'index.html' && f.size > 0))
      return
  } catch (e) {
    if (!(e instanceof ApiError && [400, 404].includes(e.status))) throw e
  }
  throw new Error('未在目标目录找到有效的 public/index.html，已保留原界面。请检查服务器路径。')
}
async function submit() {
  ui.error = ''
  try {
    const patch = diffSettings(original.value, draft.value)
    if (!Object.keys(patch).length) return
    const risky = dirty.value.filter(
      (s) =>
        ['WebUI', '高级', '代理与 I2P', '通知与外部程序'].includes(s.group) ||
        [
          'delete_torrent_content_files',
          'torrent_content_remove_option',
          'max_ratio',
          'max_seeding_time',
          'max_inactive_seeding_time',
          'max_ratio_act',
          'scan_dirs',
          'save_path',
          'auto_delete_mode',
          'temp_path',
        ].includes(s.key),
    )
    const changingShare = shareSettingKeys.some((k) => Object.hasOwn(patch, k))
    const removal = changingShare ? shareRemovalNotice(draft.value.max_ratio_act) : ''
    if (
      (risky.length || removal) &&
      !(await ask(
        '确认修改以下 qB 设置？\n' +
          dirty.value.map((s) => s.label).join('、') +
          '\n' +
          (removal || '可能影响现有任务或当前连接。'),
        true,
      ))
    )
      return
    await run(async () => {
      const latest = await api.get('app/preferences')
      if (changingShare && latest.max_ratio_act !== original.value.max_ratio_act)
        throw new Error('全局达限动作已发生变化，请重新打开设置核对。')
      const changed = conflicts(original.value, patch, latest)
      if (changed.length)
        throw new Error(
          '设置已在其他位置更改。请重新打开并核对 ' +
            settings
              .filter((s) => changed.includes(s.key))
              .map((s) => s.label)
              .join('、'),
        )
      await checkWebUI(latest, patch)
      await api.post('app/setPreferences', { json: JSON.stringify(patch) })
      const after = await preferences()
      const rejected = Object.keys(patch).filter(
        (k) => !secrets.has(k) && JSON.stringify(after[k]) !== JSON.stringify(patch[k]),
      )
      if (rejected.length)
        throw new Error(
          'qB 返回的值和提交值不同，请重新核对 ' +
            settings
              .filter((s) => rejected.includes(s.key))
              .map((s) => s.label)
              .join('、'),
        )
    }, '设置已保存')
  } catch (e) {
    report(e)
  }
}
function disabled(k: string) {
  return (
    ['max_ratio', 'max_seeding_time', 'max_inactive_seeding_time'].includes(k) &&
    draft.value[k + '_enabled'] === false
  )
}
function back() {
  group.value = ''
  query.value = ''
  ui.error = ''
}
function readonlyText(k: string) {
  if (hidden.has(k)) return original.value[k] ? '已配置，内容隐藏' : '未配置'
  const v = original.value[k]
  if (typeof v === 'boolean') return v ? '开启' : '关闭'
  return v || '—'
}
</script>
<template>
  <div class="toolbar">
    <button class="text-link" v-if="showing" @click="back"><ChevronLeft :size="17" />目录</button>
    <div class="search-box">
      <Search :size="16" /><input v-model="query" type="search" placeholder="搜索设置" aria-label="搜索设置" />
    </div>
  </div>
  <div class="panel-main flush" ref="main" :inert="ui.saving">
    <p v-if="!loaded" class="note">正在读取当前设置…</p>
    <template v-else-if="!showing">
      <button class="menu-row" v-for="name in groups" :key="name" @click="group = name">
        {{ name }}<span class="grow" /><Check
          class="accent"
          v-if="dirty.some((f) => f.group === name)"
          :size="15"
        />
        <small>{{ current.filter((f) => f.group === name).length }}</small><ChevronRight :size="16" />
      </button>
    </template>
    <template v-else>
      <p v-if="!query && hints[group]" class="note">{{ hints[group] }}</p>
      <p v-if="!fields.length" class="note">没有匹配的设置</p>
      <template v-for="(f, i) in fields" :key="f.key">
        <div class="section-label" v-if="!i || fields[i - 1].group !== f.group">{{ f.group }}</div>
        <div v-if="f.readonly" class="kv">
          <span>{{ f.label }} · 只读</span><strong>{{ readonlyText(f.key) }}</strong>
        </div>
        <div v-else-if="f.key === 'scan_dirs'" class="stack">
          <strong>{{ f.label }}</strong>
          <div v-for="(v, k) in draft.scan_dirs" :key="k" class="flex">
            <span class="wrap grow">{{ k }} → {{ v === 0 ? '同一目录' : v === 1 ? '默认目录' : v }}</span>
            <button class="mini danger" :aria-label="'移除 ' + k" @click="delete draft.scan_dirs[k]">
              <Trash2 :size="16" />
            </button>
          </div>
          <input class="control" v-model="path" aria-label="监视目录" placeholder="监视目录的完整路径" />
          <div class="flex">
            <select v-model="pathMode" class="control" aria-label="监视目录保存方式">
              <option value="1">保存到默认目录</option>
              <option value="0">保存到同一目录</option>
              <option value="custom">自定义保存目录</option></select
            ><button class="outline" @click="addPath"><Plus :size="15" />加入</button>
          </div>
          <input v-if="pathMode === 'custom'" class="control" v-model="save" placeholder="自定义保存目录" />
        </div>
        <label
          v-else-if="typeof original[f.key] === 'boolean'"
          class="switch-row"
          :class="{ accent: dirtyKeys.has(f.key) }"
        >
          <span>{{ f.label }}</span><input
            type="checkbox"
            class="switch"
            v-model="draft[f.key]"
            @change="changeToggle(f.key)"
          />
        </label>
        <label
          v-else
          class="pref-row"
          :class="{
            accent: dirtyKeys.has(f.key),
            long: multiline.has(f.key) || (typeof original[f.key] === 'string' && !options(f.key)),
          }"
        >
          <span>{{ f.label }}</span>
          <select class="control" v-if="options(f.key)" v-model="draft[f.key]">
            <option v-if="!Object.hasOwn(options(f.key), draft[f.key])" :value="draft[f.key]">
              {{ draft[f.key] }}
            </option>
            <option
              v-for="(name, val) of options(f.key)"
              :key="val"
              :value="typeof original[f.key] === 'number' ? Number(val) : val"
            >
              {{ name }}
            </option>
          </select>
          <textarea
            v-else-if="multiline.has(f.key)"
            class="control"
            v-model="draft[f.key]"
            rows="4"
            spellcheck="false"
          />
          <input
            v-else-if="typeof original[f.key] === 'number'"
            type="number"
            class="control"
            step="any"
            :disabled="disabled(f.key)"
            v-model.number="draft[f.key]"
          />
          <input
            v-else-if="secrets.has(f.key)"
            class="control"
            type="password"
            autocomplete="new-password"
            placeholder="留空保留原值"
            v-model="draft[f.key]"
          />
          <input
            v-else
            class="control"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            v-model="draft[f.key]"
          />
        </label>
      </template>
    </template>
  </div>
  <div class="panel-actions">
    <button class="outline" :disabled="ui.saving" @click="closePanel">取消</button>
    <button class="primary" :disabled="ui.saving || !dirty.length" aria-label="保存更改" @click="submit">
      保存更改{{ dirty.length ? ' · ' + dirty.length : '' }}
    </button>
  </div>
</template>
<style>
.pref-row {
  display: grid;
  align-items: center;
  grid-template-columns: minmax(0, 1fr) minmax(115px, 40%);
  gap: 9px;
  padding: 10px 0;
  border-bottom: 1px solid var(--line);
  font-size: 14px;
}
.pref-row.long {
  grid-template-columns: minmax(0, 1fr);
}
.pref-row input[type='number'] {
  text-align: right;
}
.pref-row .control {
  min-height: 36px;
  padding: 7px 9px;
}
</style>
