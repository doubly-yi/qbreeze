import { expect, test, type Page } from '@playwright/test'
import { mock } from './fixture'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const answer = (page: Page, name: string) =>
  page.getByRole('alertdialog').getByRole('button', { name, exact: true }).click()
const level = (page: Page) => page.getByRole('combobox', { name: '批量优先级' })
async function files(page: Page, enterFolder = true) {
  const { calls, rows } = await mock(page)
  rows.splice(8)
  await page.setViewportSize({ width: 390, height: 780 })
  await page.goto('/')
  await page.locator('.task').first().click()
  await button(page, '文件').click()
  if (enterFolder) await page.getByText('Series', { exact: true }).first().click()
  return () => expect(calls.filter((c) => /^torrents\/(filePrio|rename)/.test(c.path))).toHaveLength(0)
}
async function batch(page: Page) {
  await button(page, '文件更多操作').click()
  await button(page, '批量设置优先级').click()
}
async function rename(page: Page) {
  await page
    .locator('.file-entry')
    .filter({ hasText: 'Show.mkv' })
    .getByRole('button', { name: '重命名文件或目录' })
    .click()
  return page.getByRole('textbox', { name: '文件名称' })
}
async function desktop(page: Page) {
  await page.setViewportSize({ width: 1440, height: 840 })
  await expect(page.locator('.inspector')).toBeVisible()
}

test('批量未完成时切换分栏和窗口宽度，保留目标、优先级和所在目录', async ({ page }) => {
  const noWrites = await files(page)
  await batch(page)
  const show = page.getByRole('checkbox', { name: '调整 Show.mkv' })
  await show.check()
  await level(page).click()
  await page.getByRole('option', { name: '最高' }).click()
  await button(page, 'Tracker').click()
  await button(page, '文件').click()
  await expect(show).toBeChecked()
  await expect(level(page)).toHaveText('最高')
  await desktop(page)
  await expect(show).toBeChecked()
  await expect(page.getByRole('checkbox', { name: '调整 Info.txt' })).not.toBeChecked()
  await expect(level(page)).toHaveText('最高')
  await button(page, '完成').click()
  await expect(page.getByRole('combobox', { name: 'Show.mkv 优先级' })).toHaveText('最高')
  await expect(page.getByRole('combobox', { name: 'Info.txt 优先级' })).toHaveText('普通')
  await expect(button(page, '应用')).toBeEnabled()
  noWrites()
})

test('重命名未提交时切换分栏和窗口宽度，保留输入，确认切换任务后清空', async ({ page }) => {
  const noWrites = await files(page)
  const field = await rename(page)
  await field.fill('新名称.mkv')
  await button(page, 'Tracker').click()
  await button(page, '文件').click()
  await expect(field).toHaveValue('新名称.mkv')
  await desktop(page)
  await expect(field).toHaveValue('新名称.mkv')
  await button(page, '关闭').click()
  await answer(page, '取消')
  await expect(field).toHaveValue('新名称.mkv')
  await button(page, 'Tracker').click()
  await page.locator('.drow .key-name').nth(1).click()
  await answer(page, '确认')
  await button(page, '文件').click()
  await expect(page.getByLabel('选择 Series')).toBeChecked()
  await expect(field).toHaveCount(0)
  noWrites()
})

test('批量仅选目标或仅更改优先级也保护，取消后退出无需确认', async ({ page }) => {
  const noWrites = await files(page, false)
  await desktop(page)
  await page.getByText('Series', { exact: true }).first().click()
  await batch(page)
  const show = page.getByRole('checkbox', { name: '调整 Show.mkv' })
  await show.check()
  await button(page, '关闭').click()
  await expect(page.getByRole('alertdialog')).toContainText('文件')
  await answer(page, '取消')
  await show.uncheck()
  await level(page).click()
  await page.getByRole('option', { name: '高', exact: true }).click()
  await button(page, '关闭').click()
  await answer(page, '取消')
  await button(page, '取消').click()
  await button(page, '关闭').click()
  await expect(page.locator('.inspector')).toHaveCount(0)
  noWrites()
})

test('进入批量或重命名但未更改内容时可直接切换任务', async ({ page }) => {
  const noWrites = await files(page, false)
  await desktop(page)
  for (const open of [batch, rename]) {
    await page.getByText('Series', { exact: true }).first().click()
    await open(page)
    await page
      .locator('.drow .key-name')
      .nth(open === batch ? 1 : 0)
      .click()
    await expect(button(page, '概览')).toHaveAttribute('aria-pressed', 'true')
    await button(page, '文件').click()
    await expect(page.getByLabel('选择 Series')).toBeChecked()
  }
  noWrites()
})

test('手机系统返回先询问是否取消临时操作，原有文件勾选继续保留', async ({ page }) => {
  const noWrites = await files(page)
  await page.getByLabel('选择 Info.txt').uncheck()
  const field = await rename(page)
  await field.fill('未保存.mkv')
  await page.evaluate(() => history.back())
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await answer(page, '取消')
  await expect(field).toHaveValue('未保存.mkv')
  await page.evaluate(() => history.back())
  await answer(page, '确认')
  await expect(field).toHaveCount(0)
  await expect(page.getByLabel('选择 Info.txt')).not.toBeChecked()
  await expect(button(page, '应用')).toBeVisible()
  noWrites()
})
