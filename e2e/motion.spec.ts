import { test, expect, type Page } from '@playwright/test'
import { mock } from './fixture'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
test.use({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true })
async function enter(page: Page) {
  await mock(page)
  await page.goto('/')
  await page.locator('.task').first().tap()
  await expect(button(page, '概览')).toHaveAttribute('aria-pressed', 'true')
}
async function gesture(page: Page, from: number, to: number, dy = 0, cancel = false) {
  return page.locator('.detail-pages').evaluate(
    (el, { from, to, dy, cancel }) => {
      const start = el.getBoundingClientRect().top + 90
      function send(type: string, x: number, y: number) {
        const ev = new Event(type, { bubbles: true, cancelable: true })
        const point = { clientX: x, clientY: y, identifier: 1 }
        Object.defineProperties(ev, {
          touches: { value: type === 'touchend' || type === 'touchcancel' ? [] : [point] },
          changedTouches: { value: [point] },
        })
        el.dispatchEvent(ev)
      }
      send('touchstart', from, start)
      send('touchmove', to, start + dy)
      const tracking = getComputedStyle(el.querySelector('.panel-main:not([inert])')!).transform
      send(cancel ? 'touchcancel' : 'touchend', to, start + dy)
      return tracking
    },
    { from, to, dy, cancel },
  )
}
test('详情跟手横滑，边缘、纵向滚动、短划、取消和越界不换页', async ({ page }) => {
  await enter(page)
  await gesture(page, 12, 180)
  await gesture(page, 110, 230)
  await gesture(page, 260, 224, 130)
  await gesture(page, 180, 169)
  await gesture(page, 265, 84, 4, true)
  await expect(button(page, '概览')).toHaveAttribute('aria-pressed', 'true')
  expect(await gesture(page, 280, 98, 4)).not.toEqual('none')
  await expect(button(page, '文件')).toHaveAttribute('aria-pressed', 'true')
  await gesture(page, 90, 246)
  await expect(button(page, '概览')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.detail-pages .panel-main')).toHaveCount(1)
})
test('按方向转场并移动选中条，快速点按仅最后一页可操作', async ({ page }) => {
  await enter(page)
  const directions = await page.evaluate(async () => {
    const nav = document.querySelector('.inspector-tabs')!
    const tab = async (i: number) => {
      nav.querySelectorAll('button')[i].click()
      await Promise.resolve()
      const pane = document.querySelector('.detail-pages .panel-main:not([inert])')
      const frames = pane
        ?.getAnimations()
        .map((a) => (a.effect as KeyframeEffect).getKeyframes()[0].transform)
        .join()
      const line = nav.querySelector('.active-line')?.getAnimations().length
      return { frames, line }
    }
    return [await tab(2), await tab(1), await tab(4), await tab(0)]
  })
  expect(directions[0].frames).toMatch(/translateX\(\d/)
  expect(directions[1].frames).toMatch(/translateX\(-/)
  expect(directions[0].line).toBeGreaterThan(0)
  await expect(page.locator('.detail-pages .panel-main')).toHaveCount(1)
  await expect(button(page, '概览')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.detail-pages [inert]')).toHaveCount(0)
})
test('减少动态效果时仍可轻扫切换，关闭位移且不保留离场面板', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await enter(page)
  expect(await gesture(page, 280, 70)).toBe('none')
  await expect(button(page, '文件')).toHaveAttribute('aria-pressed', 'true')
  const state = await page.evaluate(() => [
    document.querySelectorAll('.detail-pages .panel-main').length,
    document.getAnimations().length,
  ])
  expect(state).toEqual([1, 0])
  await button(page, '更多操作').click()
  await expect(page.getByRole('dialog')).toHaveAccessibleName('任务操作')
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
})
