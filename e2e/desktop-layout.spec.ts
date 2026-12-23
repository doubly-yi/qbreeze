import { test, expect, type Page } from '@playwright/test'
import { mock } from './fixture'

test('桌面同时显示双向速度和概览，收起后仍可打开全局控制并记住布局', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 840 })
  const { calls } = await mock(page)
  await page.goto('/')
  const speeds = page.locator('.pc-top').getByRole('button', { name: '全局概览', exact: true })
  const rail = page.getByRole('complementary', { name: '全局概览' })
  const table = page.locator('#table-box')
  await expect(speeds).toContainText('29.6')
  await expect(speeds).toContainText('7.7')
  await expect(speeds.getByRole('img', { name: /下载速度趋势/ })).toBeVisible()
  await expect(speeds.getByRole('img', { name: /上传速度趋势/ })).toBeVisible()
  await expect(rail).toContainText('3 TB')
  await expect(table.locator('.key-ratio').first()).toBeInViewport({ ratio: 1 })
  const initial = (await table.boundingBox())!.width
  await page.getByRole('button', { name: '收起概览侧栏', expanded: true }).click()
  await expect(rail).toBeHidden()
  expect((await table.boundingBox())!.width).toBeGreaterThan(initial)
  await page.reload()
  await expect(speeds).toBeVisible()
  await expect(rail).toBeHidden()
  await speeds.click()
  await expect(page.getByRole('dialog').getByLabel('全局下载限速')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '展开概览侧栏', expanded: false }).click()
  await expect(rail).toBeVisible()
  await page.setViewportSize({ width: 840, height: 760 })
  await expect(rail).toBeHidden()
  await expect(speeds).toBeInViewport()
  await page.keyboard.press('/')
  await expect(page.getByRole('searchbox')).toBeFocused()
  await page.setViewportSize({ width: 1440, height: 840 })
  await expect(rail).toBeVisible()
  expect(calls.filter((call) => call.method === 'POST')).toEqual([])
})

function geometry(page: Page) {
  return page.locator('#table-box .scroller').evaluate((list) => ({
    width: list.clientWidth,
    left: list.scrollLeft,
    top: list.scrollTop,
    columns: Array.from(list.querySelectorAll('.dhead'), (el) => {
      const { x, width } = el.getBoundingClientRect()
      return [x, width]
    }),
  }))
}

for (const width of [1440, 840]) {
  test(`桌面 ${width} Tab 跳过被抽屉和固定列遮挡的表头，保留可见列和任务行`, async ({ page }) => {
    await page.setViewportSize({ width, height: 760 })
    const { rows } = await mock(page)
    rows.splice(12)
    await page.addInitScript(() => {
      localStorage.setItem(
        'qbreeze-v1:/',
        JSON.stringify({
          columns: ['name', 'size', 'tracker', 'state', 'progress', 'dlspeed', 'upspeed', 'uploaded', 'ratio'],
          widths: { name: 184, size: 80, tracker: 640 },
        }),
      )
    })
    await page.goto('/')
    const first = page.locator('.drow').first()
    const header = page.locator('.thead')
    const tracker = header.getByRole('button', { name: '站点', exact: true })
    const scroller = page.locator('#table-box .scroller')
    await scroller.evaluate((el) => (el.scrollLeft = 180))
    await first.locator('.key-name').click()
    await expect(page.locator('.inspector')).toBeInViewport({ ratio: 1 })
    const before = await geometry(page)
    expect(before.left).toBe(180)
    // Enter the first row by keyboard. After a pointer click WebKit starts tabbing
    // from the clicked cell, so its preceding sibling is the row's checkbox.
    await header.getByRole('button', { name: '全选筛选结果' }).focus()
    for (const control of [
      header.getByRole('button', { name: '任务名称', exact: true }),
      header.getByRole('separator', { name: '调整任务名称列宽' }),
      tracker,
      first,
    ]) {
      await page.keyboard.press('Tab')
      await expect(control).toBeFocused()
    }
    await page.keyboard.press('Shift+Tab')
    await expect(tracker).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(first).toBeFocused()
    expect(await geometry(page)).toEqual(before)
    await scroller.evaluate((el) => (el.scrollLeft = 0))
    await page.keyboard.press('Shift+Tab')
    await expect(
      width === 840 ? header.getByRole('button', { name: '大小', exact: true }) : tracker,
    ).toBeFocused()
    expect((await geometry(page)).left).toBe(0)
    await page.keyboard.press('Escape')
    await expect(page.locator('.inspector')).toBeHidden()
    await tracker.press('Tab')
    await expect(header.getByRole('separator', { name: '调整站点列宽' })).toBeFocused()
  })

  test(`桌面 ${width} 详情抽屉切换任务、按 Esc 和点关闭均保留列宽与滚动位置`, async ({ page }) => {
    await page.setViewportSize({ width, height: 760 })
    const { rows } = await mock(page)
    rows.splice(48)
    await page.addInitScript(() => {
      localStorage.setItem('qbreeze-v1:/', JSON.stringify({ widths: { tracker: 640 } }))
    })
    await page.goto('/')
    const table = page.locator('#table-box')
    const drawer = page.locator('.inspector')
    await expect(table.locator('.drow').first()).toBeVisible()
    await table.locator('.scroller').evaluate((el) => el.scrollTo(160, 470))
    const row = (i: number) =>
      table.locator('.drow').filter({
        has: page.getByRole('button', { name: '选择 ' + rows[i].name, exact: true }),
      })
    const first = row(12)
    const next = row(13)
    await expect(first.locator('.key-name')).toBeInViewport()
    const before = await geometry(page)
    expect(before.left).toBe(160)
    expect(before.top).toBe(470)
    await first.press('Enter')
    await expect(drawer).toContainText(rows[12].name)
    await expect.poll(() => drawer.evaluate((el) => Math.round(el.getBoundingClientRect().right))).toBe(width)
    expect(await geometry(page)).toEqual(before)
    const panel = (await drawer.boundingBox())!
    expect(panel.width).toBeGreaterThanOrEqual(width === 840 ? 360 : 520)
    expect(panel.x - (await table.boundingBox())!.x).toBeGreaterThan(240)
    await expect(drawer.getByRole('button', { name: '关闭', exact: true })).toBeFocused()
    await next.locator('.key-name').click()
    await expect(drawer).toContainText(rows[13].name)
    expect(await geometry(page)).toEqual(before)
    await page.keyboard.press('Escape')
    await expect(drawer).toBeHidden()
    await expect(next).toBeFocused()
    expect(await geometry(page)).toEqual(before)
    await first.locator('.key-name').click()
    await drawer.getByRole('button', { name: '关闭', exact: true }).click()
    await expect(drawer).toBeHidden()
    await expect(first).toBeFocused()
    expect(await geometry(page)).toEqual(before)
  })
}
