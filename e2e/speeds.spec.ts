import { expect, test, type Page } from '@playwright/test'
import { mock } from './fixture'

const timeAt = (seconds: number) => new Date(1_791_000_000_000 + seconds * 1000)

async function sync(page: Page, seconds: number) {
  await page.clock.setFixedTime(timeAt(seconds))
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
}

async function visibility(page: Page, hidden: boolean) {
  await page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { configurable: true, value })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
}

for (const phone of [true, false]) {
  test.describe(phone ? '手机速度图' : '桌面速度图', () => {
    test.use({
      viewport: phone ? { width: 320, height: 640 } : { width: 1440, height: 900 },
      isMobile: phone,
      hasTouch: phone,
    })
    test('共用最近 60 秒，休眠恢复后从新读数开始，保留真实峰值和零速基线', async ({ page }) => {
      const { rows } = await mock(page)
      let rid = 0
      await page.route('**/api/v2/sync/maindata?**', (route) => {
        const upspeed = (++rid === 1 ? 12 : rid) * 1e6
        const torrent = { ...rows[3], upspeed }
        return route.fulfill({
          json: {
            rid,
            full_update: rid === 1,
            torrents: { [torrent.hash]: torrent },
            server_state: { refresh_interval: 30000, dl_info_speed: 0, up_info_speed: upspeed },
          },
        })
      })
      await page.clock.setFixedTime(timeAt(0))
      await page.goto('/')
      if (phone) await page.getByRole('button', { name: '全局概览', exact: true }).tap()
      const chart = page.locator(phone ? '.speed-chart.combined' : '.speed-chart.rail')
      const rates = page.locator('.chart-key b')
      if (!phone) await expect(rates).toHaveText(['0 B/s', '12 MB/s'])
      const image = chart.getByRole('img')
      const strokes = chart.locator('path[stroke-linejoin]')
      await expect(image).toHaveAccessibleName(/等待下一次同步/)
      for (const sec of [2, 22, 42, 60, 62]) {
        await sync(page, sec)
        await expect(image).toHaveAccessibleName(new RegExp(Math.min(60, sec) + ' 秒前至今'))
        if (sec === 60) await expect(image).toHaveAccessibleName(/上传峰值 12 MB\/s/)
        if (sec === 62) await expect(image).toHaveAccessibleName(/上传峰值 6 MB\/s/)
      }
      await expect(strokes).toHaveCount(2)
      await expect(strokes.last()).toHaveAttribute('d', /^M[^C]+C/)
      const stroke = await strokes.last().getAttribute('d')
      expect(await chart.locator('path[fill^="url"]').last().getAttribute('d')).toContain(stroke + 'V96H')
      if (phone) {
        await expect(chart.locator('.chart-times > span')).toHaveText(['60 秒前', '40 秒前', '20 秒前', '现在'])
      } else {
        await expect(rates).toHaveText(['0 B/s', '6 MB/s'])
        const mini = page.locator('#desktop-speeds .speed-chart.tiny').last()
        await expect(mini.getByRole('img')).toHaveAccessibleName(/60 秒前至今.*峰值 6 MB\/s/)
        await expect(mini.locator('path[stroke-linejoin]')).toHaveAttribute('d', stroke!)
        await page.locator('.drow').first().click()
        const detail = page.locator('.inspector .speed-chart.single')
        await expect(detail.getByRole('img')).toHaveAccessibleName(/60 秒前至今.*峰值 6 MB\/s/)
        await expect(detail.locator('path[stroke-linejoin]')).toHaveAttribute('d', stroke!)
      }
      await visibility(page, true)
      await expect(image).toHaveAccessibleName(/同步中断/)
      if (!phone) await expect(rates).toHaveText(['—', '—'])
      await page.clock.setFixedTime(timeAt(65))
      await visibility(page, false)
      await expect(image).toHaveAccessibleName(/等待下一次同步.*上传峰值 7 MB\/s/)
      await expect(strokes).toHaveCount(0)
      await expect(chart.locator('path[fill^="url"]')).toHaveCount(0)
      await expect(chart.locator('path[d$="h0"]')).toHaveCount(2)
      await sync(page, 67)
      await expect(image).toHaveAccessibleName(/2 秒前至今.*上传峰值 8 MB\/s/)
      await expect(strokes).toHaveCount(2)
      if (!phone) {
        await expect(page.locator('.inspector .speed-chart').getByRole('img')).toHaveAccessibleName(
          /2 秒前至今.*峰值 8 MB\/s/,
        )
      }
    })
  })
}

test('切到后台前发出的迟到响应不计入新曲线', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await mock(page)
  let count = 0
  let deliver!: () => void
  const pending = new Promise<void>((resolve) => {
    deliver = resolve
  })
  await page.route('**/api/v2/sync/maindata?**', async (route) => {
    const rid = ++count
    if (rid === 2) await pending
    await route.fulfill({
      json: {
        rid,
        full_update: rid === 1,
        torrents: {},
        server_state: {
          refresh_interval: 30000,
          dl_info_speed: 0,
          up_info_speed: rid === 2 ? 99e6 : rid * 1e6,
        },
      },
    })
  })
  await page.goto('/')
  const chart = page.locator('.speed-chart.rail').getByRole('img')
  await expect(chart).toHaveAccessibleName(/上传峰值 1 MB\/s/)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect.poll(() => count).toBe(2)
  await visibility(page, true)
  await visibility(page, false)
  deliver()
  await expect(chart).toHaveAccessibleName(/等待下一次同步.*上传峰值 3 MB\/s/)
  await expect(page.locator('.speed-chart.rail path[stroke-linejoin]')).toHaveCount(0)
})
