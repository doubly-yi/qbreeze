import { type Page } from '@playwright/test'
export const id = (n: number) => n.toString(16).padStart(40, '0')
export const title = '山海之间 S02E06 · 峡湾.2160p.WEB-DL.H265-Atlas.mkv'
export function jobs() {
  const names = [
    title,
    'Ubuntu 24.04.2 Desktop amd64.iso',
    '北纬六十度 S01E03 1080p.WEB-DL.mkv',
    '夜航船 · 无损原声集 [FLAC]',
    '行星漫游指南 S01E02 · 4K HDR.mkv',
    'Blender Studio — Spring 4K.mov',
    '东京街角 · 雨夜 2160p HDR10.mkv',
    '微观世界 S01E08 - TrueHD.7.1.mkv',
  ]
  const hosts = ['aurora', 'green', 'polar', 'mori', 'aurora', 'northwind', 'cloud', 'polar']
  const tags = ['纪录片, 高清', '镜像', '剧集, 高清', '音乐, 辅种', '保种, 纪录片', '素材', '已整理', '剧集']
  return Array.from({ length: 2098 }, (_, i) => {
    const hash = id(i + 1),
      j = i % names.length
    const progress = [0.684, 0.421, 0.175, 1, 1, 1, 0.582, 1][j]
    const size = [18.6, 5.9, 3.64, 1.28, 9.42, 4.71, 12.8, 33.4][j] * 1e9
    return {
      hash,
      name: names[j] + (i >= names.length ? ' ' + i : ''),
      tracker: `https://${hosts[j]}.example/secret/announce`,
      tags: tags[j],
      state: [
        'downloading',
        'downloading',
        'downloading',
        'uploading',
        'uploading',
        'stalledUP',
        'stoppedDL',
        'missingFiles',
      ][j],
      category: j === 1 ? '软件' : '影视',
      added_on: 1790000000 - i,
      progress,
      size,
      total_size: size,
      completed: size * progress,
      amount_left: size * (1 - progress),
      dlspeed: [16.8e6, 8.6e6, 4.2e6][j] || 0,
      upspeed: [482000, 324000, 100000, 2600000, 865000, 0, 0, 0][j],
      uploaded: [1.15, 0.05, 0.24, 4.38, 17.52, 3.49, 7.19, 10.4][j] * 1e9,
      ratio: [0.09, 0.02, 0.14, 3.42, 1.86, 0.74, 1.21, 0.31][j],
      eta: 349 + j * 30,
      save_path: '/demo',
      content_path: '/demo/' + i,
      seq_dl: false,
      dl_limit: -1,
      up_limit: -1,
      has_metadata: true,
      magnet_uri: 'magnet:?xt=urn:btih:' + hash,
    }
  })
}
// qB accepts a POST body to read a long list of preference keys without putting hosts in the URL.
export const isWrite = (call: { method: string; path: string }) =>
  call.method === 'POST' && call.path !== 'clientdata/load'
