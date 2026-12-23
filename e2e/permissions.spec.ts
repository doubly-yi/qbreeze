import { expect, test, type Page } from '@playwright/test'
import { mock } from './fixture'

test.use({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true })
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })

test('更换界面前检查 public/index.html，失败后保留旧设置和编辑内容', async ({ page }) => {
  const { calls, prefs } = await mock(page)
  const checks: string[] = []
  await page.route('**/api/v2/app/getDirectoryContent?**', (route) => {
    const dir = new URL(route.request().url()).searchParams.get('dirPath')!
    checks.push(dir)
    return route.fulfill({
      json: dir === '/previous/public' ? [{ type: 'file', name: 'index.html', size: 1420 }] : [],
    })
  })
  await page.goto('/')
  await button(page, '设置').click()
  await page.getByLabel('搜索设置').fill('替代 WebUI')
  const field = page.getByLabel('替代 WebUI 根目录')
  const submit = async () => {
    await button(page, '保存更改').click()
    await page.getByRole('alertdialog').getByRole('button', { name: '确认', exact: true }).click()
  }
  await field.fill('/missing')
  await submit()
  await expect(page.getByRole('alert')).toContainText('public/index.html', { timeout: 2400 })
  expect(prefs.alternative_webui_path).toBe('/ui')
  expect(calls.some((c) => c.path === 'app/setPreferences')).toBe(false)
  await expect(field).toHaveValue('/missing')
  await field.fill('/previous/')
  await submit()
  await expect(button(page, '保存更改')).toBeDisabled()
  await expect(field).toHaveValue('/previous')
  await expect(page.getByRole('status')).toContainText('设置已保存')
  expect(checks).toEqual(['/missing/public', '/previous/public'])
  expect(prefs.alternative_webui_path).toBe('/previous')
  const sent = calls.filter((c) => c.path === 'app/setPreferences')
  expect(sent).toHaveLength(1)
  expect(JSON.parse(new URLSearchParams(sent[0].body).get('json')!)).toEqual({
    alternative_webui_path: '/previous',
  })
})

test('目录写入被拒绝时校验会话，登录仍有效就保留原输入并允许修正', async ({ page }) => {
  const { calls } = await mock(page)
  await page.route('**/api/v2/torrents/setSavePath', (route) =>
    route.fulfill({ status: 403, body: 'Forbidden' }),
  )
  await page.goto('/')
  await page.locator('.task').first().click()
  await button(page, '更多操作').click()
  await button(page, '修改路径').click()
  await page.getByLabel('路径类型').click()
  await page.getByRole('option', { name: '更改保存路径', exact: true }).click()
  const field = page.getByLabel('目标目录')
  await field.fill('/read-only')
  const before = calls.filter((c) => c.path === 'sync/maindata').length
  await button(page, '应用').click()
  await page.getByRole('alertdialog').getByRole('button', { name: '确认', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('权限', { timeout: 2400 })
  await expect.poll(() => calls.filter((c) => c.path === 'sync/maindata').length).toBeGreaterThan(before)
  await expect(field).toHaveValue('/read-only')
  await expect(page.getByLabel('用户名')).toHaveCount(0)
})
