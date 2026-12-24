import { columns, defaultColumns } from './columns.ts'
import type { Aliases } from './model.ts'

export const displayKey = 'qbreeze.display.v1'
export function minWidth(key: string) {
  return key === 'name' ? 165 : Math.max(64, columns[key].length * 13 + 23)
}
export function aliasHost(host: string) {
  return /^[a-z0-9.[\]:_-]{1,253}$/i.test(host) && host !== '__proto__'
}
export function readDisplay(input: unknown) {
  const raw = input && typeof input === 'object' ? (input as Record<string, any>) : {}
  const valid = Array.isArray(raw.columns)
    ? raw.columns.filter((k: unknown) => typeof k === 'string' && k !== 'name' && Object.hasOwn(columns, k))
    : null
  const aliases: Aliases = {}
  const widths: Record<string, number> = {}
  for (const [key, width] of Object.entries(raw.widths || {})) {
    if (Object.hasOwn(columns, key) && typeof width === 'number' && width >= minWidth(key) && width <= 1200)
      widths[key] = Math.round(width)
  }
  for (const [key, value] of Object.entries(raw.aliases || {})) {
    if (aliasHost(key) && typeof value === 'string' && value.trim()) aliases[key] = value.trim().slice(0, 32)
  }
  return {
    theme: raw.theme === 'dark' ? 'dark' : raw.theme === 'light' ? 'light' : 'auto',
    columns: valid ? ['name', ...new Set<string>(valid)] : [...defaultColumns],
    binary: raw.binary === true,
    dense: raw.dense === true,
    overviewCollapsed: raw.overviewCollapsed === true,
    refresh: [0, 1000, 2000, 3000, 5000, 10000, 30000].includes(raw.refresh) ? Number(raw.refresh) : 0,
    sort: typeof raw.sort === 'string' && Object.hasOwn(columns, raw.sort) ? (raw.sort as string) : 'added_on',
    desc: raw.desc !== false,
    aliases,
    widths,
  }
}

// Configuration keys are DNS names. Only a whole label can be stripped.
export function configuredName(host: string, names: Aliases) {
  let candidate = host.toLowerCase().replace(/\.$/, '')
  if (!/^[a-z0-9.-]+$/.test(candidate) || /^[.\d]+$/.test(candidate)) return ''
  while (candidate.includes('.')) {
    if (Object.hasOwn(names, candidate)) return names[candidate]
    candidate = candidate.slice(candidate.indexOf('.') + 1)
  }
  return ''
}
