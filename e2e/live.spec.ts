import { test, expect } from '@playwright/test'
import { mock } from './fixture'
test.use({ viewport: { width: 393, height: 852 } })
test('qB 全局缓存数据以百分数显示并随增量同步刷新，限速不覆盖用户编辑', async ({ page }) => {
  await mock(page)
  let n = 0
  await page.route('**/api/v2/sync/maindata?**', (route) => {
    n++
    return route.fulfill({
      json: {
        rid: n,
        full_update: n === 1,
        server_state: {
          refresh_interval: 30000,
          dl_rate_limit: 1024 * (n + 1),
          up_rate_limit: 0,
          dl_info_speed: n * 1e6,
          read_cache_hits: n === 1 ? '83.54' : '45.36',
          read_cache_overload: '0.25',
          write_cache_overload: '1.50',
          queued_io_jobs: n - 1,
        },
      },
    })
  })
  await page.goto('/')
  await page.getByRole('button', { name: '全局概览' }).click()
  const dialog = page.getByRole('region', { name: '全局概览' })
  await dialog.getByText('网络与缓存').click()
  await expect(dialog).toContainText('83.54%', { timeout: 1200 })
  await expect(dialog).toContainText('0.25%')
  const value = dialog.getByLabel('全局下载限速')
  await expect(value).toHaveValue('2')
  const refresh = dialog.getByRole('button', { name: '刷新', exact: true })
  await refresh.click()
  await expect(dialog).toContainText('45.36%')
  await expect(value).toHaveValue('3')
  await value.fill('48')
  await refresh.click()
  await expect(dialog).toContainText('3 MB/s')
  await expect(value).toHaveValue('48')
})
