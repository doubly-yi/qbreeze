import { expect, test, type Page } from '@playwright/test'
import { mock } from './fixture'

test.use({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true })

const reconnect = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('online')))

test('概览只显示本次同步的速率，中断时保护限速草稿，恢复后可查看上传排行', async ({ page }) => {
  const { rows, calls } = await mock(page)
  const tasks = rows.slice(0, 6)
  let count = 0,
    interrupted = false
  await page.route('**/api/v2/sync/maindata?**', (route) => {
    if (interrupted) return route.fulfill({ status: 503 })
    count++
    return route.fulfill({
      json: {
        rid: count,
        full_update: count === 1,
        torrents: Object.fromEntries(tasks.map((t) => [t.hash, t])),
        server_state: {
          refresh_interval: 30000,
          dl_info_speed: count === 1 ? 3e6 : 4e6,
          up_info_speed: 1e6,
          dl_rate_limit: 0,
          up_rate_limit: 0,
          global_ratio: '0.00',
          free_space_on_disk: 0,
        },
      },
    })
  })
  await page.goto('/')
  await page.getByRole('button', { name: '全局概览', exact: true }).click()
  const panel = page.locator('.overview.panel-main')
  const trend = panel.getByRole('img', { name: /速度趋势/ })
  await expect(trend).toHaveAccessibleName(/等待下一次同步/)
  await expect(panel).toContainText('3 MB/s')
  await expect(panel).toContainText('0.00')
  await expect(panel).toContainText('0 B')
  await expect(panel).not.toContainText(/undefined|NaN/)
  expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  const input = panel.getByLabel('全局下载限速')
  await input.fill('321')
  const refresh = panel.getByRole('button', { name: '刷新', exact: true })
  await refresh.click()
  await expect(trend).toHaveAccessibleName(/峰值 4 MB\/s/)
  interrupted = true
  await refresh.click()
  await expect(trend).toHaveAccessibleName(/同步中断/)
  await expect(panel.getByRole('button', { name: '应用限速' })).toBeDisabled()
  await expect(panel.getByLabel('备用限速')).toBeDisabled()
  await expect(panel).not.toContainText(tasks[3].name)
  interrupted = false
  await reconnect(page)
  await expect(panel.getByRole('button', { name: '应用限速' })).toBeEnabled()
  await expect(input).toHaveValue('321')
  await input.fill('0')
  const leaders = panel.locator('button.rank')
  await expect(leaders).toHaveCount(3)
  await expect(leaders.first()).toContainText(tasks[3].name)
  await expect(leaders.last()).toContainText(tasks[0].name)
  await leaders.first().click()
  const detail = page.getByRole('dialog', { name: '任务详情' })
  await expect(detail).toContainText(tasks[3].name)
  await expect(detail).toContainText('实时上传')
  expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0)
})

test('同一任务完成后由下载进度切到做种，停止后不再显示实时上传', async ({ page }) => {
  const { rows } = await mock(page)
  rows.splice(1)
  const torrent = rows[0]
  Object.assign(torrent, { num_leechs: 7, num_seeds: 18 })
  await page.goto('/')
  await page.locator('.task').first().click()
  const detail = page.getByRole('dialog', { name: '任务详情' })
  await expect(detail).toContainText('68.4%')
  await expect(detail).toContainText('05:49')
  await expect(detail).toContainText('18 / 7')
  await expect(detail.getByRole('img', { name: /下载速度趋势/ })).toBeVisible()
  Object.assign(torrent, {
    state: 'uploading',
    progress: 1,
    completed: torrent.size,
    amount_left: 0,
    dlspeed: 0,
    upspeed: 1e6,
    ratio: 3.42,
    uploaded: 4.38e9,
    seeding_time: 288000,
  })
  await reconnect(page)
  await expect(detail.getByRole('img', { name: /上传速度趋势/ })).toBeVisible()
  await expect(detail).not.toContainText('预计剩余')
  await expect(detail).toContainText('4.38 GB')
  await expect(detail).toContainText('3.42')
  await expect(detail).toContainText('3 天 8 时')
  Object.assign(torrent, { state: 'stoppedUP', upspeed: 0 })
  await reconnect(page)
  await expect(detail).toContainText('已停止')
  await expect(detail).not.toContainText('实时上传')
  await expect(detail.getByRole('img', { name: /速度趋势/ })).toHaveCount(0)
})
