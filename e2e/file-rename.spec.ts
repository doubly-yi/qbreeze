import { test, expect } from '@playwright/test'
import { mock } from './fixture'
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
test('清空临时下载目录时说明会移回当前任务的保存目录', async ({ page }) => {
  const { calls } = await mock(page)
  await page.goto('/')
  await page.locator('.task').first().click()
  const view = page.getByRole('dialog')
  const click = (name: string) => view.getByRole('button', { name, exact: true }).click()
  await click('更多操作')
  await click('修改路径')
  await view.getByLabel('路径类型').click()
  await page.getByRole('option', { name: '更改未完成下载路径', exact: true }).click()
  await view.getByLabel('目标目录').fill('')
  await click('应用')
  const confirm = page.getByRole('alertdialog')
  await expect(confirm).toContainText('任务的保存目录', { timeout: 1500 })
  await expect(confirm).toContainText('/demo')
  await confirm.getByRole('button', { name: '取消' }).click()
  expect(calls.filter((c) => c.path === 'torrents/setDownloadPath')).toHaveLength(0)
})
test('重命名不能覆盖同目录文件，qB 回应 200 但改名未生效时保留输入', async ({ page }) => {
  const { calls } = await mock(page)
  await page.goto('/')
  await page.locator('.task').first().click()
  const view = page.getByRole('dialog')
  await view.getByRole('button', { name: '文件', exact: true }).click()
  await view.getByText('Series', { exact: true }).first().click()
  await view
    .locator('.file-entry')
    .filter({ hasText: 'Show.mkv' })
    .getByRole('button', { name: '重命名文件或目录' })
    .click()
  const input = view.getByLabel('文件名称')
  const save = view.getByRole('button', { name: '保存', exact: true })
  await input.fill('Info.txt')
  await save.click()
  await expect(view).toContainText('已存在', { timeout: 1500 })
  expect(calls.filter((c) => c.path === 'torrents/renameFile')).toHaveLength(0)
  await input.fill('New.mkv')
  await save.click()
  await expect(view).toContainText('尚未确认重命名', { timeout: 10000 })
  await expect(input).toHaveValue('New.mkv')
  expect(calls.filter((c) => c.path === 'torrents/renameFile')).toHaveLength(1)
  await expect(save).toBeEnabled()
})
test('目录重命名等待服务端返回新路径后关闭输入框', async ({ page }) => {
  await mock(page)
  let moved = false,
    after = 0
  await page.route('**/api/v2/torrents/renameFolder', (route) => {
    moved = true
    return route.fulfill({ body: '' })
  })
  await page.route('**/api/v2/torrents/files?**', (route) =>
    route.fulfill({
      json: [
        {
          name: (moved && ++after >= 2 ? 'Films' : 'Series') + '/Show.mkv',
          index: 0,
          size: 5,
          priority: 1,
          progress: 1,
        },
      ],
    }),
  )
  await page.goto('/')
  await page.locator('.task').first().click()
  const view = page.getByRole('dialog')
  await view.getByRole('button', { name: '文件', exact: true }).click()
  await view.getByRole('button', { name: '重命名文件或目录' }).click()
  await view.getByLabel('目录名称').fill('Films')
  await view.getByRole('button', { name: '保存', exact: true }).click()
  await expect(view.getByText('Films', { exact: true })).toBeVisible({ timeout: 3000 })
  expect(after).toBeGreaterThanOrEqual(2)
})
