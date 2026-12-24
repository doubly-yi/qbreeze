<script setup lang="ts">
import { availableUpdate } from './updates.ts'
import Choice from './Choice.vue'
import { numericItems, type Item } from './choice.ts'
import { ref, computed, onMounted, onScopeDispose, watch, shallowRef } from 'vue'
import {
  Search,
  Plus,
  Trash2,
  ChevronRight,
  Check,
  Power,
  Send,
  Palette,
  Wrench,
  Info,
  LogOut,
  Download,
  Network,
  Gauge,
  ListOrdered,
  Rss,
  Route,
  PanelsTopLeft,
  ScrollText,
  Bell,
  SlidersHorizontal,
  Cookie,
} from '@lucide/vue'
import { useSubpage } from './navigation.ts'
import { api, ApiError, type QSettings } from './api.ts'
import {
  ui,
  report,
  preferences,
  ask,
  run,
  protectChanges,
  closePanel,
  shutdown,
  open,
  options as display,
  themeLabels,
  logout,
} from './store.ts'
import { mailReady } from './admin.ts'
import ApiKeySetting from './ApiKeySetting.vue'
import CookieEditor from './CookieEditor.vue'
import ProtectedSettings from './ProtectedSettings.vue'
import LineField from './LineField.vue'
import { protectedSections, type Section } from './protected.ts'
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
  failed = ref(false),
  path = ref(''),
  save = ref(''),
  pathMode = ref('1')
const interfaces = ref<{ name: string; value: string }[]>([]),
  addresses = ref<string[]>([])
const current = computed(() => settings.filter((s) => Object.hasOwn(original.value, s.key)))
const dirty = computed(() =>
  current.value.filter(
    (s) => s.regular && JSON.stringify(draft.value[s.key]) !== JSON.stringify(initial.value[s.key]),
  ),
)
const dirtyKeys = computed(() => new Set(dirty.value.map((s) => s.key)))
const groups = computed(() =>
  Object.keys(catalog).filter((name) => current.value.some((s) => s.group === name)),
)
const groupIcons: Record<string, typeof Download> = {
  下载: Download,
  连接: Network,
  速度: Gauge,
  种子与队列: ListOrdered,
  RSS: Rss,
  '代理与 I2P': Route,
  WebUI: PanelsTopLeft,
  行为与日志: ScrollText,
  通知与外部程序: Bell,
  高级: SlidersHorizontal,
}
const fields = computed(() => {
  const q = query.value.trim().toLowerCase()
  const results = current.value.filter((s) =>
    q
      ? [
          s.key,
          s.label,
          s.group,
          s.section ? protectedSections[s.section].name : '',
          s.key === 'mail_notification_enabled' ? '发送测试邮件 sendTestEmail' : '',
        ]
          .join(' ')
          .toLowerCase()
          .includes(q)
      : s.group === group.value,
  )
  return results.filter((s, i) => !s.section || results.findIndex((x) => x.section === s.section) === i)
})
const showing = computed(() => !!(group.value || query.value.trim()))
const cookies = ref(false),
  editor = ref<InstanceType<typeof CookieEditor>>()
const special = ref<Section | 'password' | null>(null),
  protectedEditor = ref<InstanceType<typeof ProtectedSettings>>()
