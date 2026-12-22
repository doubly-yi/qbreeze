import { test, expect } from '@playwright/test'
import { mock } from './fixture'
test('可拖动和用方向键调整列宽，记住宽度，双击复原，不干扰排序', async ({ page }) => {
  await mock(page)
  await page.setViewportSize({ width: 1440, height: 810 })
  await page.goto('/')
  const handle = page.getByRole('separator', { name: '调整站点列宽' })
  const cell = page.locator('.drow .key-tracker').first()
  const width = async () => Math.round((await cell.boundingBox())!.width)
  await expect(cell).toBeVisible()
  const initial = await width()
  await expect(handle).toBeVisible({ timeout: 1000 })
  const b = (await handle.boundingBox())!
  await page.mouse.move(b.x + 4, b.y + 15)
  await page.mouse.down()
  await page.mouse.move(b.x + 79, b.y + 15, { steps: 5 })
  await page.mouse.up()
  await expect.poll(width).toBe(initial + 75)
  await expect(page.locator('.dhead.sorted')).toHaveCount(0)
  await page.reload()
  await expect(handle).toBeVisible()
  expect(await width()).toBe(initial + 75)
  await handle.press('ArrowLeft')
  await expect.poll(width).toBe(initial + 65)
  await handle.dblclick()
  await expect.poll(width).toBe(initial)
  await page.locator('.dhead').filter({ hasText: '站点' }).click()
  await expect(page.locator('.dhead.sorted')).toHaveText('站点')
})
test('宽表横向滚动始终显示选择与名称，列标题和内容对齐，纵向保留表头', async ({ page }) => {
  await mock(page)
  await page.setViewportSize({ width: 1260, height: 780 })
  await page.addInitScript(() => {
    localStorage.setItem(
      'qbreeze-v1:/',
      JSON.stringify({
        columns: [
          'name',
          'tracker',
          'progress',
          'state',
          'tags',
          'category',
          'added_on',
          'uploaded',
          'amount_left',
          'save_path',
          'download_path',
          'hash',
          'ratio',
        ],
      }),
    )
  })
  await page.goto('/')
  const table = page.locator('#table-box')
  const first = page.locator('.drow .key-name').first()
  await expect(first).toBeVisible()
  const x0 = (await first.boundingBox())!.x
  const title = await first.getAttribute('title')
  const header = table.locator('.thead')
  const y0 = (await header.boundingBox())!.y
  await table.hover()
  await page.mouse.wheel(2400, 0)
  const last = table.locator('.drow .key-ratio').first()
  await expect(last).toBeInViewport()
  expect(Math.abs((await first.boundingBox())!.x - x0)).toBeLessThan(1)
  expect(
    Math.abs((await header.locator('.dhead').last().boundingBox())!.x - (await last.boundingBox())!.x),
  ).toBeLessThan(1)
  await page.mouse.wheel(0, 1500)
  await expect.poll(() => table.locator('.scroller').evaluate((el) => el.scrollTop)).toBeGreaterThan(600)
  await expect(first).not.toHaveAttribute('title', title!)
  expect(Math.abs((await header.boundingBox())!.y - y0)).toBeLessThan(1)
  await expect(table.locator('.drow .dcheck').nth(6)).toBeInViewport()
})
