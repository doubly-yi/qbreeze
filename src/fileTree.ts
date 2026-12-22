export interface RawFile {
  index: number
  name: string
  size: number
  progress: number
  priority: number
  availability?: number
  piece_range?: number[]
  is_seed?: boolean
}
export interface FileItem {
  name: string
  path: string
  folder: boolean
  size: number
  progress: number
  ids: number[]
  priority: number
  file?: RawFile
}
const compare = new Intl.Collator('zh-CN', { numeric: true })
export function entries(files: RawFile[], dir: string, query: string) {
  const nodes = new Map<string, FileItem>(),
    prefix = dir ? dir + '/' : ''
  const q = query.trim().toLowerCase()
  for (const f of files) {
    if (!f.name.startsWith(prefix)) continue
    const rest = f.name.slice(prefix.length)
    if (!rest.toLowerCase().includes(q)) continue
    const folder = !q && rest.includes('/')
    const name = folder ? rest.slice(0, rest.indexOf('/')) : rest
    const path = prefix + name
    let node = nodes.get(path)
    if (!node) {
      node = {
        name,
        path,
        folder,
        size: 0,
        progress: 0,
        priority: f.priority,
        ids: [],
        file: folder ? undefined : f,
      }
      nodes.set(path, node)
    }
    node.size += f.size
    node.progress += f.size * f.progress
    node.ids.push(f.index)
    if (node.priority !== f.priority) node.priority = -1
  }
  for (const node of nodes.values())
    node.progress = node.size ? node.progress / node.size : node.file?.progress || 0
  return [...nodes.values()].sort(
    (a, b) => Number(b.folder) - Number(a.folder) || compare.compare(a.name, b.name),
  )
}
export function renamePath(original: string, input: string) {
  const name = input.trim()
  if (!name || name === '.' || name === '..' || /[\\/\x00-\x1f]/.test(name))
    throw new Error('名称不能为空，也不能包含路径分隔符或控制字符')
  return original.slice(0, original.lastIndexOf('/') + 1) + name
}
export function pieces(states: number[], availability: number[], limit = 180) {
  const total = Math.min(states.length, limit)
  return Array.from({ length: total }, (_, i) => {
    const start = Math.floor((i * states.length) / total),
      end = Math.floor(((i + 1) * states.length) / total)
    let done = 0,
      partial = 0,
      available = 0
    for (let n = start; n < end; n++) {
      if (states[n] === 2) done++
      if (states[n] === 1) partial++
      available += availability[n] || 0
    }
    const count = end - start
    return {
      start,
      end: end - 1,
      done: done / count,
      partial: partial / count,
      availability: available / count,
    }
  })
}