function configure(section: Section | 'password') {
  ui.error = ''
  special.value = section
}
function finishSpecial(patch: QSettings = {}) {
  original.value = { ...original.value, ...patch }
  ui.error = ''
  special.value = null
}
const showPassword = computed(
  () => 'web_ui_username' in original.value && matches('WebUI', '修改登录密码 WebUI 密码 web_ui_password'),
)
function groupSummary(section: Section) {
  const list = current.value.filter((s) => s.section === section)
  const q = query.value.trim().toLowerCase()
  const match = list.find((s) => q && (s.label + ' ' + s.key).toLowerCase().includes(q))
  if (match) return match.label + ' · ' + readonlyText(match.key)
  return {
    access: '本机与白名单子网',
    web: '点击劫持、跨站请求和 Host 校验',
    headers: '管理响应头内容与启用状态',
    requests: 'SSL、Tracker 证书与 SSRF',
    programs: '添加和完成时的操作、Python 路径',
  }[section]
}
function matches(section: string, words: string) {
  const q = query.value.trim().toLowerCase()
  return q ? words.toLowerCase().includes(q) : group.value === section
}
const showCookies = computed(() => matches('下载', '网站 Cookie cookies 站点凭据'))
const showShutdown = computed(() => matches('高级', '关闭 qBittorrent 关闭服务 shutdown 停止服务'))
const mailHint = computed(() =>
  dirty.value.some((f) => f.key.startsWith('mail_notification_'))
    ? '请先保存新的邮件设置，再进行测试。'
    : !mailReady(original.value)
      ? '启用邮件通知并保存发件人、收件人和 SMTP 服务器后可测试。'
      : '',
)
async function sendTest() {
  if (ui.saving || mailHint.value) return
  const saved = original.value
  if (!(await ask('使用已保存的邮件设置向 ' + saved.mail_notification_email + ' 发送一封测试邮件？'))) return
  await run(
    async () => {
      const latest = await api.get<QSettings>('app/preferences')
      if (
        !mailReady(latest) ||
        Object.keys(saved).some((k) => k.startsWith('mail_notification_') && saved[k] !== latest[k])
      )
        throw new Error('邮件设置已变化，请重新打开设置核对收件人。')
      if (ui.panel === 'settings') await api.post('app/sendTestEmail')
    },
    '已请求发送测试邮件，请检查收件箱或 qB 日志',
    false,
    false,
  )
}
const main = ref<HTMLElement>()
watch(
  query,
  () => {
    if (main.value && query.value.trim()) main.value.scrollTop = 0
  },
  { flush: 'post' },
)
useSubpage(
  () => group.value,
  () => {
    group.value = ''
  },
)
useSubpage(
  () => (query.value.trim() ? '设置搜索结果' : ''),
  () => {
    query.value = ''
  },
)
useSubpage(() => (cookies.value ? '网站 Cookie' : ''), back)
useSubpage(
  () =>
    special.value === null
      ? ''
      : special.value === 'password'
        ? '修改登录密码'
        : protectedSections[special.value].name,
  () => protectedEditor.value?.back(),
)
const hints: Record<string, string> = {
  速度: '限速输入 0 表示不限。计划时间采用 qB 服务器时区。',
  种子与队列: '分享限制也会作用于已有任务。选择自动移除前，请先核实完成条件和文件保留策略。',
  下载: '路径指 qB 所在服务器或容器内的路径。微风总会在删除任务前请你确认。',
  WebUI:
    '修改地址、认证或替代界面可能中断连接。替代 WebUI 根目录内应有 public/index.html。API 密钥操作单独确认并立即生效。',
  高级: '更改高级参数可能影响所有任务。部分选项需重启 qB 后生效。',
  通知与外部程序: '这里不显示现有密码或执行命令。密码留空保留原值。',
  '代理与 I2P': '密码留空保留原值。启用代理前请先核对服务器能否访问该地址。',
}
function settingItems(key: string): Item[] {
  const labels = options(key)
  const items: Item[] = typeof original.value[key] === 'number' ? numericItems(labels) : Object.entries(labels)
  const value = draft.value[key]
  if (!Object.hasOwn(labels, value)) items.unshift([value, String(value)])
  return items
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
let disposed = false
onScopeDispose(() => {
  disposed = true
})
async function loadSettings() {
  failed.value = false
  ui.error = ''
  try {
    const prefs = await preferences()
    if (disposed) return
    original.value = prefs
    draft.value = settingsDraft(original.value)
    initial.value = settingsDraft(original.value)
    loaded.value = true
    if ('current_network_interface' in original.value)
      interfaces.value = await api.get('app/networkInterfaceList')
  } catch (e) {
    if (disposed) return
    failed.value = !loaded.value
    if (ui.panel === 'settings' && (loaded.value || (e instanceof ApiError && [401, 403].includes(e.status))))
      report(e)
  }
}
onMounted(loadSettings)
async function leave() {
  const changed = dirty.value.length > 0
  const message = changed
    ? '放弃没有保存的设置更改并退出当前浏览器中的 qB 登录？'
    : '退出当前浏览器中的 qB 登录？'
  if (await ask(message, changed)) await logout()
}
protectChanges(() => dirty.value.length > 0 || !!editor.value?.dirty || !!protectedEditor.value?.dirty)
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
    await run(
      async () => {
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
        original.value = after
        initial.value = settingsDraft(after)
        draft.value = settingsDraft(after)
      },
      '设置已保存',
      false,
      false,
    )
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
  cookies.value = false
  ui.error = ''
}
function openCookies() {
  cookies.value = true
  ui.error = ''
}
function updateKey(key: string) {
  original.value = { ...original.value, web_ui_api_key: key }
}
function readonlyText(k: string) {
  if (hidden.has(k)) return original.value[k] ? '已配置，内容隐藏' : '未配置'
  const v = original.value[k]
  if (typeof v === 'boolean') return v ? '开启' : '关闭'
  return v || '—'
}
</script>
<template>
  <CookieEditor v-if="cookies" ref="editor" @back="back" />
  <ProtectedSettings
    v-else-if="special"
    ref="protectedEditor"
    :section="special"
    :original="original"
    @back="finishSpecial()"
    @saved="finishSpecial"
  />
  <template v-else>
    <div class="toolbar" :inert="ui.saving">
      <div class="search-box">
        <Search :size="16" /><input
          v-model="query"
          type="search"
          placeholder="搜索设置"
          aria-label="搜索设置"
        />
      </div>
    </div>
    <div class="panel-main flush" ref="main" :inert="ui.saving" :class="{ 'settings-home': !showing }">
      <template v-if="!showing">
        <button class="menu-row" aria-label="界面与显示" @click="open('appearance')">
          <Palette :size="18" />界面与显示<span class="grow" />
          <small>{{ themeLabels[display.theme] }}</small><ChevronRight :size="16" />
        </button>
        <button class="menu-row" aria-label="工具" @click="open('tools')">
          <Wrench :size="18" />工具<span class="grow" /> <small>搜索、RSS、日志</small
          ><ChevronRight :size="16" />
        </button>
        <div class="section-label settings-caption">
          <h3>qB 偏好设置</h3>
          <span class="grow" /><small>{{ ui.version }}</small>
        </div>
      </template>
      <div v-if="failed" class="note flex" role="alert">
        <span class="grow">暂时无法读取 qB 设置</span>
        <button class="text-link" @click="loadSettings">重试</button>
      </div>
      <p v-else-if="!loaded" class="note">正在读取当前设置…</p>
      <div v-else-if="!showing" class="settings-groups">
        <button class="menu-row" v-for="name in groups" :key="name" @click="group = name">
          <component :is="groupIcons[name]" :size="17" />
          {{ name }}<span class="grow" />
          <Check
            class="accent"
            v-if="dirty.some((f) => f.group === name)"
            aria-label="有未保存的更改"
            :size="15"
          />
          <small>{{ current.filter((f) => f.group === name).length }}</small><ChevronRight :size="16" />
        </button>
        <button class="menu-row" @click="openCookies">
          <Cookie :size="17" />网站 Cookie<span class="grow" /><ChevronRight :size="16" />
        </button>
      </div>
      <template v-else>
        <p v-if="!query && hints[group]" class="note">{{ hints[group] }}</p>
        <p v-if="!fields.length && !showCookies && !showShutdown && !showPassword" class="note">
          没有匹配的设置
        </p>
        <template v-for="(f, i) in fields" :key="f.key">
          <div class="section-label" v-if="!i || fields[i - 1].group !== f.group">{{ f.group }}</div>
          <ApiKeySetting
            v-if="f.key === 'web_ui_api_key' && typeof original[f.key] === 'string'"
            :current="original[f.key]"
            @updated="updateKey"
          />
          <button
            v-else-if="f.section"
            class="menu-row section-jump"
            :aria-label="protectedSections[f.section].name"
            @click="configure(f.section)"
          >
            <span class="grow"
              >{{ protectedSections[f.section].name }}<small>{{ groupSummary(f.section) }}</small></span
            >
            <ChevronRight :size="16" />
          </button>
          <div v-else-if="f.readonly || !f.regular" class="kv">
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
            <LineField v-model="path" aria-label="监视目录" placeholder="监视目录的完整路径" />
            <div class="flex">
              <Choice
                v-model="pathMode"
                aria-label="监视目录保存方式"
                :items="[
                  ['1', '保存到默认目录'],
                  ['0', '保存到同一目录'],
                  ['custom', '自定义保存目录'],
                ]"
              /><button class="outline" @click="addPath"><Plus :size="15" />加入</button>
            </div>
            <LineField v-if="pathMode === 'custom'" v-model="save" placeholder="自定义保存目录" />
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
              choice: !!options(f.key),
              large: typeof draft[f.key] === 'number' && String(draft[f.key]).length > 9,
            }"
          >
            <span>{{ f.label }}</span>
            <Choice v-if="options(f.key)" v-model="draft[f.key]" :items="settingItems(f.key)" />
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
            <LineField v-else-if="f.key.endsWith('_path')" v-model="draft[f.key]" />
            <input
              v-else
              class="control"
              autocomplete="off"
              autocapitalize="off"
              spellcheck="false"
              v-model="draft[f.key]"
            />
          </label>
          <button
            v-if="showPassword && f.key === 'web_ui_username'"
            class="menu-row"
            @click="configure('password')"
          >
            修改登录密码<span class="grow" /><ChevronRight :size="16" />
          </button>
          <template
            v-if="
              f.key.startsWith('mail_notification_') && !fields[i + 1]?.key.startsWith('mail_notification_')
            "
          >
            <button class="menu-row accent" :disabled="ui.saving || !!mailHint" @click="sendTest">
              <Send :size="16" />发送测试邮件
            </button>
            <p class="explain" v-if="mailHint">{{ mailHint }}</p>
          </template>
        </template>
        <button
          v-if="showPassword && !fields.some((f) => f.key === 'web_ui_username')"
          class="menu-row"
          @click="configure('password')"
        >
          修改登录密码<span class="grow" /><ChevronRight :size="16" />
        </button>
        <button v-if="showCookies" class="menu-row" @click="openCookies">
          网站 Cookie<span class="grow" /><ChevronRight :size="16" />
        </button>
        <template v-if="showShutdown">
          <div class="section-label">服务</div>
          <button class="menu-row danger" :disabled="ui.saving || !!dirty.length" @click="shutdown">
            <Power :size="16" />关闭 qBittorrent
          </button>
          <p v-if="dirty.length" class="explain">请先保存或放弃设置更改。</p>
        </template>
      </template>
      <div v-if="!showing" class="settings-info">
        <button class="menu-row" aria-label="关于微风" @click="open('about')">
          <Info :size="17" />关于微风<span class="grow" /><small v-if="availableUpdate"
            >新版 {{ availableUpdate }}</small
          ><ChevronRight :size="16" />
        </button>
        <button class="menu-row" @click="leave"><LogOut :size="17" />退出登录</button>
      </div>
    </div>
    <div v-if="showing || dirty.length" class="panel-actions">
      <button class="outline" :disabled="ui.saving" @click="closePanel">
        {{ showing ? '返回' : '取消' }}
      </button>
      <button class="primary" :disabled="ui.saving || !dirty.length" aria-label="保存更改" @click="submit">
        保存更改{{ dirty.length ? ' · ' + dirty.length : '' }}
      </button>
    </div>
  </template>
</template>
<style>
.settings-caption.section-label {
  margin: 18px 0 4px;
}
.settings-caption h3 {
  font: inherit;
}
.settings-caption small {
  font-size: 12px;
  font-weight: 400;
}
.settings-groups,
.settings-info {
  display: grid;
}
.settings-info {
  margin-top: 15px;
  border-top: 1px solid var(--line);
}
.settings-home button.menu-row {
  min-height: 46px;
}
.desk .settings-groups,
.settings-info {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 32px;
}
.desk .settings-groups .menu-row:nth-last-child(2):nth-child(odd),
.settings-info .menu-row {
  border-bottom: 0;
}
.touch .settings-info {
  column-gap: 12px;
}
.touch .settings-info .menu-row {
  gap: 6px;
  justify-content: center;
  font-size: 14px;
  color: var(--body);
}
.touch .settings-info .grow,
.touch .settings-info .lucide-chevron-right {
  display: none;
}
@media (max-height: 640px) {
  .desk .settings-home button.menu-row {
    min-height: 40px;
    padding-block: 8px;
  }
}
.settings-groups .menu-row > .accent {
  color: var(--accent);
}
.section-jump.menu-row small:last-child {
  max-width: 100%;
}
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
