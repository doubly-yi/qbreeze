<script setup lang="ts">
import { Play, Pause, Tags, Ellipsis, Trash2 } from '@lucide/vue'
import { ui, command, open } from './store.ts'
</script>
<template>
  <button
    class="navitem"
    :disabled="!ui.selected.size || ui.saving"
    @click="command('start', [...ui.selected])"
  >
    <Play :size="18" />启动
  </button>
  <button class="navitem" :disabled="!ui.selected.size || ui.saving" @click="command('stop', [...ui.selected])">
    <Pause :size="18" />停止
  </button>
  <button class="navitem" :disabled="!ui.selected.size" @click="open('organize', [...ui.selected])">
    <Tags :size="18" />整理
  </button>
  <button class="navitem" :disabled="!ui.selected.size" @click="open('actions', [...ui.selected])">
    <Ellipsis :size="18" />更多
  </button>
  <button class="navitem danger" :disabled="!ui.selected.size" @click="open('delete', [...ui.selected])">
    <Trash2 :size="18" />删除
  </button>
</template>
