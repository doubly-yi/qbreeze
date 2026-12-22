export type Params = Record<string, string | number | boolean | null | undefined>
export type QSettings = Record<string, any>
export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}
const messages: Record<number, string> = {
  400: '参数无效，请检查输入',
  401: '需要重新登录',
  403: '访问被拒绝，请检查操作权限或登录状态',
  404: '找不到对应的资源或接口',
  405: '当前服务不支持此操作',
  409: '请求冲突，请检查任务是否重复或条件是否满足',
  413: '提交内容过大，请分批操作',
  415: '文件格式无效',
  422: '无法处理输入内容',
  429: '请求过于频繁，请稍后再试',
  500: 'qB 处理失败，请检查运行日志',
  502: '网关无法连接 qB',
  503: '服务暂不可用',
}
export function errorText(e: unknown) {
  return e instanceof Error ? e.message : '操作未完成，请稍后重试'
}
export function changes(original: QSettings, draft: QSettings, allowed: string[]): QSettings {
  const patch: QSettings = {}
  for (const k of allowed) {
    if (
      Object.hasOwn(original, k) &&
      Object.hasOwn(draft, k) &&
      draft[k] !== undefined &&
      JSON.stringify(original[k]) !== JSON.stringify(draft[k])
    )
      patch[k] = draft[k]
  }
  return patch
}
function append(form: URLSearchParams | FormData, params: Params) {
  for (const [k, v] of Object.entries(params)) {
    if (v == null) continue
    if (typeof v === 'number' && !Number.isFinite(v)) throw new Error('请输入有效数字')
    form.append(k, String(v))
  }
}
export const lines = (s: string) =>
  s
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean)
export function hashes(ids: string[]) {
  if (!ids.length || !ids.every((id) => /^(?:[a-f\d]{40}|[a-f\d]{64})$/i.test(id)))
    throw new Error('请选择有效任务')
  return [...new Set(ids)].join('|')
}
export interface Addition {
  urls: string
  files: File[]
  options: Params
  parsed?: { source: string; priorities: number[] }
}
type Transport = (input: string, opts: RequestInit) => Promise<Response>
export class Api {
  transport: Transport
  constructor(transport: Transport = (url, opts) => fetch(url, opts)) {
    this.transport = transport
  }
  async request<T = any>(
    path: string,
    method: 'GET' | 'POST',
    values: Params | FormData,
    binary = false,
    timeout = 20000,
  ): Promise<T> {
    if (!/^[a-z]+\/[a-zA-Z0-9]+$/.test(path)) throw new ApiError(0, '无效接口')
    let url = './api/v2/' + path
    let body: FormData | URLSearchParams | undefined
    if (values instanceof FormData) body = values
    else {
      const fields = new URLSearchParams()
      append(fields, values)
      if (method === 'POST') body = fields
      else if (fields.toString()) url += '?' + fields
    }
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeout)
    try {
      const res = await this.transport(url, {
        method,
        body,
        signal: controller.signal,
        credentials: 'same-origin',
        cache: 'no-store',
        mode: 'same-origin',
        redirect: 'error',
      })
      if (!res.ok) throw new ApiError(res.status, messages[res.status] || `服务返回错误 (${res.status})`)
      const mime = res.headers.get('content-type') || ''
      if (mime.includes('text/html')) throw new ApiError(0, '接口返回了网页，请检查 qB 地址和反向代理')
      if (binary) return (await res.blob()) as T
      const text = (await res.text()).trim()
      if (/^fails?\.?$/i.test(text)) throw new ApiError(400, 'qB 拒绝了请求，请检查参数')
      if (/^<(?:!doctype|html)/i.test(text)) throw new ApiError(0, '接口返回了网页，请检查 qB 地址')
      if (text && (mime.includes('json') || text[0] === '{' || text[0] === '[')) {
        try {
          return JSON.parse(text) as T
        } catch {
          throw new ApiError(0, 'qB 响应不完整，请重试')
        }
      }
      return text as T
    } catch (e) {
      if (e instanceof ApiError) throw e
      const why = controller.signal.aborted ? '请求超时' : '连接中断'
      throw new ApiError(0, why + (method === 'POST' ? '，请核对操作结果后再试' : '，请检查网络或服务状态'))
    } finally {
      clearTimeout(timer)
    }
  }
  get<T = any>(path: string, params: Params = {}) {
    return this.request<T>(path, 'GET', params)
  }
  post<T = any>(path: string, params: Params | FormData = {}) {
    return this.request<T>(path, 'POST', params)
  }
  async delete(ids: string[], deleteFiles: boolean) {
    if (typeof deleteFiles !== 'boolean') throw new Error('请选择是否删除文件')
    return this.post('torrents/delete', { hashes: hashes(ids), deleteFiles })
  }
  async add({ urls, files, options, parsed }: Addition) {
    const form = new FormData()
    const sources = lines(urls)
    if (!sources.length && !files.length) throw new Error('请添加下载链接或选择种子文件')
    if (parsed) {
      if (!parsed.source || sources.length + files.length !== 1 || !parsed.priorities.some((v) => v > 0))
        throw new Error('请检查来源并至少选择一个文件')
      form.append('urls', parsed.source)
      form.append('filePriorities', parsed.priorities.join(','))
    } else {
      if (sources.length) form.append('urls', sources.join('\n'))
      files.forEach((f, i) => form.append('torrents', f, `${i}-${f.name}`))
    }
    append(form, options)
    const result = await this.request('torrents/add', 'POST', form, false, 120000)
    const ids: string[] = Array.isArray(result.added_torrent_ids)
      ? result.added_torrent_ids.filter(
          (id: unknown) => typeof id === 'string' && /^(?:[a-f\d]{40}|[a-f\d]{64})$/i.test(id),
        )
      : []
    return {
      added: result.success_count ?? null,
      failed: result.failure_count ?? 0,
      pending: result.pending_count ?? 0,
      ids,
    }
  }
  async download(path: string, params: Params, filename: string, method: 'GET' | 'POST' = 'GET') {
    const data = await this.request<Blob>(path, method, params, true, 90000)
    if (!data.size) throw new Error('文件为空')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(data)
    link.download = filename.replace(/[\\/:*?"<>|]/g, '_')
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(link.href), 60000)
  }
}
export const api = new Api()
