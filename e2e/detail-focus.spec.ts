import { test, expect, type Page } from '@playwright/test'
import { mock } from './fixture'

const answer = (page: Page, name: string) =>
  page.getByRole('alertdialog').getByRole('button', { name, exact: true }).click()

test('桌面键盘切换有文件草稿的任务，确认和取消后焦点回到可见控件', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 840 })
  const { rows } = await mock(page)
  rows.splice(8)
  await page.goto('/')
  const row = (i: number) => page.locator('.drow').nth(i)
  const drawer = page.locator('.inspector')
  const close = drawer.getByRole('button', { name: '关闭', exact: true })
  const stage = async () => {
    await drawer.getByRole('button', { name: '文件', exact: true }).click()
    await drawer.getByRole('checkbox', { name: '选择 Series', exact: true }).uncheck()
    await expect(drawer.getByRole('button', { name: '应用', exact: true })).toBeVisible()
  }
  await row(0).press('Enter')
  await expect(close).toBeFocused()
  await stage()
  await row(1).press('Enter')
  await answer(page, '取消')
  await expect(row(1)).toBeFocused()
  await expect(drawer).toContainText(rows[0].name)
  await page.keyboard.press('Enter')
  await answer(page, '确认')
  await expect(drawer).toContainText(rows[1].name)
  await expect(close).toBeFocused()
  await stage()
  await close.press('Enter')
  await answer(page, '确认')
  await expect(drawer).toBeHidden()
  await expect(row(1)).toBeFocused()
})
