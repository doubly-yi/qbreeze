<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted, shallowReactive } from 'vue'
import { api } from './api.ts'
import { ui, target, run, report, ask, closePanel, protectChanges } from './store.ts'

const fields = [
  { key: 'ssl_certificate', label: '证书文件', kind: 'CERTIFICATE' },
  { key: 'ssl_private_key', label: '私钥文件', kind: '(?:RSA |EC )?PRIVATE KEY' },
  { key: 'ssl_dh_params', label: 'DH 参数文件', kind: 'DH PARAMETERS' },
] as const
type Param = (typeof fields)[number]['key']
type Bundle = Record<Param, string>
const files = shallowReactive<Partial<Record<Param, File>>>({})
const hash = ui.actionIds[0]
const task = computed(() => target.value.find((t) => t.hash === hash))
const secure = window.isSecureContext
const loaded = ref(false),
  configured = ref(false)
const ready = computed(() => !!task.value && loaded.value && fields.every((f) => files[f.key]))
let previous = '',
  disposed = false
async function status() {
  // Never place server PEMs in reactive state, storage, notifications or logs.
  const bundle = await api.get<Bundle>('torrents/SSLParameters', { hash })
  if (!fields.every((f) => typeof bundle?.[f.key] === 'string')) throw new Error('无法读取种子证书状态')
  const entries = fields.map((f) => bundle[f.key])
  const stamp = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(entries)))
  return {
    stamp: Array.from(new Uint8Array(stamp)).join(','),
    configured: entries.some(Boolean),
    complete: entries.every(Boolean),
    certificate: bundle.ssl_certificate,
    dh: bundle.ssl_dh_params,
  }
}
onMounted(async () => {
  if (!secure || !task.value) return
  try {
    const current = await status()
    previous = current.stamp
    configured.value = current.configured
    loaded.value = true
  } catch (e) {
    if (!disposed) report(e)
  }
})
protectChanges(() => fields.some((f) => !!files[f.key]))
onUnmounted(() => {
  disposed = true
})
function pick(event: Event, key: Param) {
  files[key] = (event.target as HTMLInputElement).files?.[0]
  ui.error = ''
}
const compact = (s: string) => s.replace(/\s/g, '')
async function submit() {
  if (!ready.value || ui.saving) return
  const title = task.value!.name
  if (
    !(await ask(
      (configured.value
        ? '覆盖当前任务已保存的证书、私钥与 DH 参数？'
        : '为当前任务设置 SSL 证书、私钥与 DH 参数？') +
        '\n' +
        title,
      true,
    ))
  )
    return
  await run(
    async () => {
      const bundle = {} as Bundle
      for (const f of fields) {
        const file = files[f.key]!
        if (file.size > 1024 * 1024) throw new Error(f.label + '不能超过 1 MiB')
        const text = (await file.text()).trim()
        const format = new RegExp(
          '^-----BEGIN (' + f.kind + ')-----\\s+[a-zA-Z0-9+/=\\s]+\\s+-----END \\1-----$',
        )
        if (!format.test(text)) throw new Error('请检查' + f.label + '，需要单个未加密的 PEM 文件')
        bundle[f.key] = text + '\n'
      }
      const current = await status()
      if (disposed || !task.value || task.value.name !== title || previous !== current.stamp)
        throw new Error('任务或证书已变化，请重新打开核对')
      await api.post('torrents/setSSLParameters', { hash, ...bundle })
      const saved = await status()
      if (
        !saved.complete ||
        compact(saved.certificate) !== compact(bundle.ssl_certificate) ||
        compact(saved.dh) !== compact(bundle.ssl_dh_params)
      )
        throw new Error('证书状态跟提交内容不同，请重新打开核对')
    },
    '已保存种子 SSL 证书',
    true,
    false,
  )
}
</script>
<template>
  <div class="panel-main stack">
    <p v-if="!task" class="alert">此任务已经移除。</p>
    <p v-else-if="!secure" class="note">请通过 HTTPS 或本机地址打开，避免明文传输私钥。</p>
    <p v-else-if="!loaded" class="explain">{{ ui.error ? '无法确认当前配置。' : '正在读取证书状态…' }}</p>
    <template v-else>
      <strong class="wrap">{{ task.name }}</strong>
      <p class="note">
        {{ configured ? '已有配置，保存会替换原有文件。' : '尚未配置。' }}仅用于当前 SSL 种子，不影响 WebUI 的
        HTTPS 证书。请选择未加密的 PEM 文件。
      </p>
      <label class="form-field" v-for="f in fields" :key="f.key"
        >{{ f.label }}
        <input
          type="file"
          class="control"
          :disabled="ui.saving"
          :aria-label="f.label"
          @change="pick($event, f.key)"
        />
      </label>
    </template>
  </div>
  <div class="panel-actions">
    <button class="outline" :disabled="ui.saving" @click="closePanel">取消</button>
    <button class="primary" :disabled="ui.saving || !ready" @click="submit">保存证书</button>
  </div>
</template>
