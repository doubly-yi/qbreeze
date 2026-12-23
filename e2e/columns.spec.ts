import { expect, test, type Page } from '@playwright/test'
import { mock } from './fixture'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const handle = (p: Page, name: string) => button(p, '拖动排序 ' + name)
const labels = (p: Page) => p.getByRole('dialog').locator('.column-row label')
async function start(page: Page) {
  await page.setViewportSize({ width: 1350, height: 810 })
  await mock(page)
  await page.goto('/')
  await button(page, '自选显示列').click()
}
async function drag(page: Page, name: string, dest: string) {
  const a = (await handle(page, name).boundingBox())!,
    b = (await handle(page, dest).boundingBox())!
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
  await page.mouse.down()
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 })
}
test('显示列支持拖动和键盘微调，任务名固定，完成才保存', async ({ page }) => {
  await start(page)
  await expect(handle(page, '站点')).toBeVisible()
  await expect(handle(page, '任务名称')).toHaveCount(0)
  await expect(handle(page, '标签')).toHaveCount(0)
  await drag(page, '站点', '状态')
  await page.mouse.up()
  await expect(labels(page).nth(3)).toHaveText('站点')
  await expect(page.getByLabel('站点', { exact: true })).toBeChecked()
  await handle(page, '站点').press('ArrowUp')
  await expect(labels(page).nth(2)).toHaveText('站点')
  await expect(handle(page, '站点')).toBeFocused()
  await button(page, '完成').click()
  await page.reload()
  await expect(page.locator('.dhead').nth(1)).toContainText('大小')
  await expect(page.locator('.dhead').nth(2)).toContainText('站点')
  await button(page, '自选显示列').click()
  await handle(page, '站点').press('Home')
  await expect(labels(page).nth(1)).toHaveText('站点')
  await button(page, '关闭').click()
  await expect(page.locator('.dhead').nth(1)).toContainText('大小')
})
test('点遮罩或在窗外松手均不会退出，Esc 可以单独取消拖动', async ({ page }) => {
  await start(page)
  const dialog = page.getByRole('dialog')
  await page.mouse.click(6, 6)
  await expect(dialog).toBeVisible()
  const rect = (await page.getByPlaceholder('查找列').boundingBox())!
  await page.mouse.move(rect.x + 15, rect.y + 20)
  await page.mouse.down()
  await page.mouse.move(8, 10, { steps: 4 })
  await page.mouse.up()
  await expect(dialog).toBeVisible()
  await drag(page, '状态', '站点')
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(labels(page).nth(1)).toHaveText('站点')
  await expect(labels(page).nth(3)).toHaveText('状态')
  await drag(page, '状态', '站点')
  await page.mouse.move(5, 5)
  await page.mouse.up()
  await expect(labels(page).nth(3)).toHaveText('状态')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})
test('拖动时可以贴近容器边缘自动滚动，点击把手仍可逐行调整', async ({ page }) => {
  await start(page)
  await page.setViewportSize({ width: 1070, height: 535 })
  await handle(page, '站点').click()
  await button(page, '下移 站点').click()
  await expect(labels(page).nth(2)).toHaveText('站点')
  const main = page.getByRole('dialog').locator('.panel-main')
  const rect = (await main.boundingBox())!
  await drag(page, '站点', '状态')
  await page.mouse.move(rect.x + rect.width - 32, rect.y + rect.height - 10, { steps: 4 })
  // Wait for the full last selected slot before releasing, regardless of frame rate.
  await expect
    .poll(() =>
      main.evaluate((el) => {
        const slot = el.querySelectorAll<HTMLElement>('.column-row')[8]
        return el.scrollTop > 50 && el.scrollTop + el.clientHeight >= slot.offsetTop + slot.offsetHeight
      }),
    )
    .toBe(true)
  await page.mouse.up()
  await expect(labels(page).nth(8)).toHaveText('站点')
  await main.evaluate((el) => (el.scrollTop = 98))
  await drag(page, '累计上传', '下载速度')
  await page.mouse.up()
  await expect(labels(page).nth(4)).toHaveText('累计上传')
})
test('确认框点外侧保留原操作，取消后返回原表单', async ({ page }) => {
  await start(page)
  await button(page, '关闭').click()
  await button(page, '添加任务').click()
  await page.getByLabel('下载链接').fill('https://example.invalid/test.torrent')
  await button(page, '关闭').click()
  const alert = page.getByRole('alertdialog')
  await expect(alert).toBeVisible()
  await page.mouse.click(8, 8)
  await expect(alert).toBeVisible()
  await alert.getByRole('button', { name: '取消' }).click()
  await expect(page.getByLabel('下载链接')).toHaveValue('https://example.invalid/test.torrent')
})
test('搜索时只调换匹配的已选列，恢复默认会清除筛选和自选项', async ({ page }) => {
  await start(page)
  const search = page.getByPlaceholder('查找列')
  await search.fill('速')
  await page.getByRole('checkbox', { name: '下载限速', exact: true }).check()
  await expect(labels(page).nth(2)).toHaveText('下载限速')
  await drag(page, '下载限速', '下载速度')
  await page.mouse.up()
  await search.clear()
  await expect(labels(page).nth(5)).toHaveText('下载限速')
  await expect(labels(page).nth(6)).toHaveText('下载速度')
  await expect(labels(page).nth(7)).toHaveText('累计上传')
  await expect(labels(page).nth(8)).toHaveText('分享率')
  await expect(labels(page).nth(9)).toHaveText('上传速度')
  await search.fill('限速')
  await button(page, '恢复默认').click()
  await expect(search).toHaveValue('')
  await expect(labels(page).nth(5)).toHaveText('下载速度')
  await expect(handle(page, '下载限速')).toHaveCount(0)
})
test.describe('触屏调整显示列', () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 375, height: 740 } })
  test('把手可以触摸拖动和轻点微调，勾选不受影响', async ({ page, browserName }) => {
    await mock(page)
    await page.goto('/')
    await button(page, '设置').tap()
    await button(page, '界面与显示').tap()
    await page.getByRole('button', { name: /桌面显示列/ }).tap()
    const grip = handle(page, '站点')
    await expect(grip).toHaveCSS('touch-action', 'none')
    await grip.tap()
    await button(page, '下移 站点').tap()
    await expect(labels(page).nth(2)).toHaveText('站点')
    await expect(page.getByLabel('站点', { exact: true })).toBeChecked()
    if (browserName === 'chromium') {
      // Playwright's cross-browser touch API only supports tapping.
      const cdp = await page.context().newCDPSession(page)
      const a = (await grip.boundingBox())!,
        b = (await handle(page, '大小').boundingBox())!
      const x = a.x + a.width / 2
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x, y: a.y + a.height / 2 }],
      })
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x, y: b.y + b.height / 2 }],
      })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await cdp.detach()
      await expect(labels(page).nth(1)).toHaveText('站点')
      await expect(grip).toHaveAttribute('aria-expanded', 'false')
    }
  })
})
