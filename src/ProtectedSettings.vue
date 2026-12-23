<script setup lang="ts">
import { computed, ref, onUnmounted } from 'vue'
import { Eye, EyeOff } from '@lucide/vue'
import { api, type QSettings } from './api.ts'
import { ask, run, report, ui, preferences } from './store.ts'
import { hidden, settings } from './settings.ts'
import {
  protectedSections,
  protectedPatch,
  protectedConflicts,
  passwordPatch,
  type Section,
} from './protected.ts'

const props = defineProps<{ section: Section | 'password'; original: QSettings }>()
const emit = defineEmits<{ back: []; saved: [values: QSettings] }>()
const id = props.section
const base = props.original
const group = id === 'password' ? null : protectedSections[id]
const fields = settings.filter((f) => f.section === id && Object.hasOwn(base, f.key))
const draft = ref<QSettings>(Object.fromEntries(fields.map((f) => [f.key, base[f.key]])))
const next = ref(''),
  again = ref('')
const visible = ref(new Set<string>())
const dirty = computed(() =>
  id === 'password' ? !!(next.value || again.value) : fields.some((f) => draft.value[f.key] !== base[f.key]),
)
defineExpose({ dirty, back })
const unsafe = !window.isSecureContext
const area = new Set([
  'web_ui_custom_http_headers',
  'bypass_auth_subnet_whitelist',
  'autorun_program',
  'autorun_on_torrent_added_program',
])
function hide() {
  visible.value.clear()
}
let disposed = false
document.addEventListener('visibilitychange', hide)
onUnmounted(() => {
  disposed = true
  document.removeEventListener('visibilitychange', hide)
})
async function back() {
  if (ui.saving) return
  if (!dirty.value || (await ask('放弃这组还没有保存的更改？', true))) emit('back')
}
async function submit() {
  if (ui.saving || !dirty.value) return
  ui.error = ''
  let patch: QSettings
  try {
    patch = id === 'password' ? passwordPatch(next.value, again.value) : protectedPatch(id, base, draft.value)
    if (!Object.keys(patch).length) throw new Error('没有实际更改')
  } catch (e) {
    report(e)
    return
  }
  const summary = fields
    .filter((f) => Object.hasOwn(patch, f.key))
    .map((f) => f.label + (typeof patch[f.key] === 'boolean' ? (patch[f.key] ? ' · 开启' : ' · 关闭') : ''))
    .join('\n')
  const message =
    id === 'password'
      ? '修改 WebUI 登录密码？使用旧密码的客户端下次登录时需更新凭据。'
      : '确认只保存以下设置？\n' + summary + '\n' + group?.hint
  if (!(await ask(message, true))) return
  const ok = await run(
    async () => {
      const latest = await api.get<QSettings>('app/preferences')
      if (
        base.web_ui_username !== latest.web_ui_username ||
        (id !== 'password' && protectedConflicts(id, base, latest))
      )
        throw new Error('这组设置已变化，请重新打开设置核对。')
      if (disposed) throw new Error('设置页面已关闭')
      await api.post('app/setPreferences', { json: JSON.stringify(patch) })
      if (id === 'password') {
        next.value = ''
        again.value = ''
        return
      }
      const after = await preferences()
      if (Object.keys(patch).some((k) => after[k] !== patch[k]))
        throw new Error('qB 返回的值与提交内容不同，请重新打开设置核对。')
    },
    id === 'password' ? '已提交新密码，下次登录请使用新密码' : '已保存' + group?.name,
    false,
    false,
  )
  if (ok && !disposed) {
    hide()
    emit('saved', id === 'password' ? {} : patch)
  }
}
</script>
<template>
  <form @submit.prevent="submit" autocomplete="off">
    <div class="panel-main" :inert="ui.saving">
      <p class="alert" v-if="unsafe">此页面没有使用安全连接。建议先切换到 HTTPS。</p>
      <div v-if="!group" class="stack">
        <p class="note">更改 qB 的 WebUI 登录密码。其他设备下次登录时也需使用新密码。</p>
        <div class="kv">
          <span>当前用户</span><strong>{{ base.web_ui_username }}</strong>
        </div>
        <label class="form-field"
          >新密码<input
            v-model="next"
            class="control"
            type="password"
            autocomplete="new-password"
            placeholder="至少 6 个字符"
            required
        /></label>
        <label class="form-field"
          >确认新密码<input
            v-model="again"
            class="control"
            type="password"
            autocomplete="new-password"
            required
        /></label>
      </div>
      <template v-else>
        <p class="note">{{ group.hint }}</p>
        <template v-for="f of fields" :key="f.key">
          <label v-if="typeof base[f.key] === 'boolean'" class="switch-row">
            <span>{{ f.label }}</span><input type="checkbox" class="switch" v-model="draft[f.key]" />
          </label>
          <div v-else class="protected-field">
            <div class="flex">
              <label :for="f.key" class="grow">{{ f.label }}</label>
              <button
                type="button"
                class="text-link"
                v-if="hidden.has(f.key) && base[f.key]"
                :aria-label="(visible.has(f.key) ? '隐藏' : '编辑') + f.label"
                @click="visible.has(f.key) ? visible.delete(f.key) : visible.add(f.key)"
              >
                <component :is="visible.has(f.key) ? EyeOff : Eye" :size="16" />{{
                  visible.has(f.key) ? '隐藏' : '查看或编辑'
                }}
              </button>
            </div>
            <p v-if="hidden.has(f.key) && base[f.key] && !visible.has(f.key)" class="explain">
              {{ draft[f.key] === base[f.key] ? '内容已隐藏' : '已更改，内容隐藏' }}
            </p>
            <textarea
              v-else-if="area.has(f.key)"
              :id="f.key"
              class="control mono"
              rows="4"
              v-model="draft[f.key]"
              spellcheck="false"
              autocapitalize="none"
              autocorrect="off"
              autocomplete="off"
              :placeholder="f.key === 'bypass_auth_subnet_whitelist' ? '每行一个 IP 地址或子网' : ''"
            />
            <input
              v-else
              :id="f.key"
              v-model="draft[f.key]"
              class="control"
              spellcheck="false"
              autocapitalize="none"
              autocomplete="off"
            />
          </div>
        </template>
      </template>
    </div>
    <div class="panel-actions">
      <button type="button" class="outline" :disabled="ui.saving" @click="back">
        {{ dirty ? '取消' : '返回' }}
      </button>
      <button class="primary" :disabled="ui.saving || !dirty">{{ group ? '保存此组' : '保存密码' }}</button>
    </div>
  </form>
</template>
<style scoped>
.toolbar strong {
  font-size: 15px;
}
.protected-field {
  font-size: 14px;
  padding: 13px 0 10px;
  border-bottom: 1px solid var(--line);
}
.protected-field .control {
  margin-top: 8px;
}
.protected-field .text-link {
  min-height: 42px;
}
.alert {
  margin-bottom: 12px;
}
</style>
