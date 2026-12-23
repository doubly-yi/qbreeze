import type { FileItem, RawFile } from './fileTree.ts'

interface Edit {
  original: RawFile
  priority: number
  remembered: number
}

function matches(file: RawFile | undefined, original: RawFile) {
  return file?.name === original.name && file.size === original.size
}

// Keep qB's latest snapshot separate from local intent. A draft belongs to
// one task detail and can outlive the file tab, but never goes to storage.
export class FilePlan {
  files: RawFile[] = []
  protected byId = new Map<number, RawFile>()
  private edits = new Map<number, Edit>()

  update(files: RawFile[], renamed?: Map<number, string>) {
    const next = new Map<number, RawFile>()
    if (!Array.isArray(files)) throw new Error('无法读取文件列表')
    for (const file of files) {
      if (
        !Number.isSafeInteger(file.index) ||
        file.index < 0 ||
        next.has(file.index) ||
        !file.name ||
        typeof file.name !== 'string' ||
        !Number.isFinite(file.size) ||
        file.size < 0 ||
        ![0, 1, 6, 7].includes(file.priority)
      )
        throw new Error('文件信息不完整，请刷新后再试')
      next.set(file.index, file)
    }
    const edits = new Map(this.edits)
    for (const [id, edit] of edits) {
      const file = next.get(id)
      let original = edit.original
      if (file && renamed?.get(id) === file.name && matches(this.byId.get(id), original)) {
        original = { ...original, name: file.name }
        edits.set(id, { ...edit, original })
      }
      // A refresh acknowledges only changes already visible on the same file.
      // Retain unresolved edits even if the server temporarily drops a row.
      if (edit.priority === original.priority) {
        if (!matches(file, original) || file?.priority !== original.priority) edits.delete(id)
      } else if (file?.priority === edit.priority && matches(file, original)) {
        edits.delete(id)
      }
    }
    this.byId = next
    this.files = files
    this.edits = edits
  }

  get pending() {
    let count = 0
    for (const edit of this.edits.values()) if (edit.priority !== edit.original.priority) count++
    return count
  }

  get conflict() {
    for (const [id, { original }] of this.edits) {
      const file = this.byId.get(id)
      if (!matches(file, original) || file?.priority !== original.priority) return true
    }
    return false
  }

  priority(id: number) {
    const file = this.byId.get(id)
    const edit = this.edits.get(id)
    return edit && matches(file, edit.original) ? edit.priority : (file?.priority ?? 0)
  }

  summary(ids: Iterable<number> = this.byId.keys()) {
    let count = 0,
      size = 0,
      priority = 0
    for (const id of ids) {
      const p = this.priority(id)
      if (!p) continue
      count++
      size += this.byId.get(id)!.size
      priority = !priority || priority === p ? p : -1
    }
    return { count, size, priority }
  }

  private change(ids: Iterable<number>, value: number | boolean) {
    if (this.conflict) return
    const edits = new Map(this.edits)
    for (const id of ids) {
      const original = this.byId.get(id)
      const current = this.priority(id)
      if (!original || (typeof value === 'number' && !current)) continue
      const remembered = current || this.edits.get(id)?.remembered || 1
      const priority = typeof value === 'number' ? value : value ? remembered : 0
      if (priority === original.priority && (priority || remembered === 1)) edits.delete(id)
      else edits.set(id, { original, priority, remembered })
    }
    this.edits = edits
  }

  check(ids: Iterable<number>, enabled: boolean) {
    this.change(ids, enabled)
  }

  setPriority(ids: Iterable<number>, priority: number) {
    if (![1, 6, 7].includes(priority)) throw new Error('请选择有效的文件优先级')
    this.change(ids, priority)
  }

  reset() {
    this.edits = new Map()
  }

  groups() {
    if (this.conflict) throw new Error('文件或优先级已变化，请取消改动后重新选择')
    // Start wanted files before skipping others. Never resend unchanged rows.
    const groups = []
    for (const priority of [1, 6, 7, 0]) {
      const ids = []
      for (const [id, edit] of this.edits)
        if (edit.priority === priority && edit.original.priority !== priority) ids.push(id)
      if (ids.length) groups.push({ priority, ids: ids.sort((a, b) => a - b) })
    }
    return groups
  }

  async apply(read: () => Promise<RawFile[]>, write: (ids: number[], priority: number) => Promise<void>) {
    this.update(await read())
    for (const { priority } of this.groups()) {
      // The previous readback also acts as preflight for the next group.
      const group = this.groups().find((g) => g.priority === priority)
      if (!group) continue
      try {
        await write(group.ids, priority)
      } catch (e) {
        // The server may have accepted some or all IDs despite a lost reply.
        this.update(await read())
        if (!this.pending) return
        throw e
      }
      this.update(await read())
    }
    // qB may acknowledge the POST before libtorrent reports the change.
    // Only repeat reads, never replay a write automatically.
    for (const delay of [150, 400, 850]) {
      if (!this.pending) return
      if (this.conflict) break
      await new Promise((resolve) => setTimeout(resolve, delay))
      this.update(await read())
    }
    if (this.pending) throw new Error(this.conflict ? '文件或优先级已变化' : '尚未确认全部文件改动')
  }
}

// The editor and its original file identities follow the same task as the plan.
export class FileDraft extends FilePlan {
  dir = ''
  query = ''
  limit = 100
  saveFailed = false
  batch?: { selected: Map<number, RawFile>; priority: number }
  edit?: { item: FileItem; source: Map<number, RawFile>; name: string; initial: string; error: string }

  get editing() {
    if (this.edit) return this.edit.name !== this.edit.initial
    return !!this.batch && (this.batch.selected.size > 0 || this.batch.priority !== 1)
  }

  get batchConflict() {
    if (!this.batch) return false
    for (const [id, original] of this.batch.selected) {
      const file = this.byId.get(id)
      if (!matches(file, original) || file?.priority !== original.priority || !this.priority(id)) return true
    }
    return false
  }

  // Keep the identity selected by the user, even across a temporary empty poll.
  chooseBatch(ids: Iterable<number>, add: boolean) {
    if (!this.batch || this.batchConflict || this.conflict) return
    const next = new Map(this.batch.selected)
    for (const id of ids) {
      if (!add) next.delete(id)
      else {
        const file = this.byId.get(id)
        if (file && this.priority(id)) next.set(id, file)
      }
    }
    this.batch.selected = next
  }
}

export const createFileDraft = () => new FileDraft()
