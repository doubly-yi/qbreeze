import { expect, test, type Page } from '@playwright/test'
import { mock } from './fixture'

test.use({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true })

function topPixels(page: Page, inset: number) {
  return page.screenshot({
    clip: { x: 0, y: 0, width: 393, height: Math.max(1, inset) },
    animations: 'disabled',
  })
}

for (const [inset, colorScheme] of [
  [59, 'light'],
  [54, 'dark'],
  [0, 'light'],
] as const) {
  test(`手机详情和二级操作打开、返回时保持顶部底色（${colorScheme}，安全区 ${inset}px）`, async ({ page }) => {
    await mock(page)
    await page.emulateMedia({ colorScheme })
    await page.goto('/')
    const task = page.locator('.task').first()
    await expect(task).toBeVisible()
    // Desktop WebKit does not expose the physical status bar. Compare the page pixels directly under it.
    await page.evaluate((px) => document.documentElement.style.setProperty('--top', px + 'px'), inset)
    await expect(page.locator('#app')).toHaveCSS('padding-top', inset + 'px')
    const baseline = await topPixels(page, inset)
    const dialog = page.getByRole('dialog')
    const checkTop = async () => {
      expect((await topPixels(page, inset)).equals(baseline)).toBe(true)
    }
    await task.tap()
    await expect(dialog).toHaveAccessibleName('任务详情')
    await checkTop()
    await page.getByRole('button', { name: '更多操作', exact: true }).tap()
    await expect(dialog).toHaveAccessibleName('任务操作')
    await checkTop()
    await page.evaluate(() => history.back())
    await expect(dialog).toHaveAccessibleName('任务详情')
    await dialog.getByRole('button', { name: '关闭', exact: true }).tap()
    await expect(page.locator('.scrim')).toHaveCount(0)
    await checkTop()
  })
}
