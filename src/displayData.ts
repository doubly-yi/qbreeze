import { columns } from './columns.ts'
import { aliasHost, displayKey, readDisplay } from './display.ts'

type Display = ReturnType<typeof readDisplay>
type Density = { mobileDense: boolean; desktopDense: boolean }
type Fields = Record<string, unknown>
const prefix = 'qbreeze.display.v2.'
const record = (v: unknown): v is Fields => !!v && typeof v === 'object' && !Array.isArray(v)

// qB replaces each top-level key independently. A width or site can change on its
// own, but the ordered column list and the sort/direction pair must stay intact.
export function displayFields(display: Display, density: Density): Fields {
  const { theme, binary, refresh, sort, desc, columns, widths, aliases } = readDisplay(display)
  const result: Fields = { theme, binary, refresh, order: { sort, desc }, columns, ...density }
  for (const [column, width] of Object.entries(widths)) result['widths.' + column] = width
  for (const [host, alias] of Object.entries(aliases)) result['aliases.' + host] = alias
  return result
}
const defaults = displayFields(readDisplay({}), { mobileDense: false, desktopDense: false })
const fixed = new Set([...Object.keys(defaults), ...Object.keys(columns).map((k) => 'widths.' + k)])

export function isDisplayField(field: unknown): field is string {
  return (
    typeof field === 'string' &&
    (fixed.has(field) || (field.startsWith('aliases.') && aliasHost(field.slice(8))))
  )
}

export function displayKeys(hosts: string[], local: Fields, pending: Set<string>) {
  const names = new Set([...fixed, ...Object.keys(local), ...pending])
  for (const host of hosts) if (aliasHost(host)) names.add('aliases.' + host)
  return [displayKey, ...[...names].filter(isDisplayField).map((name) => prefix + name)]
}

function same(a: unknown, b: unknown) {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => v === b[i])
  if (record(a) && record(b))
    return (
      Object.keys(a).length === Object.keys(b).length &&
      Object.keys(a).every((k) => Object.hasOwn(b, k) && a[k] === b[k])
    )
  return a === b
}

export function changes(before: Fields, after: Fields) {
  return new Set(Object.keys({ ...before, ...after }).filter((field) => !same(before[field], after[field])))
}

export function displayPatch(local: Fields, pending: Set<string>) {
  const patch: Fields = {}
  // null deletes a qB key. An explicit reset must survive old backups and stale devices.
  for (const field of pending) if (isDisplayField(field)) patch[prefix + field] = local[field] ?? false
  return patch
}

export function restoreDisplay(
  data: unknown,
  keys: string[],
  local: Fields,
  pending: Set<string>,
  first: boolean,
) {
  if (!record(data)) throw new Error('无法读取显示偏好')
  const legacy = data[displayKey]
  if (legacy !== undefined && !record(legacy)) throw new Error('无法读取旧版显示偏好')
  const old = readDisplay(legacy)
  const fallback = legacy
    ? displayFields(old, { mobileDense: old.dense, desktopDense: old.dense })
    : first
      ? local
      : defaults
  const fields: Fields = {}
  const save = new Set(pending)
  for (const key of keys) {
    if (!key.startsWith(prefix)) continue
    const field = key.slice(prefix.length)
    const value = data[key] === undefined ? fallback[field] : data[key]
    if (value === undefined || (value === false && !Object.hasOwn(defaults, field))) continue
    fields[field] = value
    // Only migrate settings missing on qB, leaving the original manual backup intact.
    if (data[key] === undefined && (legacy || !same(value, defaults[field]))) save.add(field)
  }
  // Include edits made while the initial read was in flight, even a newly added site.
  for (const field of pending) {
    if (Object.hasOwn(local, field)) fields[field] = local[field]
    else delete fields[field]
    if (same(data[prefix + field], local[field] ?? false)) save.delete(field)
  }
  const widths: Fields = {},
    aliases: Fields = {}
  for (const [field, value] of Object.entries(fields)) {
    if (field.startsWith('widths.')) widths[field.slice(7)] = value
    if (field.startsWith('aliases.')) aliases[field.slice(8)] = value
  }
  const order = record(fields.order) ? fields.order : {}
  const display = readDisplay({ ...fields, widths, aliases, sort: order.sort, desc: order.desc })
  const density = { mobileDense: fields.mobileDense === true, desktopDense: fields.desktopDense === true }
  if (changes(fields, displayFields(display, density)).size) throw new Error('显示偏好格式无效')
  return { display, density, save }
}
