import { test, expect, type Page, type Locator } from '@playwright/test'
import { mock } from './fixture'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const viewport = (page: Page) => page.locator('meta[name=viewport]')

async function hand(el: Locator, type: string, count: number, x = 180, y = 80) {
  return el.evaluate(
    (node, { type, count, x, y }) => {
      const e = new Event(type, { bubbles: true, cancelable: true })
      const point = { identifier: 1, clientX: x, clientY: y }
      Object.defineProperties(e, {
        touches: { value: count === 2 ? [point, { ...point, identifier: 2 }] : count ? [point] : [] },
        changedTouches: { value: [point] },
      })
      return !node.dispatchEvent(e)
    },
    { type, count, x, y },
  )
}

test('桌面即使缩窄窗口也保留浏览器缩放', async ({ page }) => {
  await mock(page)
  await page.goto('/')
  for (const width of [1450, 390]) {
    await page.setViewportSize({ width, height: 800 })
    await expect(page.locator(width > 840 ? '.pc-main' : '.mobile-foot')).toBeVisible()
    await expect(viewport(page)).not.toHaveAttribute('content', /maximum-scale|user-scalable=no/)
    expect(await hand(page.locator('#app'), 'gesturestart', 2)).toBe(false)
  }
})

test.describe('手机页面缩放', () => {
  test.use({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true })
  test('固定页面比例，保留滚动与单指点按，切换到宽屏后撤销限制', async ({ page }) => {
    await mock(page)
    await page.goto('/')
    const root = page.locator('html')
    for (const { width, height } of [
      { width: 393, height: 852 },
      { width: 812, height: 375 },
      { width: 1280, height: 850 },
      { width: 375, height: 812 },
    ]) {
      await page.setViewportSize({ width, height })
      const phone = width < 840
      await expect(page.locator(phone ? '.mobile-foot' : '.pc-main')).toBeVisible()
      await expect(viewport(page)).toHaveAttribute('content', /viewport-fit=cover/)
      if (phone) {
        await expect(viewport(page)).toHaveAttribute('content', /maximum-scale=1(?:,|$)/)
        await expect(viewport(page)).toHaveAttribute('content', /user-scalable=no/)
        await expect(root).toHaveCSS('touch-action', 'pan-x pan-y')
        await expect(page.locator('.task').first()).toHaveCSS('touch-action', 'pan-y')
      } else await expect(viewport(page)).not.toHaveAttribute('content', /maximum-scale|user-scalable=no/)
      for (const event of ['gesturestart', 'gesturechange', 'touchstart'])
        expect(await hand(root, event, 2)).toBe(phone)
      for (const event of ['touchstart', 'touchmove', 'touchend'])
        expect(await hand(root, event, event === 'touchend' ? 0 : 1)).toBe(false)
    }
    await page.locator('.task').first().tap()
    await expect(page.locator('.detail-pages')).toHaveCSS('touch-action', 'pan-y')
    await button(page, '文件').tap()
    await button(page, '概览').tap()
    await expect(button(page, '概览')).toHaveAttribute('aria-pressed', 'true')
  })
  test('连续触碰详情时页面保持原宽度和比例，双指不触发单指侧滑', async ({ page, browserName }) => {
    await mock(page)
    await page.goto('/')
    const row = page.locator('.task').first()
    await row.waitFor()
    if (browserName === 'chromium') {
      // Exercise the browser's native pinch recognizer, not just DOM cancellation.
      const session = await page.context().newCDPSession(page)
      const points = (d: number) => [
        { id: 0, x: 163 - 12 * d, y: 350 - 8 * d },
        { id: 1, x: 230 + 12 * d, y: 370 + 8 * d },
      ]
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(0) })
      for (let d = 1; d <= 10; d++)
        await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(d) })
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await session.detach()
    }
    await expect(page.locator('.swipe-act,.selection-top,.scrim')).toHaveCount(0)
    await row.tap()
    const body = page.locator('.detail-pages')
    await body.waitFor()
    await hand(body, 'touchstart', 1, 285, 290)
    await hand(body, 'touchmove', 1, 182, 291)
    await hand(body, 'gesturestart', 2)
    await hand(body, 'touchend', 0, 66, 292)
    await expect(button(page, '概览')).toHaveAttribute('aria-pressed', 'true')
    const title = page.locator('.detail-title').first()
    await title.tap()
    await title.tap()
    await expect
      .poll(() => page.evaluate(() => [window.visualViewport?.scale, window.visualViewport?.width]))
      .toEqual([1, 393])
  })
  test('登录、搜索、链接、标签和路径在聚焦前就采用完整字号，键入后保持页面比例', async ({ page }) => {
    await mock(page, { auth: false, deleteFiles: false })
    await page.goto('/')
    async function enter(field: Locator, value: string) {
      await expect(field).toHaveCSS('font-size', '16px')
      await field.tap()
      await field.fill(value)
      await expect(field).toBeFocused()
      await expect(field).toHaveValue(value)
      expect(
        await field.evaluate((el) => ({
          scale: window.visualViewport?.scale,
          inside: el.getBoundingClientRect().right <= innerWidth + 1 && el.getBoundingClientRect().left >= -1,
        })),
      ).toEqual({ scale: 1, inside: true })
    }
    await enter(page.getByLabel('用户名'), 'demo')
    await enter(page.getByLabel('密码'), 'demo')
    await button(page, '登录').tap()
    await button(page, '搜索').tap()
    await enter(page.getByLabel('搜索任务、站点或标签'), '山海')
    await button(page, '取消').tap()
    await button(page, '添加任务').tap()
    await enter(page.getByLabel('下载链接'), 'https://example.org/file.torrent')
    await enter(page.getByLabel('标签', { exact: true }), '纪录片')
    await enter(page.getByLabel('保存路径', { exact: true }), '/downloads/season01')
  })
  test('第二指落在别的任务上会中止长按及侧滑，取消手势不露出操作', async ({ page }) => {
    const { calls } = await mock(page)
    await page.goto('/')
    const first = page.locator('.task').first(),
      next = page.locator('.task').nth(1)
    await hand(first, 'touchstart', 1)
    await hand(next, 'touchstart', 2)
    await page.waitForTimeout(560)
    await hand(next, 'touchend', 1)
    await hand(first, 'touchend', 0)
    await expect(page.locator('.selection-top')).toHaveCount(0)
    for (const cancel of [false, true]) {
      await hand(first, 'touchstart', 1)
      await hand(first, 'touchmove', 1, 78)
      await expect(page.locator('.swipe-act')).toHaveCount(1)
      if (!cancel) {
        await hand(next, 'touchstart', 2)
        await hand(next, 'touchend', 1)
        await hand(first, 'touchmove', 1, 60)
      }
      await hand(first, cancel ? 'touchcancel' : 'touchend', 0, 50)
      await expect(page.locator('.swipe-act')).toHaveCount(0)
    }
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(calls.filter((c) => c.method === 'POST')).toEqual([])
    // The next action may be a real mouse click on a hybrid device.
    await first.click()
    await expect(page.locator('.detail-pages')).toBeVisible()
  })
  test('文件选择器保留原来的可读字号和触摸高度', async ({ page }) => {
    const { prefs } = await mock(page)
    Object.assign(prefs, { ssl_enabled: true })
    await page.route('**/api/v2/torrents/SSLParameters?**', (r) =>
      r.fulfill({ json: { ssl_certificate: '', ssl_private_key: '', ssl_dh_params: '' } }),
    )
    await page.goto('/')
    await page.locator('.task').first().tap()
    await page.getByRole('button', { name: /完整信息/ }).tap()
    await button(page, '种子 SSL 证书').tap()
    const file = page.getByLabel('证书文件', { exact: true })
    await expect(file).toBeVisible()
    const field = await file.evaluate((el) => {
      if (!(el instanceof HTMLInputElement)) throw new Error('文件选择器缺失')
      const box = el.getBoundingClientRect()
      return {
        height: box.height,
        size: (parseFloat(getComputedStyle(el).fontSize) * box.width) / el.offsetWidth,
      }
    })
    expect(field.height).toBeGreaterThanOrEqual(43.5)
    expect(field.size).toBeGreaterThanOrEqual(13.8)
  })
  test('跨区域捏合再松手不会误切详情分栏或下拉关闭', async ({ page }) => {
    await mock(page)
    await page.goto('/')
    await page.locator('.task').first().tap()
    const head = page.locator('.sheet-head'),
      body = page.locator('.detail-pages')
    await hand(body, 'touchstart', 1, 285, 290)
    await hand(body, 'touchmove', 1, 182, 291)
    await hand(head, 'touchstart', 2)
    await hand(head, 'touchend', 1)
    await hand(body, 'touchend', 0, 66, 292)
    await expect(button(page, '概览')).toHaveAttribute('aria-pressed', 'true')
    await hand(head, 'touchstart', 1)
    await hand(body, 'touchstart', 2)
    await hand(body, 'touchend', 1)
    await hand(head, 'touchend', 0, 187, 245)
    await expect(body).toBeVisible()
    await hand(head, 'touchstart', 1)
    await hand(head, 'touchend', 0, 187, 245)
    await expect(body).toHaveCount(0)
  })
})
