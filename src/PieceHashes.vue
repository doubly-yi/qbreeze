<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { ChevronLeft, ChevronRight, Copy } from '@lucide/vue'
import { api, errorText } from './api.ts'
import { copyText } from './clipboard.ts'
import { toast } from './store.ts'

const props = defineProps<{ hash: string }>()
const values = shallowRef<string[]>([])
const showing = ref(false),
  loading = ref(false),
  error = ref('')
const index = ref<number | ''>(0)
const pageSize = 32
const page = computed(() => Math.floor((Number(index.value) || 0) / pageSize))
const offset = computed(() => page.value * pageSize)
const valid = computed(
  () =>
    index.value !== '' &&
    Number.isInteger(index.value) &&
    index.value >= 0 &&
    index.value < values.value.length,
)
const rows = computed(() => (valid.value ? values.value.slice(offset.value, offset.value + pageSize) : []))
async function toggle() {
  showing.value = !showing.value
  if (!showing.value || values.value.length || loading.value) return
  loading.value = true
  error.value = ''
  try {
    const data = await api.get<string[]>('torrents/pieceHashes', { hash: props.hash })
    if (!Array.isArray(data) || !data.every((v) => typeof v === 'string' && /^[a-f0-9]{40,64}$/i.test(v)))
      throw new Error('无法读取分片哈希')
    values.value = data
  } catch (e) {
    error.value = errorText(e)
  } finally {
    loading.value = false
  }
}
async function copy(hash: string) {
  toast((await copyText(hash)) ? '已复制分片哈希' : '请长按哈希复制')
}
</script>
<template>
  <button class="menu-row accent" :aria-expanded="showing" @click="toggle">
    {{ showing ? '收起分片哈希' : '查看分片哈希' }}
  </button>
  <template v-if="showing">
    <p v-if="error" class="alert">{{ error }}</p>
    <p v-else-if="loading" class="explain">正在读取…</p>
    <p v-else-if="!values.length" class="explain">当前种子没有可用的分片哈希。</p>
    <template v-else>
      <div class="flex">
        <button
          class="iconbtn"
          aria-label="上一页"
          :disabled="!valid || offset === 0"
          @click="index = offset - pageSize"
        >
          <ChevronLeft :size="17" />
        </button>
        <input
          class="control"
          v-model.number="index"
          type="number"
          inputmode="numeric"
          min="0"
          :max="values.length - 1"
          aria-label="分片编号"
        />
        <span class="sub">/ {{ values.length - 1 }}</span>
        <button
          class="iconbtn"
          aria-label="下一页"
          :disabled="!valid || offset + pageSize >= values.length"
          @click="index = offset + pageSize"
        >
          <ChevronRight :size="17" />
        </button>
      </div>
      <p class="explain">分片编号从 0 开始，输入编号定位到对应页。</p>
      <div class="kv" v-for="(value, i) in rows" :key="offset + i" :class="{ marked: index === offset + i }">
        <span>{{ offset + i }}</span><strong class="mono copy">{{ value }}</strong>
        <button class="mini" :aria-label="'复制分片哈希 ' + (offset + i)" @click="copy(value)">
          <Copy :size="14" />
        </button>
      </div>
    </template>
  </template>
</template>
<style scoped>
.marked {
  background: var(--tone);
}
.kv {
  gap: 8px;
  padding: 6px;
}
.kv strong {
  font-size: 12px;
  text-align: left;
}
.sub {
  flex: none;
  font-size: 13px;
}
.explain {
  margin-top: 6px;
}
</style>
