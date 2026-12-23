<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { Copy, Eye, EyeOff } from '@lucide/vue'
import { api, type QSettings } from './api.ts'
import { ask, run, ui, toast } from './store.ts'
import { copyText } from './clipboard.ts'

const props = defineProps<{ current: string }>()
const emit = defineEmits<{ updated: [value: string] }>()
const visible = ref(false)
let timer: ReturnType<typeof setTimeout>
let disposed = false
function conceal() {
  clearTimeout(timer)
  visible.value = false
}
function toggle() {
  if (visible.value) return conceal()
  visible.value = true
  timer = setTimeout(conceal, 30000)
}
onMounted(() => document.addEventListener('visibilitychange', conceal))
onUnmounted(() => {
  disposed = true
  conceal()
  document.removeEventListener('visibilitychange', conceal)
})
async function copy() {
  toast((await copyText(props.current)) ? '已复制 API 密钥，请妥善保管' : '复制失败，可以显示后长按复制')
}
async function readKey() {
  const { web_ui_api_key: key } = await api.get<QSettings>('app/preferences')
  if (typeof key !== 'string') throw new Error('服务未提供 API 密钥状态，请重新打开设置核对')
  return key
}
async function change(remove = false) {
  conceal()
  const previous = props.current
  const action = remove ? '删除' : previous ? '轮换' : '生成'
  const note = previous
    ? '当前密钥会立即失效，使用它的客户端将无法继续访问。'
    : '持有密钥的客户端可以管理 qB。请仅交给可信应用。'
  if (!(await ask(action + ' API 密钥？' + note, !!previous))) return
  await run(
    async () => {
      const latest = await readKey()
      if (disposed) return
      if (latest !== previous) {
        emit('updated', latest)
        throw new Error('API 密钥已变化，已刷新状态。请核对后再操作。')
      }
      let expected = ''
      if (remove) await api.post('app/deleteAPIKey')
      else {
        const data = await api.post<{ apiKey: string }>('app/rotateAPIKey')
        if (!data?.apiKey || typeof data.apiKey !== 'string' || data.apiKey === previous)
          throw new Error('未能确认新密钥，请重新打开设置核对。')
        expected = data.apiKey
      }
      emit('updated', expected)
      const saved = await readKey()
      emit('updated', saved)
      if (saved !== expected) throw new Error('qB 返回的密钥状态不同，请核对当前设置。')
    },
    '已' + action + ' API 密钥',
    false,
    false,
  )
}
</script>
<template>
  <section class="key-setting" aria-label="API 密钥">
    <div class="flex">
      <span>API 密钥</span><span class="grow sub">{{ current ? '已配置' : '未生成' }}</span>
      <template v-if="current">
        <button class="iconbtn" :aria-label="visible ? '隐藏密钥' : '显示密钥'" @click="toggle">
          <component :is="visible ? EyeOff : Eye" :size="17" />
        </button>
        <button class="iconbtn" aria-label="复制密钥" @click="copy"><Copy :size="16" /></button>
      </template>
    </div>
    <p class="mono wrap copy note" v-if="visible && current">{{ current }}</p>
    <div class="flex">
      <button class="text-link" :disabled="ui.saving" @click="change()">
        {{ current ? '轮换密钥' : '生成密钥' }}
      </button>
      <span class="grow" />
      <button class="text-link danger" v-if="current" :disabled="ui.saving" @click="change(true)">
        删除密钥
      </button>
    </div>
  </section>
</template>
<style scoped>
.key-setting {
  padding: 10px 0 6px;
  border-bottom: 1px solid var(--line);
  font-size: 14px;
}
.key-setting .sub {
  font-size: 12px;
}
.key-setting .text-link {
  min-height: 42px;
}
</style>
