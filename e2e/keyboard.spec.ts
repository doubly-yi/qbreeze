import { test, expect, type Page } from '@playwright/test'
import { mock, title } from './fixture'
test.use({ isMobile: true, hasTouch: true, viewport: { width: 393, height: 852 } })
async function changeVisibleArea(page: Page, height: number, offset = 0, scale = 1) {
  await page.evaluate(
    ({ height, offset, scale }) => {
      const viewport = window.visualViewport!
      for (const [k, v] of Object.entries({ height, offsetTop: offset, scale }))
        Object.defineProperty(viewport, k, { configurable: true, value: v })
      viewport.dispatchEvent(new Event('resize'))
      viewport.dispatchEvent(new Event('scroll'))
    },
    { height, offset, scale },
  )
}
test('模拟软键盘收起和弹出，表单按钮跟随可视区域，系统强制缩放不被误判为键盘', async ({ page }) => {
  await mock(page)
  await page.goto('/')
  await page.getByRole('button', { name: '添加任务', exact: true }).click()
  await page.getByLabel('保存路径', { exact: true }).fill('/demo')
  const action = page.getByRole('button', { name: '确认添加' })
  const bottom = () => action.evaluate((el) => Math.round(el.getBoundingClientRect().bottom))
  await changeVisibleArea(page, 452, 16)
  await expect.poll(bottom, { timeout: 2200 }).toBeLessThanOrEqual(468)
  expect(await bottom()).toBeGreaterThan(390)
  await changeVisibleArea(page, 852)
  await expect.poll(bottom).toBeGreaterThan(800)
  await changeVisibleArea(page, 400, 12, 2)
  await expect.poll(bottom).toBeGreaterThan(800)
})
test('选择中文候选词时回车不提交标签也不会结束任务搜索', async ({ page }) => {
  await mock(page)
  await page.goto('/')
  await page.getByRole('button', { name: '搜索', exact: true }).click()
  const search = page.getByLabel('搜索任务、站点或标签')
  await search.fill('shan')
  await search.dispatchEvent('keydown', { key: 'Enter', code: 'Enter', isComposing: true, bubbles: true })
  await expect(search).toBeFocused({ timeout: 1200 })
  await page.getByRole('button', { name: '取消', exact: true }).click()
  await page.getByRole('button', { name: '添加任务', exact: true }).click()
  const tag = page.getByLabel('标签', { exact: true })
  await tag.fill('shoucang')
  await tag.dispatchEvent('keydown', { key: 'Enter', code: 'Enter', isComposing: true, bubbles: true })
  await expect(tag).toHaveValue('shoucang', { timeout: 1200 })
  await tag.fill('收藏')
  await tag.press('Enter')
  await expect(tag).toHaveValue('')
  await expect(page.getByRole('dialog').getByRole('button', { name: '收藏' })).toBeVisible()
})
test('横屏详情仍可读取完整任务名', async ({ page }) => {
  await page.setViewportSize({ width: 812, height: 375 })
  await mock(page)
  await page.goto('/')
  await page.locator('.task').first().click()
  await expect(
    page.getByRole('dialog').getByText(title, { exact: true }).filter({ visible: true }),
  ).toBeVisible({ timeout: 1500 })
})
