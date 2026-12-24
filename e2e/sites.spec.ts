import { test, expect, type Page } from '@playwright/test'
import { mock } from './fixture'
const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const host = 'tracker.m-team.cc'
async function edit(page: Page) {
  await btn(page, '设置').click()
  await btn(page, '界面与显示').click()
  await btn(page, '站点简称').click()
  const row = btn(page, '编辑简称 ' + host)
  await expect(row).toContainText(host)
  return row
}
test.use({ viewport: { width: 375, height: 812 } })
test('预置简称开箱可用，手动改名优先，清空后恢复，原始 Tracker 和标签不改', async ({ page }) => {
  const { rows, calls, clientData } = await mock(page)
  rows[0].tracker = 'https://' + host + ':443/secret/announce'
  rows[0].tags = '另一个标签'
  await page.goto('/')
  await expect(page.locator('.task .metadata b').first()).toContainText('馒头')
  const row = await edit(page)
  await expect(row).toContainText('馒头')
  await row.click()
  const field = page.getByRole('textbox', { name: '站点简称' })
  await expect(field).toHaveAttribute('placeholder', '馒头')
  await field.fill('自定名称')
  await btn(page, '保存').click()
  await expect(row).toContainText('自定名称')
  await expect.poll(() => clientData['qbreeze.display.v2.aliases.' + host]).toBe('自定名称')
  await page.reload()
  await expect(page.locator('.task .metadata b').first()).toContainText('自定名称')
  await (await edit(page)).click()
  await field.fill('')
  await btn(page, '保存').click()
  await expect(row).toContainText('馒头')
  await expect.poll(() => clientData['qbreeze.display.v2.aliases.' + host]).toBe(false)
  await page.reload()
  await expect(page.locator('.task .metadata b').first()).toContainText('馒头')
  expect(calls.filter((c) => /setTags|editTracker|addTrackers|setPreferences/.test(c.path))).toEqual([])
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('qbreeze-v1:/') ?? '{}').aliases)).toEqual(
    {},
  )
})
test('可独立替换 JSON 配置，站点筛选既能用简称也能用原域名，不误认相似域名', async ({ page }) => {
  const { rows } = await mock(page)
  rows[0].tracker = 'https://sub.aurora.example/hidden/announce'
  rows[1].tracker = 'https://aurora.example.invalid/announce'
  await page.route('**/trackers.json', (r) =>
    r.fulfill({ json: { 'aurora.example': '星芒', 'secondary.example': '次站' } }),
  )
  await page.goto('/')
  await expect(page.locator('.task .metadata b').first()).toContainText('星芒')
  await expect(page.locator('.task .metadata b').nth(1)).toContainText('aurora.example.invalid')
  await btn(page, '筛选与排序').click()
  await page.getByRole('dialog').getByRole('button', { name: /^站点/ }).click()
  const search = page.getByPlaceholder('搜索站点')
  await search.fill('星芒')
  const list = page.getByRole('dialog').locator('.menu-row').filter({ hasText: 'sub.aurora.example' })
  await expect(list).toContainText('星芒')
  await expect(list).not.toContainText('hidden')
  await search.fill('secondary.example')
  const other = page.getByRole('dialog').locator('.menu-row').filter({ hasText: '次站' })
  await other.click()
  await btn(page, '选好了').click()
  await btn(page, '应用筛选').click()
  await expect(page.locator('.task .metadata b').first()).toContainText('次站')
})
test('站点配置失效时回退原域名，桌面新装本地简称依旧优先', async ({ page }) => {
  await page.setViewportSize({ width: 1350, height: 800 })
  await mock(page)
  await page.route('**/trackers.json', (r) => r.fulfill({ status: 404, body: 'missing' }))
  await page.addInitScript(() =>
    localStorage.setItem('qbreeze-v1:/', JSON.stringify({ aliases: { 'aurora.example': '个人简称' } })),
  )
  await page.goto('/')
  await expect(page.locator('.drow').first()).toContainText('个人简称')
  await expect(page.locator('.drow').nth(1)).toContainText('green.example')
})
