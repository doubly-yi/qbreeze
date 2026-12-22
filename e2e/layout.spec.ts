import { test, expect } from '@playwright/test'
import { mock } from './fixture'
for (const [width, height, mode] of [
  [320, 568, 'light'],
  [393, 852, 'light'],
  [393, 852, 'dark'],
  [768, 1024, 'dark'],
  [1024, 768, 'light'],
  [1440, 900, 'light'],
  [1710, 930, 'dark'],
] as const) {
  test(`布局 ${width} × ${height} ${mode}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ colorScheme: mode })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await mock(page)
    await page.goto('/')
    await expect(page.locator('.task,.drow').first()).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    expect(
      await page
        .locator('.task,.drow')
        .first()
        .evaluate((el) => el.getBoundingClientRect().height),
    ).toBe(width < 840 ? 89 : 47)
    const overflow = await page
      .locator('.mobile-head,.mobile-tabs,.mobile-foot,.stat-line,.pc-top')
      .evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 2).length)
    expect(overflow).toBe(0)
    await page.screenshot({ path: info.outputPath('list.png') })
    await page.locator('.task,.drow .key-name').first().click()
    await expect(page.getByRole('heading', { name: '任务详情' })).toBeVisible()
    await page.screenshot({ path: info.outputPath('detail.png'), animations: 'disabled' })
    expect(errors).toEqual([])
  })
}
