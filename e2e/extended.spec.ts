import { test, expect, type Page } from '@playwright/test'
import { id, mock } from './fixture'
const btn = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const confirm = (page: Page, name = '确认') =>
  page.getByRole('alertdialog').getByRole('button', { name, exact: true }).click()
test.use({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true })

test('删除文件前复核目标和内容路径，变化时停止提交', async ({ page }) => {
  const { calls, rows } = await mock(page)
  await page.goto('/')
  await page.locator('.task').first().click()
  await btn(page, '删除任务').click()
  await page.getByLabel('同时删除硬盘文件').check()
  await expect(page.getByRole('dialog')).toContainText(rows[0].content_path)
  await page.route('**/api/v2/torrents/info', (r) =>
    r.fulfill({ json: [{ ...rows[0], content_path: '/moved' }] }),
  )
  await btn(page, '确认删除 1 项及文件').click()
  await expect(page.getByRole('alert')).toContainText('路径')
  expect(calls.some((c) => c.path === 'torrents/delete')).toBe(false)
})
test('分片哈希按需读取，长列表按页显示且按编号定位', async ({ page }) => {
  await mock(page)
  let reads = 0
  const hashes = Array.from({ length: 801 }, (_, i) => id(i + 42))
  await page.route('**/api/v2/torrents/pieceHashes?**', (r) => {
    reads++
    expect(new URL(r.request().url()).searchParams.get('hash')).toBe(id(1))
    return r.fulfill({ json: hashes })
  })
  await page.goto('/')
  await page.locator('.task').first().click()
  await btn(page, '分片').click()
  expect(reads).toBe(0)
  await btn(page, '查看分片哈希').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText(hashes[0])
  await expect(dialog).not.toContainText(hashes[800])
  await page.getByLabel('分片编号').fill('800')
  await expect(dialog).toContainText(hashes[800])
  expect(reads).toBe(1)
})
test('传输概览按需显示会话信息，限速切换读回验证', async ({ page }) => {
  const { calls } = await mock(page)
  await page.route('**/api/v2/app/processInfo', (r) => r.fulfill({ json: { launch_time: 1742301900 } }))
  await page.route('**/api/v2/transfer/info', (r) =>
    r.fulfill({ json: { last_external_address_v4: '192.0.2.14' } }),
  )
  await page.goto('/')
  await btn(page, '全局概览').click()
  await page.getByText('网络与缓存', { exact: true }).click()
  const dialog = page.getByRole('region', { name: '全局概览' })
  await expect(dialog).toContainText('192.0.2.14')
  await expect(dialog).toContainText('2025')
  await expect(dialog).toContainText('服务端任务数')
  await page.getByLabel('备用限速').click()
  await expect(page.getByLabel('备用限速')).toBeChecked()
  expect(calls.filter((c) => c.path === 'transfer/setSpeedLimitsMode').map((c) => c.body)).toEqual(['mode=1'])
  expect(calls.some((c) => c.path === 'transfer/speedLimitsMode')).toBeTruthy()
})
test('旧版本不支持显式设置限速模式时才切换，网络错误不重放', async ({ page }) => {
  const { calls } = await mock(page)
  let unavailable = true
  await page.route('**/api/v2/transfer/setSpeedLimitsMode', (r) =>
    r.fulfill({ status: unavailable ? 404 : 503 }),
  )
  await page.goto('/')
  await btn(page, '全局概览').click()
  await page.getByLabel('备用限速').click()
  await expect(page.getByLabel('备用限速')).toBeChecked()
  unavailable = false
  await page.getByLabel('备用限速').click()
  await expect(page.getByRole('alert')).toContainText('暂不可用')
  expect(calls.filter((c) => c.path === 'transfer/toggleSpeedLimitsMode')).toHaveLength(1)
})
test('浏览未指定的目录前刷新默认路径，标签修改后复核结果', async ({ page }) => {
  const { calls } = await mock(page)
  await page.route('**/api/v2/app/defaultSavePath', (r) =>
    r.fulfill({ contentType: 'text/plain', body: '/new/default' }),
  )
  await page.goto('/')
  await btn(page, '添加任务').click()
  await btn(page, '浏览服务器目录').first().click()
  await expect(page.getByRole('dialog')).toContainText('/new/default')
  await btn(page, '返回上一级').click()
  await btn(page, '关闭').click()
  await btn(page, '设置').click()
  await btn(page, '工具').click()
  await btn(page, '管理分类与标签').click()
  await page
    .getByRole('region', { name: '分类与标签' })
    .getByRole('button', { name: '标签', exact: true })
    .click()
  await page.getByLabel('新标签').fill('新增')
  await btn(page, '创建标签').click()
  await expect.poll(() => calls.some((c) => c.path === 'torrents/tags')).toBe(true)
  await expect(btn(page, '删除 新增')).toBeVisible()
  await btn(page, '删除 新增').click()
  await confirm(page)
  await expect(btn(page, '删除 新增')).not.toBeVisible()
})
test('搜索等待时仅查询状态，直接添加必须单独确认并携带插件名称', async ({ page }) => {
  const { calls } = await mock(page)
  await page.route('**/api/v2/search/plugins', (r) =>
    r.fulfill({
      json: [{ name: 'demo', fullName: '演示插件', enabled: true, version: '1.0', supportedCategories: [] }],
    }),
  )
  await page.route('**/api/v2/search/start', (r) => r.fulfill({ json: { id: 2 } }))
  let checks = 0,
    reads = 0
  await page.route('**/api/v2/search/status?**', (r) =>
    r.fulfill({ json: [{ id: 2, status: ++checks >= 2 ? 'Stopped' : 'Running', total: checks >= 2 ? 1 : 0 }] }),
  )
  const fileUrl = 'magnet:?xt=urn:btih:' + id(89)
  await page.route('**/api/v2/search/results?**', (r) =>
    r.fulfill({
      json:
        ++reads === 1
          ? { status: 'Running', total: 0, results: [] }
          : {
              status: 'Stopped',
              total: 1,
              results: [
                {
                  fileName: 'Demo',
                  fileUrl,
                  fileSize: 100,
                  nbSeeders: 1,
                  nbLeechers: 0,
                  engineName: '演示插件',
                },
              ],
            },
    }),
  )
  await page.goto('/')
  await btn(page, '设置').click()
  await btn(page, '工具').click()
  await btn(page, '种子搜索').click()
  await page.getByPlaceholder('搜索关键词').fill('Demo')
  await btn(page, '开始搜索').click()
  await btn(page, '按默认设置添加').click({ timeout: 15000 })
  expect(checks).toBe(2)
  expect(reads).toBe(2)
  await confirm(page, '取消')
  expect(calls.some((c) => c.path === 'search/downloadTorrent')).toBe(false)
  await btn(page, '按默认设置添加').click()
  await confirm(page)
  await expect.poll(() => calls.some((c) => c.path === 'search/downloadTorrent')).toBe(true)
  const body = new URLSearchParams(calls.find((c) => c.path === 'search/downloadTorrent')!.body)
  expect(body.get('pluginName')).toBe('demo')
  expect(body.get('torrentUrl')).toBe(fileUrl)
})
