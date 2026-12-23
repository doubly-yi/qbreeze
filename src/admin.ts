import type { QSettings } from './api.ts'

/** Only defaults used outside the preference editor belong in the shared store. */
const shared = [
  'save_path',
  'temp_path',
  'temp_path_enabled',
  'auto_tmm_enabled',
  'add_stopped_enabled',
  'add_to_top_of_queue',
  'torrent_content_layout',
  'torrent_stop_condition',
  'queueing_enabled',
  'rss_processing_enabled',
  'rss_auto_downloading_enabled',
  'ssl_enabled',
]
export function publicPrefs(settings: QSettings) {
  return Object.fromEntries(
    shared.filter((key) => Object.hasOwn(settings, key)).map((key) => [key, settings[key]]),
  )
}

export function mailReady(settings: QSettings) {
  return (
    settings.mail_notification_enabled === true &&
    ['mail_notification_sender', 'mail_notification_email', 'mail_notification_smtp'].every(
      (key) => typeof settings[key] === 'string' && settings[key].trim().length > 0,
    )
  )
}

export type SiteCookie = {
  domain: string
  path: string
  name: string
  value: string
  expirationDate: number
}

const invalidCookie = '无法无损读取 qB 的 Cookie，已停用保存。'
const fields = ['domain', 'path', 'name', 'value', 'expirationDate']
// Qt's GET decodes raw cookie values as Latin-1 while POST encodes UTF-8.
// Decode reversibly, or refuse to replace the jar. Never log a raw value.
function decodeValue(value: string) {
  if (!/[^\x00-\x7f]/.test(value)) return value
  if (/[^\x00-\xff]/.test(value)) throw new Error(invalidCookie)
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
      Uint8Array.from(value, (c) => c.charCodeAt(0)),
    )
  } catch {
    throw new Error(invalidCookie)
  }
}
export function readCookies(data: unknown): SiteCookie[] {
  if (!Array.isArray(data)) throw new Error(invalidCookie)
  return data.map((row) => {
    if (
      !row ||
      typeof row !== 'object' ||
      Object.keys(row).some((k) => !fields.includes(k)) ||
      !fields.slice(0, 4).every((k) => typeof row[k] === 'string') ||
      !Number.isSafeInteger(row.expirationDate) ||
      /[^\x00-\xff]/.test(row.name)
    )
      throw new Error(invalidCookie)
    const { domain, path, name, value, expirationDate } = row
    return { domain, path, name, value: decodeValue(value), expirationDate }
  })
}

export function cookiePayload(rows: SiteCookie[]) {
  return JSON.stringify(
    rows.map(({ domain, path, name, value, expirationDate }) => ({
      domain,
      path,
      name,
      value,
      // qB creates a session cookie only if the field is absent. Zero is the Unix epoch.
      expirationDate: expirationDate === -1 ? undefined : expirationDate,
    })),
  )
}
export function sameCookies(a: SiteCookie[], b: SiteCookie[]) {
  if (a.length !== b.length) return false
  const sorted = (rows: SiteCookie[]) => rows.map((r) => cookiePayload([r])).sort()
  const left = sorted(a),
    right = sorted(b)
  return left.every((s, i) => s === right[i])
}

export function editCookie(list: SiteCookie[], index: number, draft: SiteCookie | null) {
  if (index < -1 || index >= list.length || !Number.isInteger(index) || (!draft && index < 0))
    throw new Error('请重新选择 Cookie')
  const result = list.slice()
  if (!draft) {
    result.splice(index, 1)
    return result
  }
  const row = { ...draft, domain: draft.domain.trim(), name: draft.name.trim(), path: draft.path.trim() }
  if (!/^\.?(?:[\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}_-]+)*|\[[\da-f:]+\]|[\da-f]*:[\da-f:]+)$/iu.test(row.domain))
    throw new Error('请填写站点域名，无需协议和端口')
  if (!/^\/[^;\x00-\x1f\x7f]*$/.test(row.path)) throw new Error('路径需以 / 开头')
  if (!/^[!#$%&'*+\-.^_`|~\da-z]+$/i.test(row.name)) throw new Error('请检查 Cookie 名称')
  if (/[\x00-\x1f\x7f;]/.test(row.value)) throw new Error('Cookie 值不能包含分号或控制字符')
  if (
    list.some(
      (c, i) =>
        i !== index &&
        c.domain.toLowerCase() === row.domain.toLowerCase() &&
        c.name === row.name &&
        c.path === row.path,
    )
  )
    throw new Error('同一域名和路径下已存在这个名称')
  if (index === -1) result.push(row)
  else result[index] = row
  return result
}
export function localDate(sec: number) {
  if (sec === -1) return ''
  const date = new Date(sec * 1000)
  if (!Number.isFinite(date.getTime())) throw new Error('请检查过期时间')
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 19)
}
export function unixDate(value: string) {
  if (!value) return -1
  const seconds = new Date(value).getTime() / 1000
  if (!Number.isInteger(seconds) || localDate(seconds) !== (value.length === 16 ? value + ':00' : value))
    throw new Error('请检查过期时间')
  return seconds
}

export function pluginSource(input: string) {
  const source = input.trim()
  const message = '请输入单个可信插件的 HTTPS 地址或服务器上的 .py 绝对路径'
  let label = source
  if (/[|\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(source)) throw new Error(message)
  if (/^https:\/\//i.test(source)) {
    let url: URL
    try {
      url = new URL(source)
    } catch {
      throw new Error(message)
    }
    if (url.username || url.password || !url.hostname || source.includes('\\')) throw new Error(message)
    label = url.origin + url.pathname
  } else if (!/^(?:\/(?!\/)|[a-z]:[\\/]).+\.py$/i.test(source)) {
    throw new Error(message)
  }
  const file = label.split(/[\\/]/).pop() || ''
  const name = /\.py$/i.test(file) ? file.slice(0, -3) : ''
  return { source, label, name }
}
