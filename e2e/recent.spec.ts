import { test, expect } from '@playwright/test'
import { id, mock } from './fixture'
test('刚添加的任务可以直接打开，返回后原有筛选和位置保持不变', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 })
  const { rows } = await mock(page)
  await page.route('**/api/v2/torrents/add', (route) => {
    rows.push({ ...rows[0], hash: id(3000), name: '刚加入的项目 S01E01.mkv', added_on: 2000000000 })
    return route.fulfill({
      json: { success_count: 1, failure_count: 0, pending_count: 0, added_torrent_ids: [id(3000)] },
    })
  })
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('做种中').click()
  const list = page.locator('.scroller')
  await list.evaluate((el) => (el.scrollTop = 2010))
  await button('添加任务').click()
  await page.getByLabel('下载链接').fill('magnet:?xt=urn:btih:' + id(3000))
  await button('确认添加').click()
  await page.getByRole('status').getByRole('button', { name: '查看任务' }).click({ timeout: 3000 })
  await expect(page.locator('.detail-title')).toHaveText('刚加入的项目 S01E01.mkv')
  await button('关闭').click()
  await expect(page.locator('.status-options .chosen')).toContainText('做种中')
  expect(await list.evaluate((el) => el.scrollTop)).toBe(2010)
})
test('空实例给出添加入口，详情的全部标签在窄屏均可看到', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const { rows } = await mock(page)
  await page.goto('/')
  await page.locator('.task').first().click()
  for (const width of [320, 393, 1042, 1440]) {
    await page.setViewportSize({ width, height: 810 })
    const tabs = page.getByRole('navigation', { name: '详情分栏' })
    await expect(tabs).toHaveCount(1)
    await expect(page.locator('.inspector-tabs')).toHaveCount(1)
    await expect(tabs).toBeVisible()
    expect.soft(await tabs.evaluate((el) => el.scrollWidth - el.clientWidth), String(width)).toBeLessThan(3)
  }
  rows.length = 0
  await page.reload()
  await expect(page.getByText('还没有任务')).toBeVisible({ timeout: 1700 })
  await page.getByRole('button', { name: '添加第一个任务' }).click()
  await expect(page.getByLabel('下载链接')).toBeVisible()
})
