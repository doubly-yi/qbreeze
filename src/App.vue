<script setup lang="ts">
import { ref, onBeforeUnmount, onMounted, watch } from 'vue'
import {
  ui,
  connect,
  refresh,
  reconnect,
  login,
  mobile,
  openAdd,
  open,
  dismiss,
  cancelSelect,
  answer,
  allFiltered,
  detail,
  viewAdded,
} from './store.ts'
import { errorText } from './api.ts'
import { checkUpdates } from './updates.ts'
import Desktop from './Desktop.vue'
import Phone from './Phone.vue'
import MobileNav from './MobileNav.vue'
import Brand from './Brand.vue'
import { disableLeaving } from './motion.ts'
import Panels from './Panels.vue'
import Inspector from './Inspector.vue'
import { useMobileBack } from './back.ts'
import { useViewport } from './viewport.ts'
useMobileBack()
useViewport()
watch(
  () => ui.session === 'ready',
  () => void checkUpdates(),
  { once: true },
)
const username = ref(''),
  password = ref(''),
  loginError = ref(''),
  submitting = ref(false),
  dragging = ref(false)
const confirmCancel = ref<HTMLButtonElement>()
let confirmTrigger: HTMLElement | null = null
watch(
  () => ui.confirm,
  (msg) => {
    if (msg) confirmTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null
  },
)
watch(
  () => ui.confirm,
  (msg) => {
    if (msg) {
      confirmCancel.value?.focus({ preventScroll: true })
    } else {
      const trigger = confirmTrigger
      confirmTrigger = null
      if (trigger?.isConnected && !trigger.closest('[inert],[hidden]')) trigger.focus({ preventScroll: true })
    }
  },
  { flush: 'post' },
)
async function submit() {
  submitting.value = true
  loginError.value = ''
  try {
    await login(username.value, password.value)
    if (ui.session === 'login') loginError.value = '登录未生效，请检查浏览器 Cookie 设置'
  } catch (e) {
    loginError.value = errorText(e)
  } finally {
    submitting.value = false
    password.value = ''
  }
}
function key(e: KeyboardEvent) {
  if (e.isComposing || e.keyCode === 229) return
  if (e.key === 'Escape') {
    dismiss()
    return
  }
  if (ui.session !== 'ready' || ui.confirm || ui.panel || mobile.value) return
  if (
    e.target instanceof HTMLElement &&
    e.target.matches('input,textarea,select,[role=combobox],[contenteditable]')
  )
    return
  if (e.key === '/') {
    e.preventDefault()
    document.getElementById('task-search')?.focus()
  }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') {
    e.preventDefault()
    if (ui.selected.size) cancelSelect()
    allFiltered()
  }
  if (e.key === 'Delete' && ui.selected.size) {
    e.preventDefault()
    open('delete', [...ui.selected])
  }
}
function drag(e: DragEvent) {
  if (!e.dataTransfer?.types.includes('Files')) return
  e.preventDefault()
  dragging.value = ui.session === 'ready' && !ui.panel
}
function drop(e: DragEvent) {
  e.preventDefault()
  if (!dragging.value) return
  dragging.value = false
  const files = Array.from(e.dataTransfer?.files ?? []).filter((f) => /\.torrent$/i.test(f.name))
  if (files.length) openAdd('', files)
}
function leave(e: DragEvent) {
  if (!e.relatedTarget) dragging.value = false
}
onMounted(() => {
  connect()
  window.addEventListener('keydown', key)
  window.addEventListener('dragover', drag)
  window.addEventListener('drop', drop)
  window.addEventListener('dragleave', leave)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', key)
  window.removeEventListener('dragover', drag)
  window.removeEventListener('drop', drop)
  window.removeEventListener('dragleave', leave)
})
</script>
<template>
  <div class="login" v-if="ui.session === 'login'">
    <form @submit.prevent="submit">
      <Brand />
      <label class="form-field"
        >用户名<input
          v-model="username"
          name="username"
          autocomplete="username"
          class="control"
          autocapitalize="off"
          required
      /></label>
      <label class="form-field"
        >密码<input
          v-model="password"
          name="password"
          type="password"
          autocomplete="current-password"
          class="control"
          required
      /></label>
      <div v-if="loginError" role="alert" class="alert">{{ loginError }}</div>
      <button class="primary" :disabled="submitting">{{ submitting ? '登录中…' : '登录' }}</button>
    </form>
  </div>
  <div class="loading" v-else-if="ui.session !== 'ready'">
    <Brand />
    <p class="sub">{{ ui.problem || '正在连接 qBittorrent…' }}</p>
    <button v-if="ui.problem" class="soft" @click="reconnect">重新连接</button>
  </div>
  <template v-else>
    <button v-if="ui.problem" class="connection" @click="refresh(true)">{{ ui.problem }} · 点此重试</button>
    <div style="display: contents" :inert="!!(ui.panel || ui.confirm || (mobile && detail))">
      <Phone v-if="mobile" />
      <Desktop v-else>
        <Transition name="drawer" @before-leave="disableLeaving">
          <aside v-if="detail" class="inspector"><Inspector :key="detail.hash" :t="detail" /></aside>
        </Transition>
      </Desktop>
    </div>
    <Transition name="popup" @before-leave="disableLeaving">
      <Panels v-if="ui.panel || (detail && mobile)" />
    </Transition>
    <MobileNav v-if="mobile" />
    <div v-if="dragging" class="scrim" style="pointer-events: none">
      <div class="confirm-box"><h2>松开以添加种子文件</h2></div>
    </div>
    <Transition name="popup" @before-leave="disableLeaving">
      <div v-if="ui.confirm" class="scrim confirm-layer">
        <section
          role="alertdialog"
          aria-modal="true"
          aria-label="确认操作"
          class="confirm-box"
          @keydown.tab.prevent="
            ($event.target === confirmCancel
              ? (confirmCancel?.nextElementSibling as HTMLElement)
              : confirmCancel
            )?.focus()
          "
        >
          <h2>确认操作</h2>
          <p>{{ ui.confirm }}</p>
          <div class="pair">
            <button class="outline" ref="confirmCancel" @click="answer(false)">取消</button>
            <button :class="ui.confirmDanger ? 'danger-button' : 'primary'" @click="answer(true)">确认</button>
          </div>
        </section>
      </div>
    </Transition>
    <div
      v-if="ui.notice && !(ui.noticeTask && (ui.panel || ui.confirm || ui.selecting || (mobile && detail)))"
      role="status"
      class="notice"
    >
      {{ ui.notice }}
      <button v-if="ui.noticeTask" @click="viewAdded">查看任务</button>
    </div>
  </template>
</template>
