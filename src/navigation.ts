import { computed, onScopeDispose, shallowReactive } from 'vue'
import type { Panel } from './store.ts'

export interface PanelFrame {
  id: number
  name: Panel
  command: string
  ids: string[]
}

export const frames = shallowReactive<PanelFrame[]>([])
export const currentFrame = computed(() => frames.at(-1))
let serial = 0
export function pushFrame(name: Panel, ids: string[], command: string) {
  if (currentFrame.value?.name === name) return
  frames.push({ id: ++serial, name, ids, command })
}

// Subpages live in the owning Vue component. Keep only a way to step back here.
// Never put draft values, searches or task identifiers in browser history.
interface Subpage {
  owner: number
  title: () => string
  back: () => void
}
const pages = shallowReactive<Subpage[]>([])
export function useSubpage(
  title: Subpage['title'],
  back: Subpage['back'],
  owner = currentFrame.value?.id ?? 0,
) {
  const page = { owner, title, back }
  pages.push(page)
  onScopeDispose(() => {
    const at = pages.indexOf(page)
    if (at >= 0) pages.splice(at, 1)
  })
}
const activePages = computed(() => pages.filter((p) => p.owner === (currentFrame.value?.id ?? 0) && p.title()))
export const subpage = computed(() => activePages.value.at(-1))
// Count only the active path, including open sections in a suspended parent.
export const pageDepth = computed(
  () =>
    frames.length +
    pages.filter((p) => (p.owner === 0 || frames.some((f) => f.id === p.owner)) && p.title()).length,
)