export async function mock(
  page: Page,
  options = { auth: true, deleteFiles: false },
  clientData: Record<string, unknown> = {},
) {
  await page.route('https://api.github.com/**', (r) =>
    r.fulfill({ json: { tag_name: 'v0.3.4', draft: false, prerelease: false } }),
  )
  let auth = options.auth
  const rows = jobs()
  const calls: { path: string; body: string; method: string }[] = []
  const categories: Record<string, object> = {
    影视: { name: '影视', savePath: '/demo/影视' },
    软件: { name: '软件', savePath: '/demo/软件' },
  }
  const rates: Record<string, number> = {}
  const tags = new Set(['纪录片', '镜像', '高清', '剧集', '音乐', '辅种', '保种', '已整理', '素材'])
  let alt = false
  const prefs = {
    delete_torrent_content_files: options.deleteFiles,
    save_path: '/demo',
    auto_tmm_enabled: false,
    queueing_enabled: true,
    add_stopped: false,
    dl_limit: 0,
    up_limit: 0,
    dht: true,
    web_ui_port: 8080,
    alternative_webui_enabled: true,
    alternative_webui_path: '/ui',
    max_connec: 500,
  }
  const trackers: Record<string, string[]> = {}
  for (const t of rows) (trackers[t.tracker] ??= []).push(t.hash)
  trackers['udp://secondary.example:80/announce'] = [id(1), id(4)]
  await page.route('**/api/v2/**', async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      path = url.pathname.split('/api/v2/')[1],
      body = req.postData() || ''
    calls.push({ path, body, method: req.method() })
    const p = new URLSearchParams(body)
    const ok = (v: unknown) =>
      route.fulfill(typeof v === 'string' ? { body: v, contentType: 'text/plain' } : { json: v })
    if (path === 'auth/login') {
      auth = p.get('password') === 'demo'
      return ok(auth ? 'Ok.' : 'Fails.')
    }
    if (!auth) return route.fulfill({ status: 403, body: 'Forbidden' })
    if (path === 'auth/logout') auth = false
    if (path === 'clientdata/load') {
      const keys: string[] = JSON.parse(p.get('keys') || url.searchParams.get('keys') || '[]')
      return ok(
        Object.fromEntries(keys.filter((k) => Object.hasOwn(clientData, k)).map((k) => [k, clientData[k]])),
      )
    }
    if (path === 'clientdata/store') {
      Object.assign(clientData, JSON.parse(p.get('data')!))
      return route.fulfill({ status: 204 })
    }
    if (path === 'app/preferences') return ok(prefs)
    if (path === 'app/setPreferences') Object.assign(prefs, JSON.parse(p.get('json')!))
    if (path === 'app/version') return ok('v5.2.3')
    if (path === 'app/webapiVersion') return ok('2.15.1')
    if (path === 'torrents/createCategory' || path === 'torrents/editCategory') {
      const name = p.get('category')!
      categories[name] = { name, savePath: p.get('savePath') }
    }
    if (path === 'torrents/categories') return ok(categories)
    if (path === 'torrents/tags') return ok([...tags])
    if (path === 'torrents/createTags' || path === 'torrents/deleteTags') {
      for (const t of p.get('tags')!.split(',')) {
        if (path === 'torrents/createTags') tags.add(t)
        else tags.delete(t)
      }
      return ok('')
    }
    if (path === 'torrents/count') return ok(String(rows.length))
    if (path === 'torrents/info') return ok(rows.filter((t) => p.get('hashes')?.split('|').includes(t.hash)))
    if (path === 'transfer/speedLimitsMode') return ok(alt ? '1' : '0')
    if (path === 'transfer/toggleSpeedLimitsMode') alt = !alt
    if (path === 'transfer/setSpeedLimitsMode') alt = p.get('mode') === '1'
    if (/^(transfer|torrents)\/set(Up|Down)loadLimit$/.test(path))
      rates[path.replace('/setU', '/u').replace('/setD', '/d')] = Number(p.get('limit'))
    if (/^transfer\/(up|down)loadLimit$/.test(path)) return ok(String(rates[path] || 0))
    if (/^torrents\/(up|down)loadLimit$/.test(path))
      return ok(
        Object.fromEntries(
          p
            .get('hashes')!
            .split('|')
            .map((h) => [h, rates[path]]),
        ),
      )
    if (path === 'sync/maindata') {
      return ok({
        rid: 1,
        full_update: true,
        server_state: {
          refresh_interval: 6000,
          use_alt_speed_limits: alt,
          connection_status: 'connected',
          dl_info_speed: 29600000,
          up_info_speed: 7700000,
          dl_rate_limit: rates['transfer/downloadLimit'] || 0,
          up_rate_limit: rates['transfer/uploadLimit'] || 0,
          free_space_on_disk: 3e12,
        },
        torrents: Object.fromEntries(rows.map((r) => [r.hash, r])),
        trackers,
        tags: [...tags],
        categories,
      })
    }
    if (path === 'torrents/properties') return ok({ total_downloaded: 123456789, comment: '示例任务' })
    if (path === 'torrents/files')
      return ok([
        { name: 'Series/Show.mkv', index: 0, size: 12345678, priority: 1, progress: 0.8 },
        { name: 'Series/Info.txt', index: 1, size: 45, priority: 1, progress: 1 },
      ])
    if (path === 'torrents/trackers')
      return ok([
        { url: '** [DHT] **', status: 1, tier: -1 },
        { url: rows[0].tracker, status: 2, tier: 0, num_peers: 13, msg: '' },
      ])
    if (path === 'torrents/add') return ok({ success_count: 1, pending_count: 1, failure_count: 0 })
    if (path === 'torrents/delete') {
      const ids = p.get('hashes')?.split('|') || []
      for (const hash of ids) {
        const i = rows.findIndex((t) => t.hash === hash)
        if (i >= 0) rows.splice(i, 1)
      }
    }
    if (path === 'torrents/stop' || path === 'torrents/start') {
      for (const row of rows.filter((t) => p.get('hashes')?.includes(t.hash)))
        row.state = path.endsWith('stop') ? 'stoppedDL' : 'downloading'
    }
    if (req.method() === 'POST') return ok('')
    return ok([])
  })
  return { calls, rows, prefs, clientData }
}
