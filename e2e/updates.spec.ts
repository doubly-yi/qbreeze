import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { isWrite, mock } from './fixture'

const { version }: { version: string } = JSON.parse(readFileSync('package.json', 'utf8'))
const endpoint = 'https://api.github.com/repos/doubly-yi/qbreeze/releases/latest'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function about(page: Page) {
  await button(page, '设置').click()
  await button(page, '关于微风').click()
  await expect(button(page, '检查更新')).toBeVisible()
}

test('打开页面并登录后只检查一次，重连和跨天不触发，手动检查不发送凭据或页面路径', async ({ page }) => {
  const { calls } = await mock(page, { auth: false, deleteFiles: false })
  const now = new Date('2026-12-01T08:00:00Z')
  await page.clock.setFixedTime(now)
  const requests: Record<string, string>[] = []
  const [major, minor] = version.split('.').map(Number)
  const next = 'v' + major + '.' + (minor + 10) + '.0'
  let tag = 'v' + version
  await page.route(endpoint, async (r) => {
    requests.push(await r.request().allHeaders())
    await r.fulfill({
      json: { tag_name: tag, draft: false, prerelease: false, html_url: 'https://invalid.example/redirect' },
    })
  })
  await page.goto('/')
  await expect(page.getByLabel('用户名')).toBeVisible()
  expect(requests).toHaveLength(0)
  await page.getByLabel('用户名').fill('demo')
  await page.getByLabel('密码').fill('demo')
  await button(page, '登录').click()
  await about(page)
  await expect(page.getByText('已是最新版本')).toBeVisible()
  expect(requests).toHaveLength(1)
  await page.clock.setFixedTime(new Date(now.getTime() + 25 * 3600000))
  const refresh = page.waitForResponse((r) => r.url().includes('/sync/maindata'))
  await page.evaluate(() => {
    window.dispatchEvent(new Event('online'))
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await refresh
  await expect(page.getByText('已是最新版本')).toBeVisible()
  expect(requests).toHaveLength(1)
  tag = next
  await button(page, '检查更新').click()
  const link = page.getByRole('link', { name: '查看新版 ' + next })
  await expect(link).toHaveAttribute('href', 'https://github.com/doubly-yi/qbreeze/releases/tag/' + next)
  await expect(link).toHaveAttribute('rel', /noreferrer/)
  expect(requests).toHaveLength(2)
  await page.reload()
  await expect(button(page, '设置')).toContainText('有新版本')
  expect(requests).toHaveLength(3)
  tag = 'v0.0.1'
  await about(page)
  await button(page, '检查更新').click()
  await expect(page.getByText('已是最新版本')).toBeVisible()
  expect(requests).toHaveLength(4)
  for (const h of requests) {
    expect(h.authorization).toBeUndefined()
    expect(h.cookie).toBeUndefined()
    expect(h.referer).toBeUndefined()
  }
  expect(calls.filter(isWrite).map((c) => c.path)).toEqual(['auth/login'])
})

test('手机检查失败不阻塞任务，忽略预发布及无效标签，发现正式新版后显示提示', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await mock(page)
  let count = 0
  await page.route(endpoint, (r) => {
    count++
    if (count === 1) return r.fulfill({ status: 403 })
    return r.fulfill({
      json: { tag_name: count === 3 ? 'v99.0.0/../other' : 'v99.0.0', prerelease: count === 2, draft: false },
    })
  })
  await page.goto('/')
  await expect(page.locator('.task').first()).toBeVisible()
  await about(page)
  await expect(page.getByText('检查失败，请稍后重试')).toBeVisible()
  for (const i of [2, 3, 4]) {
    await button(page, '检查更新').click()
    await expect.poll(() => count).toBe(i)
    await expect(button(page, '检查更新')).toBeEnabled()
    if (i < 4) await expect(page.getByRole('link', { name: /查看新版/ })).toHaveCount(0)
  }
  await expect(page.getByRole('link', { name: '查看新版 v99.0.0' })).toBeVisible()
  await button(page, '返回上一级').click()
  await expect(button(page, '关于微风')).toContainText('新版 v99.0.0')
  await expect(button(page, '设置')).toHaveAttribute('aria-description', '有新版本')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})
