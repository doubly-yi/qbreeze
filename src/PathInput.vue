<script setup lang="ts">
import { ref } from 'vue'
import { Folder, FolderOpen, ArrowUp, X, File } from '@lucide/vue'
import { api, errorText } from './api.ts'
import { prefs } from './store.ts'
import { useSubpage } from './navigation.ts'
import LineField from './LineField.vue'
const props = defineProps<{
  label: string
  placeholder?: string
  files?: boolean
  disabled?: boolean
  fileSuffix?: string
}>()
const path = defineModel<string>({ required: true })
const at = ref(''),
  entries = ref<{ name: string; type: string }[]>([]),
  loading = ref(false),
  error = ref('')
useSubpage(
  () => (at.value && !props.disabled ? '浏览服务器目录' : ''),
  () => {
    at.value = ''
  },
)
function base(p: string) {
  return p.replace(/[\\/]+$/, '')
}
async function browse(dir = '') {
  if (loading.value) return
  loading.value = true
  error.value = ''
  entries.value = []
  try {
    if (!dir) {
      const current = await api.get<string>('app/defaultSavePath')
      dir = (typeof current === 'string' && current) || prefs.value.save_path || '/'
    }
    at.value = dir
    const result = await api.get<any[]>('app/getDirectoryContent', {
      dirPath: dir,
      mode: props.files ? 'all' : 'dirs',
      withMetadata: true,
    })
    entries.value = result
      .map((x) => (typeof x === 'string' ? { name: x.split('/').pop(), type: 'dir' } : x))
      .filter((x) => !props.fileSuffix || x.type === 'dir' || x.name.toLowerCase().endsWith(props.fileSuffix))
      .sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name, 'zh-CN', { numeric: true }))
  } catch (e) {
    at.value = dir || prefs.value.save_path || '/'
    error.value = errorText(e)
  } finally {
    loading.value = false
  }
}
function pick(entry: { name: string; type: string }) {
  const p = base(at.value) + '/' + entry.name
  if (entry.type === 'dir') browse(p)
  else {
    path.value = p
    at.value = ''
  }
}
function parent() {
  const p = base(at.value).replace(/[\\/][^\\/]+$/, '')
  browse(!p ? '/' : p.match(/^[a-z]:$/i) ? p + '/' : p)
}
</script>
<template>
  <div class="form-field">
    <span>{{ label }}</span>
    <div class="flex">
      <LineField
        v-model="path"
        :aria-label="label"
        class="control"
        autocapitalize="off"
        spellcheck="false"
        :placeholder="placeholder || prefs.save_path || '服务器上的绝对路径'"
        :disabled="disabled"
      />
      <button
        type="button"
        class="outline"
        style="padding: 0 11px"
        aria-label="浏览服务器目录"
        @click="at ? (at = '') : browse(props.fileSuffix ? '' : path)"
        :disabled="disabled || loading"
      >
        <FolderOpen :size="18" />
      </button>
    </div>
    <div v-if="at && !disabled" class="path-picker" data-inline-page>
      <div class="flex">
        <button type="button" class="mini" @click="parent" aria-label="上级目录"><ArrowUp :size="16" /></button>
        <span class="grow wrap">{{ at }}</span>
        <button type="button" class="text-link" :disabled="loading" @click="browse()">默认目录</button>
        <button
          v-if="!fileSuffix"
          type="button"
          class="text-link"
          :disabled="!!error || loading"
          @click="
            () => {
              path = at
              at = ''
            }
          "
        >
          选此目录
        </button>
        <button type="button" class="mini" @click="at = ''" aria-label="收起目录"><X :size="16" /></button>
      </div>
      <div class="listing">
        <p v-if="error" class="alert">{{ error }}</p>
        <p v-else-if="!entries.length" class="note">{{ loading ? '正在读取…' : '没有可选内容' }}</p>
        <button v-for="entry in entries" :key="entry.name" type="button" class="menu-row" @click="pick(entry)">
          <component :is="entry.type === 'dir' ? Folder : File" :size="16" /><span>{{ entry.name }}</span>
        </button>
      </div>
    </div>
  </div>
</template>
<style>
.path-picker {
  border: 1px solid var(--edge);
  border-radius: 11px;
  padding: 6px 10px;
}
.path-picker .listing {
  max-height: 220px;
  overflow: auto;
  border-top: 1px solid var(--line);
  overscroll-behavior: contain;
}
.path-picker .listing .menu-row {
  min-height: 39px;
  font-size: 13px;
}
</style>
