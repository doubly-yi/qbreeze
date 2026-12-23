<script setup lang="ts">
import { ref } from 'vue'
import {
  ArrowDownUp,
  ChartNoAxesColumn,
  Plus,
  LayoutGrid,
  Settings,
  Search,
  SlidersHorizontal,
} from '@lucide/vue'
import { vRail } from './motion.ts'
import { states } from './model.ts'
import { ui, filter, cancelSelect, rows, allFiltered, open, openAdd, number, options } from './store.ts'
import Brand from './Brand.vue'
import SearchBox from './SearchBox.vue'
import ActiveFilters from './ActiveFilters.vue'
import BatchButtons from './BatchButtons.vue'
import VirtualList from './VirtualList.vue'
import MobileTask from './MobileTask.vue'
const list = ref<InstanceType<typeof VirtualList>>()
</script>
<template>
  <header id="touch-top">
    <div v-if="ui.selecting" class="mobile-head selection-top">
      <button class="textbtn accent" @click="cancelSelect">取消</button>
      <strong>已选 {{ number(ui.selected.size) }} 项</strong>
      <button class="textbtn accent" @click="list?.selectViewport()">本屏</button>
    </div>
    <div v-else-if="ui.searching" class="mobile-head search-head">
      <SearchBox /><button
        class="textbtn accent"
        @click="
          () => {
            ui.searching = false
            filter.text = ''
          }
        "
      >
        取消
      </button>
    </div>
    <div v-else class="mobile-head">
      <Brand /><span class="grow" />
      <button class="iconbtn" aria-label="搜索" @click="ui.searching = true"><Search :size="21" /></button>
      <button
        class="textbtn select-trigger"
        @click="
          () => {
            ui.selecting = true
            ui.peek = ''
          }
        "
      >
        选择
      </button>
    </div>
    <div v-if="ui.selecting" class="group-sum">
      <span>当前结果 {{ number(rows.length) }} 项</span><span class="grow" />
      <button class="textbtn accent" @click="allFiltered">
        {{ ui.selected.size === rows.length ? '取消全选' : '选择全部结果' }}
      </button>
    </div>
    <template v-else>
      <div class="mobile-tabs">
        <div class="status-options" v-rail="filter.state">
          <button
            v-for="k in ['all', 'down', 'seed', 'stopped']"
            :key="k"
            :class="{ chosen: filter.state === k }"
            :aria-pressed="filter.state === k"
            @click="filter.state = k"
          >
            {{ states[k] }}<span v-if="filter.state === k">{{ number(rows.length) }}</span>
            <i v-if="filter.state === k" class="active-line" aria-hidden="true" />
          </button>
        </div>
        <button class="iconbtn filterbtn" aria-label="筛选与排序" @click="open('filters')">
          <SlidersHorizontal :size="18" />
        </button>
      </div>
      <ActiveFilters />
    </template>
  </header>
  <VirtualList ref="list" :height="options.dense ? 76 : 89" v-slot="{ t }">
    <MobileTask :key="t.hash" :t="t" />
  </VirtualList>
  <footer class="mobile-foot">
    <div v-if="ui.selecting" class="multi-foot"><BatchButtons /></div>
    <div v-else>
      <button class="navitem nav-on" @click="ui.scrollReset++"><ArrowDownUp :size="20" />传输</button>
      <button class="navitem" aria-label="全局概览" @click="open('global')">
        <ChartNoAxesColumn :size="21" />概览
      </button>
      <button class="main-plus" aria-label="添加任务" @click="openAdd()">
        <span><Plus :size="26" /></span>
      </button>
      <button class="navitem" @click="open('tools')"><LayoutGrid :size="20" />工具</button>
      <button class="navitem" @click="open('settings')"><Settings :size="21" />设置</button>
    </div>
  </footer>
</template>
