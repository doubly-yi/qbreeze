import { test, expect, type Page } from '@playwright/test'
import { mock, id } from './fixture'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
test.use({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true })
test('添加预览也按下载意愿勾选，重新勾选保留最高优先级，确认后再写入', async ({ page }) => {
  const { calls } = await mock(page)
  const files = ['EP01.mkv', 'EP02.mkv', 'EP03.mkv'].map((path) => ({
    path: 'Season 01/' + path,
    length: 1_000_000,
  }))
  await page.route('**/api/v2/torrents/parseMetadata', (r) =>
    r.fulfill({ json: [{ hash: id(5000), info: { name: '示例剧集', files, length: 3_000_000 } }] }),
  )
  await page.goto('/')
  await button(page, '添加任务').tap()
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'sample.torrent',
      mimeType: 'application/x-bittorrent',
      buffer: Buffer.from('sample'),
    })
  await button(page, '预览并选择文件').tap()
  const preview = page.locator('.metadata-files')
  const checks = preview.getByRole('checkbox')
  await expect(checks).toHaveCount(3)
  await expect(checks.nth(1)).toBeChecked()
  const choice = preview.getByRole('combobox', { name: 'Season 01/EP02.mkv 优先级' })
  await choice.tap()
  await page.getByRole('option', { name: '最高', exact: true }).tap()
  await button(page, '全不选').tap()
  await expect(button(page, '确认添加')).toBeDisabled()
  await expect(preview.getByRole('combobox')).toHaveCount(0)
  await button(page, '全选').tap()
  await expect(choice).toHaveText('最高')
  await checks.last().uncheck()
  await expect(preview.getByText('不下载', { exact: true })).toHaveCount(1)
  await expect(page.getByText('已选 2 / 3 项 · 2 MB', { exact: true })).toBeVisible()
  expect(await preview.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  expect(calls.filter((c) => c.path === 'torrents/add' || c.path === 'torrents/filePrio')).toHaveLength(0)
  await button(page, '确认添加').tap()
  await expect.poll(() => calls.filter((c) => c.path === 'torrents/add').length).toBe(1)
  expect(calls.find((c) => c.path === 'torrents/add')?.body).toMatch(
    /name="filePriorities"\r?\n\r?\n1,7,0\r?\n/,
  )
})
