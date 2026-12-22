import { expect, test, type Page } from '@playwright/test'
import { id, mock } from './fixture'

test.use({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true })
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })

function gate() {
  let resume!: () => void
  const waiting = new Promise<void>((done) => (resume = done))
  return { waiting, resume }
}

test('添加成功后若同步较慢，保持提交锁直至面板关闭', async ({ page }) => {
  const { calls } = await mock(page)
  const sync = gate()
  const pause = gate()
  await page.route('**/api/v2/sync/maindata?**', async (route) => {
    if (calls.some((c) => c.path === 'torrents/add')) {
      sync.resume()
      await pause.waiting
    }
    await route.fallback()
  })
  await page.goto('/')
  await button(page, '添加任务').click()
  await page.getByLabel('下载链接').fill('magnet:?xt=urn:btih:' + id(4096))
  await button(page, '确认添加').click()
  try {
    await sync.waiting
    await expect(page.locator('.panel-actions .primary')).toBeDisabled({ timeout: 1500 })
  } finally {
    pause.resume()
  }
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(calls.filter((c) => c.path === 'torrents/add')).toHaveLength(1)
})

test('上一项停止任务的请求完成时，不关闭后来打开的添加表单', async ({ page }) => {
  await mock(page)
  const posted = gate()
  const pause = gate()
  await page.route('**/api/v2/torrents/stop', async (route) => {
    posted.resume()
    await pause.waiting
    await route.fallback()
  })
  await page.goto('/')
  await button(page, '选择').click()
  await page.locator('.task').first().click()
  try {
    await button(page, '停止').click()
    await posted.waiting
    await button(page, '取消').click()
    await button(page, '添加任务').click()
    await page.getByLabel('下载链接').fill('magnet:?xt=urn:btih:' + id(4097))
  } finally {
    pause.resume()
  }
  await expect(page.locator('.task').first()).toContainText('已停止')
  await expect(page.getByLabel('下载链接')).toHaveValue('magnet:?xt=urn:btih:' + id(4097), { timeout: 1500 })
})
