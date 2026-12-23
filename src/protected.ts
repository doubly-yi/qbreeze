import type { QSettings } from './api.ts'
import { changes } from './api.ts'

export const protectedSections = {
  access: {
    name: '登录例外',
    hint: '命中的地址可以直接管理 qB。请核实反向代理和来源地址，避免向其他用户开放访问。',
    keys: ['bypass_local_auth', 'bypass_auth_subnet_whitelist_enabled', 'bypass_auth_subnet_whitelist'],
  },
  web: {
    name: 'WebUI 防护',
    hint: '建议保持各项防护开启。关闭后可能允许其他页面发起请求、嵌入界面或使用未验证的主机名。',
    keys: [
      'web_ui_clickjacking_protection_enabled',
      'web_ui_csrf_protection_enabled',
      'web_ui_host_header_validation_enabled',
    ],
  },
  headers: {
    name: '自定义 HTTP 响应头',
    hint: '每行填写一个响应头。更改会影响浏览器和反向代理，可能导致 WebUI 无法加载。',
    keys: ['web_ui_use_custom_http_headers_enabled', 'web_ui_custom_http_headers'],
  },
  requests: {
    name: '证书与请求防护',
    hint: '忽略证书错误或关闭请求防护可能暴露站点凭据和内网服务。建议验证证书并保留请求防护。',
    keys: ['ignore_ssl_errors', 'validate_https_tracker_certificate', 'ssrf_mitigation'],
  },
  programs: {
    name: '外部程序',
    hint: '命令在 qB 服务器上运行，可能影响文件和其他任务。只使用你信任的程序，核对路径和参数后再开启。',
    keys: [
      'autorun_on_torrent_added_enabled',
      'autorun_on_torrent_added_program',
      'autorun_enabled',
      'autorun_program',
      'python_executable_path',
    ],
  },
}
export type Section = keyof typeof protectedSections
export const protectedKeys = new Set(Object.values(protectedSections).flatMap((s) => s.keys))
export function sectionOf(key: string) {
  return (Object.keys(protectedSections) as Section[]).find((id) => protectedSections[id].keys.includes(key))
}
export function protectedConflicts(id: Section, original: QSettings, latest: QSettings) {
  return protectedSections[id].keys.some((k) => latest[k] !== original[k])
}
// qB returns a prefix even for one address. Don't let malformed entries disappear
// silently or let a host with a partial mask turn into a broader login exception.
export function normalizeSubnet(input: string) {
  const error = new Error('请检查白名单子网，使用完整 IP 或网络起始地址和前缀长度')
  const parts = input.split('/')
  let ip = parts[0]
  if (parts.length > 2 || (parts.length === 2 && !/^\d{1,3}$/.test(parts[1]))) throw error
  const v6 = ip.includes(':')
  const max = v6 ? 128 : 32
  const prefix = Number(parts[1] ?? max)
  if (prefix > max) throw error
  let units: string[]
  if (v6) {
    if (!/^[0-9a-f:.]+$/i.test(ip)) throw error
    try {
      ip = new URL('http://[' + ip + ']/').hostname.slice(1, -1)
    } catch {
      throw error
    }
    const [first, last] = ip.split('::')
    units = first ? first.split(':') : []
    if (last !== undefined) {
      const tail = last ? last.split(':') : []
      units.push(...Array(8 - units.length - tail.length).fill('0'), ...tail)
    }
  } else {
    units = ip.split('.')
    if (units.length !== 4 || units.some((n) => !/^(0|[1-9]\d{0,2})$/.test(n) || Number(n) > 255)) throw error
  }
  const bits = units
    .map((x) =>
      parseInt(x, v6 ? 16 : 10)
        .toString(2)
        .padStart(v6 ? 16 : 8, '0'),
    )
    .join('')
  if (bits.slice(prefix).includes('1')) throw error
  return ip + '/' + prefix
}
export function protectedPatch(id: Section, original: QSettings, draft: QSettings) {
  const patch = changes(original, draft, protectedSections[id].keys)
  for (const [key, value] of Object.entries(patch)) {
    if (!['string', 'boolean'].includes(typeof value) || typeof value !== typeof original[key])
      throw new Error('设置值无效')
    if (typeof value === 'string' && /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value))
      throw new Error('请移除控制字符')
    if (key === 'web_ui_custom_http_headers') {
      const lines = (value as string)
        .replace(/\r\n/g, '\n')
        .split('\n')
        .filter((line) => line.trim())
      if (lines.some((line) => !/^[!#$%&'*+\-.^_`|~a-zA-Z0-9]+:[^\r\n]*$/.test(line)))
        throw new Error('请检查响应头名称和分隔符，每行填写一个响应头')
      patch[key] = lines.join('\n')
    } else if (key === 'bypass_auth_subnet_whitelist') {
      patch[key] = [
        ...new Set(
          (value as string)
            .split(/[,\n]/)
            .map((s) => s.trim())
            .filter(Boolean)
            .map(normalizeSubnet),
        ),
      ].join('\n')
    } else if (typeof value === 'string') {
      if (/[\r\n]/.test(value)) throw new Error('命令或路径需在一行内填写')
      patch[key] = value.trim()
    }
  }
  const next = { ...original, ...patch }
  if (id === 'programs') {
    for (const k of ['autorun', 'autorun_on_torrent_added']) {
      if ((k + '_enabled' in patch || k + '_program' in patch) && next[k + '_enabled'] && !next[k + '_program'])
        throw new Error('启用外部程序前请先填写命令')
    }
  }
  if (id === 'access' && next.bypass_auth_subnet_whitelist_enabled && !next.bypass_auth_subnet_whitelist)
    throw new Error('请填写白名单子网，或关闭白名单选项')
  return changes(original, patch, protectedSections[id].keys)
}
export function passwordPatch(password: string, again: string) {
  if (password.length < 6) throw new Error('新密码至少需要 6 个字符')
  if (password !== again) throw new Error('两次输入的密码不一致')
  return { web_ui_password: password }
}
