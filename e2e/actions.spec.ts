import { test, expect, type Page } from '@playwright/test'
import { mock, id } from './fixture'
const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
test('文件选择和优先级准确指定索引，Tracker 隐藏密钥，详情可看原始数据', async ({ page }) => {
  const { calls } = await mock(page)
  await page.route('**/api/v2/torrents/files?**', (route) =>
    route.fulfill({
      json: [
        {
          name: 'Series/Show.mkv',
          index: 0,
          size: 12345678,
          priority: calls.some((c) => c.path === 'torrents/filePrio') ? 6 : 1,
          progress: 0.8,
        },
        { name: 'Series/Info.txt', index: 1, size: 45, priority: 1, progress: 1 },
      ],
    }),
  )
  await page.goto('/')
  await page.locator('.task').first().click()
  await btn(page, '文件').click()
  await page.getByText('Series', { exact: true }).first().click()
  await expect(page.getByText('Show.mkv', { exact: true })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: '选择 Show.mkv' })).toBeChecked()
  await page.getByRole('combobox', { name: 'Show.mkv 优先级' }).click()
  await page.getByRole('option', { name: '高', exact: true }).click()
  await btn(page, '应用').click()
  await expect.poll(() => calls.some((c) => c.path === 'torrents/filePrio')).toBe(true)
  const req = new URLSearchParams(calls.find((c) => c.path === 'torrents/filePrio')!.body)
  expect(Object.fromEntries(req)).toEqual({ hash: id(1), id: '0', priority: '6' })
  await expect(btn(page, '应用')).toHaveCount(0)
  await btn(page, 'Tracker').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('aurora.example')
  await expect(dialog).not.toContainText('/secret/')
  await btn(page, '概览').click()
  await btn(page, '完整信息').click()
  await expect(dialog).toContainText(id(1))
})
test('启动和停止、批量标签和重新校验确认', async ({ page }) => {
  const { calls } = await mock(page)
  await page.goto('/')
  await page.locator('.task').first().click()
  await btn(page, '停止任务').click()
  await expect(btn(page, '启动任务')).toBeVisible()
  await btn(page, '启动任务').click()
  await expect(btn(page, '停止任务')).toBeVisible()
  await btn(page, '关闭').first().click()
  await btn(page, '选择').click()
  for (const i of [0, 2]) await page.locator('.task').nth(i).click()
  await btn(page, '整理').click()
  await page.getByRole('dialog').getByRole('button', { name: '纪录片', exact: true }).click()
  await btn(page, '应用').click()
  await expect.poll(() => calls.some((c) => c.path === 'torrents/addTags')).toBe(true)
  const sent = new URLSearchParams(calls.find((c) => c.path === 'torrents/addTags')!.body)
  expect(sent.get('hashes')).toBe(id(1) + '|' + id(3))
  expect(sent.get('tags')).toBe('纪录片')
  await page.locator('.task').first().click()
  await btn(page, '更多操作').click()
  await btn(page, '强制重新校验').click()
  await btn(page, '取消').last().click()
  expect(calls.some((c) => c.path === 'torrents/recheck')).toBe(false)
})
test('全局概览、临时限速和设备偏好独立保存', async ({ page }) => {
  const { calls } = await mock(page)
  await page.goto('/')
  await btn(page, '全局概览').click()
  await expect(page.getByRole('region', { name: '全局概览' })).toContainText('3 TB')
  await page.getByLabel('全局下载限速').fill('1024')
  await btn(page, '应用限速').click()
  await expect.poll(() => calls.some((c) => c.path === 'transfer/setDownloadLimit')).toBe(true)
  expect(
    new URLSearchParams(calls.find((c) => c.path === 'transfer/setDownloadLimit')!.body).get('limit'),
  ).toBe('1048576')
  await expect(page.getByRole('status')).toHaveText('已提交全局限速')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('region', { name: '全局概览' })).toHaveCount(0)
  await btn(page, '设置').click()
  await btn(page, '界面与显示').click()
  await btn(page, '深色').click()
  await page.reload()
  await expect(page.locator('html')).toHaveClass(/dark/)
  expect(calls.filter((c) => c.path === 'app/setPreferences')).toHaveLength(0)
})
test('qB 设置只发送有变化的字段，绝不回写整个表', async ({ page }) => {
  const { calls } = await mock(page)
  await page.goto('/')
  await btn(page, '设置').click()
  await page.getByPlaceholder('搜索设置').fill('DHT')
  await page.getByRole('checkbox', { name: /DHT/ }).first().uncheck()
  await btn(page, '保存更改').click()
  await expect.poll(() => calls.some((c) => c.path === 'app/setPreferences')).toBe(true)
  const params = new URLSearchParams(calls.find((c) => c.path === 'app/setPreferences')!.body)
  expect(JSON.parse(params.get('json')!)).toEqual({ dht: false })
})
test('单个任务改名及删除保留文件', async ({ page }) => {
  const { calls } = await mock(page)
  await page.goto('/')
  await page.locator('.task').first().click()
  await btn(page, '更多操作').click()
  await btn(page, '重命名').click()
  await page.getByLabel('任务名称').fill('新名字')
  await btn(page, '保存').click()
  await expect.poll(() => calls.some((c) => c.path === 'torrents/rename')).toBe(true)
  expect(
    Object.fromEntries(new URLSearchParams(calls.find((c) => c.path === 'torrents/rename')!.body)),
  ).toEqual({ hash: id(1), name: '新名字' })
  await btn(page, '删除任务').click()
  await expect(page.getByRole('checkbox', { name: '同时删除硬盘文件' })).not.toBeChecked()
  await btn(page, '确认移除 1 项').click()
  await expect.poll(() => calls.some((c) => c.path === 'torrents/delete')).toBe(true)
  expect(new URLSearchParams(calls.find((c) => c.path === 'torrents/delete')!.body).get('deleteFiles')).toBe(
    'false',
  )
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const deletion = calls.findIndex((c) => c.path === 'torrents/delete')
  expect(calls.slice(deletion + 1).filter((c) => c.path === 'torrents/properties')).toHaveLength(0)
})
