<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { TriangleAlert } from '@lucide/vue'
import { ui, all, target, preferences, report, run, closePanel, bytes, site } from './store.ts'
import { api, hashes } from './api.ts'
import { sharedCount, type Torrent } from './model.ts'
const files = ref(false),
  ready = ref(false)
const ids = [...ui.actionIds]
const shared = computed(() => sharedCount(all.value, new Set(ids)))
const total = computed(() => target.value.reduce((n, t) => n + t.size, 0))
const fromSelection = ui.selecting && ids.every((hash) => ui.selected.has(hash))
const valid = computed(
  () =>
    ready.value &&
    ids.length > 0 &&
    target.value.length === ids.length &&
    (!fromSelection || ids.every((hash) => ui.selected.has(hash))),
)
onMounted(async () => {
  try {
    const settings = await preferences()
    files.value = settings.delete_torrent_content_files === true
    ready.value = true
  } catch (e) {
    report(e)
  }
})
async function submit() {
  if (!valid.value || ui.saving) return
  const purge = files.value
  const reviewed = target.value.map(({ hash, name, added_on, save_path, content_path }) => ({
    hash,
    name,
    added_on,
    save_path,
    content_path,
  }))
  await run(
    async () => {
      if (purge) {
        // Use a POST read to avoid URL size limits on large selections.
        const current = await api.post<Torrent[]>('torrents/info', { hashes: hashes(ids) })
        const byId = new Map(current.map((t) => [t.hash, t]))
        if (
          ui.panel !== 'delete' ||
          !valid.value ||
          reviewed.some((t) => {
            const latest = byId.get(t.hash)
            return (
              !latest ||
              latest.name !== t.name ||
              latest.added_on !== t.added_on ||
              latest.save_path !== t.save_path ||
              latest.content_path !== t.content_path
            )
          })
        )
          throw new Error('所选任务或路径已变化，未删除。请重新选择并确认。')
      }
      await api.delete(ids, purge)
      if (ids.includes(ui.detail)) ui.detail = ''
    },
    purge ? '已提交任务及文件删除请求' : '已提交移除请求，保留硬盘文件',
  )
}
</script>
<template>
  <div class="panel-main">
    <h3>移除 {{ ids.length }} 项任务</h3>
    <p class="explain" style="margin: 7px 0 14px">所选内容合计 {{ bytes(total) }} · 请核对以下任务</p>
    <div class="review-list">
      <div v-for="t in target" :key="t.hash" class="review-item">
        <span class="wrap">{{ t.name }}</span><small
          >{{ t.sites.map(site).join(' · ') || '无站点' }} · {{ bytes(t.size) }}</small
        >
        <small v-if="files" class="wrap">{{ t.content_path || t.save_path }}</small>
      </div>
    </div>
    <p v-if="!ready" class="explain">正在读取 qB 删除偏好…</p>
    <p v-else-if="!valid" class="alert">部分任务已移除或不再符合筛选条件，请重新选择。</p>
    <label v-if="ready" class="switch-row">
      <span>同时删除硬盘文件<small>仅本次生效，保留 qB 的默认设置</small></span>
      <input
        type="checkbox"
        aria-label="同时删除硬盘文件"
        v-model="files"
        class="switch"
        :disabled="ui.saving"
      />
    </label>
    <p v-if="files" class="alert">
      <TriangleAlert :size="15" /> 将删除硬盘上的数据，此操作可能无法撤销。<strong v-if="shared"
        >还有 {{ shared }} 项未选任务使用相同内容路径。</strong
      >请确认没有其他任务共用文件。
    </p>
    <p v-else-if="ready" class="note">仅移除任务，保留硬盘上的文件。</p>
  </div>
  <div class="panel-actions">
    <button class="outline" @click="closePanel">取消</button>
    <button class="danger-button" :disabled="!valid || ui.saving" @click="submit">
      {{ files ? '确认删除 ' + ids.length + ' 项及文件' : '确认移除 ' + ids.length + ' 项' }}
    </button>
  </div>
</template>
<style>
.review-list {
  max-height: 33dvh;
  overflow: auto;
  border-block: 1px solid var(--line);
  margin-bottom: 10px;
}
.review-item {
  padding: 10px 0;
  border-bottom: 1px solid var(--line);
  line-height: 1.5;
}
.review-item:last-child {
  border-bottom: none;
}
.review-item small {
  display: block;
  color: var(--sub);
  margin-top: 3px;
  overflow-wrap: anywhere;
}
</style>
