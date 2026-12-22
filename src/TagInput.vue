<script setup lang="ts">
import { ref, computed } from 'vue'
import { X, Plus, Check } from '@lucide/vue'
import { db, facets, toggleValue } from './store.ts'
const tags = defineModel<string[]>({ required: true })
const p = defineProps<{ existingOnly?: boolean }>()
const query = ref(''),
  expanded = ref(false)
const choices = computed(() => {
  const used = facets.value.labels.map(([name]) => name).filter(Boolean)
  return [...new Set([...used, ...db.value.tags])].filter((v) =>
    v.toLowerCase().includes(query.value.toLowerCase().trim()),
  )
})
function enter(e: KeyboardEvent) {
  if (e.isComposing || e.keyCode === 229) return
  e.preventDefault()
  commit()
}
function commit() {
  if (p.existingOnly || !query.value.trim()) return
  const values = query.value
    .split(/[,，\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
  tags.value = [...new Set([...tags.value, ...values])]
  query.value = ''
}
</script>
<template>
  <div class="form-field">
    <div class="flex">
      标签<span class="grow" /><button
        class="text-link"
        type="button"
        style="min-height: 20px"
        v-if="choices.length > 6"
        @click="expanded = !expanded"
      >
        {{ expanded ? '收起' : '全部 ' + choices.length }}
      </button>
    </div>
    <div class="chips" v-if="tags.length">
      <button class="chip chosen" type="button" v-for="t in tags" :key="t" @click="toggleValue(tags, t)">
        {{ t }}<X :size="13" />
      </button>
    </div>
    <div class="flex">
      <input
        type="text"
        class="control"
        aria-label="标签"
        :placeholder="existingOnly ? '查找已有标签' : '查找标签，回车或点 + 新增'"
        v-model="query"
        @keydown.enter="enter"
      />
      <button
        type="button"
        v-if="!existingOnly && query.trim()"
        class="outline"
        aria-label="新增标签"
        @click="commit"
      >
        <Plus :size="16" />
      </button>
    </div>
    <div class="chips" style="max-height: 190px; overflow: auto">
      <button
        class="chip"
        type="button"
        v-for="v in choices.slice(0, expanded || query ? undefined : 6)"
        :key="v"
        :aria-pressed="tags.includes(v)"
        @click="
          () => {
            toggleValue(tags, v)
            query = ''
          }
        "
      >
        <Check :size="13" v-if="tags.includes(v)" />{{ v }}
      </button>
    </div>
  </div>
</template>
