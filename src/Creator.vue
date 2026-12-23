<script setup lang="ts">
import Choice from './Choice.vue'
import { ref, reactive, shallowRef } from 'vue'
import { Download, Trash2, Plus, ArrowLeft } from '@lucide/vue'
import { api, lines } from './api.ts'
import { ui, bytes, ask, run, report, protectChanges } from './store.ts'
import { useSubpage } from './navigation.ts'
import { percent } from './model.ts'
import { usePoll } from './poll.ts'
import PathInput from './PathInput.vue'

interface Task {
  taskID: string
  sourcePath: string
  progress: number
  status: string
  errorMessage?: string
  pieceSize: number
}
const tasks = shallowRef<Task[]>([]),
  showing = ref(false)
const states: Record<string, string> = {
  Finished: '制作完成',
  Queued: '排队中',
  Running: '制作中',
  Failed: '制作失败',
}
const form = reactive({
  sourcePath: '',
  format: 'hybrid',
  pieceSize: 0,
  comment: '',
  source: '',
  trackers: '',
  urlSeeds: '',
  private: false,
  startSeeding: false,
  torrentFilePath: '',
})
let initial = JSON.stringify(form)
protectChanges(() => JSON.stringify(form) !== initial)
useSubpage(
  () => (showing.value ? '制作记录' : ''),
  () => {
    showing.value = false
  },
)
const { error, reload } = usePoll(async () => {
  tasks.value = await api.get('torrentcreator/status')
}, 4000)
async function create() {
  if (form.startSeeding && !(await ask('制作完成后，qB 会将源文件作为新任务开始做种。确定继续？'))) return
  if (
    await run(
      () =>
        api.post('torrentcreator/addTask', {
          ...form,
          sourcePath: form.sourcePath.trim(),
          torrentFilePath: form.torrentFilePath.trim() || undefined,
          trackers: lines(form.trackers).join('|'),
          urlSeeds: lines(form.urlSeeds).join('|'),
        }),
      '已提交制种请求',
      false,
      false,
    )
  ) {
    initial = JSON.stringify(form)
    showing.value = true
    await reload()
  }
}
async function download(t: Task) {
  try {
    await api.download(
      'torrentcreator/torrentFile',
      { taskID: t.taskID },
      (t.sourcePath.split(/[\\/]/).filter(Boolean).pop() || 'file') + '.torrent',
    )
  } catch (e) {
    report(e)
  }
}
async function remove(t: Task) {
  if (await ask('从制作列表移除此记录？如需保存种子，请先下载。', true)) {
    if (
      await run(
        () => api.post('torrentcreator/deleteTask', { taskID: t.taskID }),
        '已移除制种记录',
        false,
        false,
      )
    )
      await reload()
  }
}
const pieceSizes = [
  [0, '自动'],
  ...Array.from(
    { length: 11 },
    (_, i) => [2 ** (i + 14), i < 6 ? 2 ** (i + 4) + ' KiB' : 2 ** (i - 6) + ' MiB'] as const,
  ),
] as const
</script>
<template>
  <template v-if="showing">
    <div class="panel-main">
      <button class="text-link" @click="showing = false"><ArrowLeft :size="15" />返回制作</button>
      <p class="alert" v-if="error">{{ error }}</p>
      <p class="note" v-if="!tasks.length">暂无制种记录</p>
      <div class="menu-row" v-for="t in tasks" :key="t.taskID">
        <span class="grow copy"
          >{{ t.sourcePath }}
          <small
            >{{ states[t.status] || t.status }} {{ t.status === 'Running' ? percent(t.progress / 100) : '' }}
            {{ t.pieceSize ? bytes(t.pieceSize) : '' }}</small
          >
          <small class="danger" v-if="t.errorMessage">{{ t.errorMessage }}</small>
        </span>
        <button class="iconbtn" aria-label="下载种子" v-if="t.status === 'Finished'" @click="download(t)">
          <Download :size="17" />
        </button>
        <button class="iconbtn sub" aria-label="移除制种记录" @click="remove(t)"><Trash2 :size="16" /></button>
      </div>
    </div>
  </template>
  <form v-else :inert="ui.saving" @submit.prevent="create">
    <div class="panel-main stack">
      <button type="button" class="text-link" @click="showing = true">制作记录 · {{ tasks.length }}</button>
      <PathInput label="源文件或目录" v-model="form.sourcePath" files />
      <div class="pair">
        <label class="form-field"
          >种子格式<Choice
            v-model="form.format"
            :items="[
              ['hybrid', '混合'],
              ['v1', 'v1'],
              ['v2', 'v2'],
            ]"
        /></label>
        <label class="form-field">分片大小<Choice v-model="form.pieceSize" :items="pieceSizes" /></label>
      </div>
      <label class="form-field"
        >Tracker 地址<textarea
          class="control"
          rows="3"
          v-model="form.trackers"
          placeholder="每行一个地址"
          autocapitalize="off"
          spellcheck="false"
        />
      </label>
      <label class="switch-row">私有种子<input class="switch" type="checkbox" v-model="form.private" /></label>
      <label class="switch-row"
        >制作完成后开始做种<input class="switch" type="checkbox" v-model="form.startSeeding"
      /></label>
      <details>
        <summary>更多选项</summary>
        <div class="stack">
          <label class="form-field"
            >种子文件路径<input
              class="control"
              v-model="form.torrentFilePath"
              placeholder="留空后可在制作记录下载"
              autocapitalize="off"
          /></label>
          <label class="form-field"
            >Web 种子<textarea class="control" v-model="form.urlSeeds" placeholder="每行一个地址" />
          </label>
          <label class="form-field">来源标识<input class="control" v-model="form.source" /></label>
          <label class="form-field">注释<textarea class="control" v-model="form.comment" /></label>
        </div>
      </details>
    </div>
    <div class="panel-actions">
      <button class="primary" :disabled="ui.saving || !form.sourcePath.trim()">
        <Plus :size="16" />开始制作
      </button>
    </div>
  </form>
</template>
