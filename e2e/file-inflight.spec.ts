import { expect, test, type Page } from '@playwright/test'
import { mock } from './fixture'
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
function gate() {
  let open!: () => void
  const pending = new Promise<void>((done) => (open = done))
  return { open, pending }
}
async function changedFile(page: Page, endpoint: 'renameFile' | 'filePrio') {
  const { rows } = await mock(page)
  rows.splice(5)
  const posted = gate(),
    release = gate()
  const file = { name: 'Series/Show.mkv', index: 0, size: 4096, priority: 1, progress: 0.4 }
  let writes = 0
  await page.route('**/api/v2/torrents/files?**', (route) => route.fulfill({ json: [file] }))
  await page.route('**/api/v2/torrents/' + endpoint, async (route) => {
    writes++
    const body = new URLSearchParams(route.request().postData()!)
    posted.open()
    await release.pending
    if (endpoint === 'renameFile') file.name = body.get('newPath')!
    else file.priority = Number(body.get('priority'))
    await route.fulfill({ body: '' })
  })
  await page.goto('/')
  await page.locator('.task').first().click()
  await button(page, '文件').click()
  await page.getByText('Series', { exact: true }).first().click()
  await page.getByRole('combobox', { name: 'Show.mkv 优先级' }).click()
  await page.getByRole('option', { name: '高', exact: true }).click()
  return { posted, release, file, writes: () => writes }
}
test('重命名提交中跨断点再切到 Tracker，回读后待应用的优先级跟随新文件名', async ({ page }) => {
  const { posted, release, file, writes } = await changedFile(page, 'renameFile')
  await button(page, '重命名文件或目录').click()
  await page.getByLabel('文件名称').fill('New.mkv')
  await button(page, '保存').click()
  await posted.pending
  try {
    await page.setViewportSize({ width: 1440, height: 900 })
    await expect(page.locator('.inspector')).toBeVisible()
    await button(page, 'Tracker').click()
  } finally {
    release.open()
  }
  await expect(page.getByRole('status')).toContainText('已重命名')
  await button(page, '文件').click()
  await expect(page.getByRole('combobox', { name: 'New.mkv 优先级' })).toHaveText('高')
  await expect(button(page, '应用')).toBeEnabled()
  expect(file.name).toBe('Series/New.mkv')
  expect(file.priority).toBe(1)
  expect(writes()).toBe(1)
})
test('优先级在其他分栏回读成功后，关闭详情无需再确认', async ({ page }) => {
  const { posted, release, file, writes } = await changedFile(page, 'filePrio')
  await button(page, '应用').click()
  await posted.pending
  try {
    await button(page, 'Tracker').click()
    await expect(page.locator('.file-panel')).toHaveCount(0)
  } finally {
    release.open()
  }
  await expect(page.getByRole('status')).toContainText('已更新文件选择和优先级')
  await button(page, '关闭').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  expect(file.priority).toBe(6)
  expect(writes()).toBe(1)
})

test('轮询中跨目录的批量目标发生变化或短暂缺失，保留选择并阻止部分提交', async ({ page }) => {
  const { calls } = await mock(page)
  const first = { name: 'A/One.mkv', index: 0, size: 4096, priority: 1, progress: 0.4 }
  const second = { name: 'B/Two.mkv', index: 1, size: 512, priority: 1, progress: 0 }
  let files = [first, second]
  await page.route('**/api/v2/torrents/files?**', (route) => route.fulfill({ json: files }))
  const poll = async () => {
    const response = page.waitForResponse('**/api/v2/torrents/files?**')
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await response
  }
  await page.goto('/')
  await page.locator('.task').first().click()
  await button(page, '文件').click()
  await button(page, '文件更多操作').click()
  await button(page, '批量设置优先级').click()
  await page.getByLabel('调整 A', { exact: true }).check()
  await page.getByText('B', { exact: true }).first().click()
  await page.getByLabel('调整 Two.mkv').check()
  await page.getByLabel('批量优先级').click()
  await page.getByRole('option', { name: '最高', exact: true }).click()
  const footer = page.locator('.file-footer')
  await expect(footer).toContainText('调整 2 项')
  files = [{ ...first, priority: 6 }, second]
  await poll()
  await expect(footer.getByRole('alert')).toContainText('已变化')
  await expect(button(page, '完成')).toBeDisabled()
  await expect(footer).toContainText('调整 2 项')
  files = []
  await poll()
  await expect(page.getByText('暂无文件信息')).toBeVisible()
  await expect(footer).toContainText('调整 2 项')
  await expect(button(page, '完成')).toBeDisabled()
  files = [first, second]
  await poll()
  await expect(button(page, '完成')).toBeEnabled()
  await button(page, '完成').click()
  await button(page, '上级').click()
  for (const name of ['A', 'B'])
    await expect(page.getByRole('combobox', { name: name + ' 优先级' })).toHaveText('最高')
  expect(calls.filter((c) => c.path === 'torrents/filePrio')).toHaveLength(0)
})
