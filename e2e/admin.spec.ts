import { test, expect, type Page } from '@playwright/test'
import { mock } from './fixture'
const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const modal = (p: Page, name = '确认') =>
  p.getByRole('alertdialog').getByRole('button', { name, exact: true }).click()
const field = (p: Page, name: string) => p.getByLabel(name, { exact: true })
const mail = {
  mail_notification_enabled: true,
  mail_notification_sender: 'sender@example.test',
  mail_notification_email: 'target@example.test',
  mail_notification_smtp: 'localhost:2525',
  mail_notification_password: 'dummy',
}
async function enter(page: Page, name = '设置') {
  await page.goto('/')
  if (name === '种子搜索') {
    await btn(page, '设置').click()
    await btn(page, '工具').click()
  }
  await btn(page, name).click()
}
async function jar(page: Page) {
  const { calls } = await mock(page)
  const state = {
    cookies: [
      { domain: 'site.example', path: '/', name: 'test', value: 'hidden-jar-value', expirationDate: -1 },
    ],
    writes: 0,
  }
  await page.route('**/api/v2/app/cookies', (r) => r.fulfill({ json: state.cookies }))
  await page.route('**/api/v2/app/setCookies', (r) => {
    expect(r.request().method()).toEqual('POST')
    const rows = JSON.parse(new URLSearchParams(r.request().postData()!).get('cookies')!)
    state.writes++
    state.cookies = rows.map((row: any) => ({ expirationDate: -1, ...row }))
    return r.fulfill({ body: '' })
  })
  await enter(page)
  await btn(page, '网站 Cookie').click()
  await expect(btn(page, '新增 Cookie')).toBeVisible()
  return { calls, state }
}
test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true })
test('按需加载网站 Cookie，确认后增改删，未改动的会话项和特殊字符正确写回', async ({ page }) => {
  const { state, calls } = await jar(page)
  await expect(page.locator('.page-host .panel-view:not([hidden])')).not.toContainText('hidden-jar-value')
  await btn(page, '新增 Cookie').click()
  await field(page, '域名').fill('.example.test')
  await field(page, '名称').fill('test2')
  await field(page, 'Cookie 值').fill('a+b=xx%&')
  await field(page, '过期时间').fill('2032-05-06T09:39:27')
  await btn(page, '保存 Cookie').click()
  await expect(page.getByRole('alertdialog')).not.toContainText('a+b')
  await modal(page, '取消')
  expect(state.writes).toBe(0)
  await btn(page, '保存 Cookie').click()
  await modal(page)
  await expect(btn(page, '新增 Cookie')).toBeVisible()
  expect(state.cookies[0].expirationDate).toBe(-1)
  expect(state.cookies[1].value).toBe('a+b=xx%&')
  await page.getByRole('button', { name: /test2/ }).click()
  await expect(field(page, 'Cookie 值')).toHaveAttribute('type', 'password')
  await expect(field(page, '过期时间')).toHaveValue('2032-05-06T09:39:27')
  await field(page, 'Cookie 值').fill('temp')
  await btn(page, '保存 Cookie').click()
  await modal(page)
  await expect(btn(page, '新增 Cookie')).toBeVisible()
  expect(state.cookies[1].value).toBe('temp')
  await page.getByRole('button', { name: /test2/ }).click()
  await btn(page, '删除 Cookie').click()
  await modal(page)
  await expect(btn(page, '新增 Cookie')).toBeVisible()
  expect(state.cookies).toHaveLength(1)
  expect(state.writes).toBe(3)
  expect(calls.filter((c) => c.path === 'app/setPreferences')).toHaveLength(0)
  expect(
    await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, history.state])),
  ).not.toContain('hidden-jar-value')
})
test('外部 Cookie 更新阻止整表覆盖，保留编辑内容，关闭前询问', async ({ page }) => {
  const { state } = await jar(page)
  await page.getByRole('button', { name: /site.example/ }).click()
  await field(page, 'Cookie 值').fill('edit')
  state.cookies[0].value = 'changed'
  await btn(page, '保存 Cookie').click()
  await modal(page)
  await expect(page.getByRole('alert')).toContainText('其他')
  expect(state.writes).toBe(0)
  await expect(field(page, 'Cookie 值')).toHaveValue('edit')
  await btn(page, '返回上一级').click()
  await expect(page.getByRole('alertdialog')).toContainText('放弃')
  await modal(page, '取消')
  await expect(field(page, 'Cookie 值')).toHaveValue('edit')
})
test('API 密钥默认隐藏，生成、轮换、删除均需确认且不会混进普通设置', async ({ page }) => {
  const { prefs, calls } = await mock(page)
  const saved = Object.assign(prefs, { web_ui_api_key: '' })
  let n = 0
  await page.route('**/api/v2/app/rotateAPIKey', (r) => {
    expect(r.request().method()).toBe('POST')
    saved.web_ui_api_key = 'fake-key-' + ++n
    return r.fulfill({ json: { apiKey: saved.web_ui_api_key } })
  })
  await page.route('**/api/v2/app/deleteAPIKey', (r) => {
    expect(r.request().method()).toBe('POST')
    saved.web_ui_api_key = ''
    return r.fulfill({ body: '' })
  })
  await enter(page)
  await page.getByPlaceholder('搜索设置').fill('API')
  await btn(page, '生成密钥').click()
  await modal(page, '取消')
  expect(n).toBe(0)
  await btn(page, '生成密钥').click()
  await modal(page)
  await expect(btn(page, '轮换密钥')).toBeVisible()
  await expect(page.locator('body')).not.toContainText('fake-key')
  await btn(page, '显示密钥').click()
  await expect(page.locator('.page-host .panel-view:not([hidden])')).toContainText('fake-key-1')
  await btn(page, '轮换密钥').click()
  await expect(page.getByRole('alertdialog')).toContainText('立即失效')
  await modal(page)
  await expect.poll(() => n).toBe(2)
  await expect(btn(page, '显示密钥')).toBeEnabled()
  await expect(page.locator('body')).not.toContainText('fake-key')
  expect(
    await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, history.state])),
  ).not.toContain('fake-key')
  await btn(page, '删除密钥').click()
  await modal(page)
  await expect(btn(page, '生成密钥')).toBeVisible()
  expect(saved.web_ui_api_key).toBe('')
  expect(calls.some((c) => c.path === 'app/setPreferences')).toBe(false)
})
test('异端更改密钥时不能根据过期状态删除', async ({ page }) => {
  const { prefs, calls } = await mock(page)
  const saved = Object.assign(prefs, { web_ui_api_key: 'fake-before' })
  await enter(page)
  await page.getByPlaceholder('搜索设置').fill('API')
  await btn(page, '删除密钥').click()
  saved.web_ui_api_key = 'fake-new'
  await modal(page)
  await expect(page.getByRole('alert')).toContainText('已变化')
  expect(calls.some((c) => c.path === 'app/deleteAPIKey')).toBe(false)
  await expect(page.locator('body')).not.toContainText('fake-new')
})
test('已保存的收件人经过确认后才测试，编辑中不能误发给旧收件人', async ({ page }) => {
  const { calls, prefs } = await mock(page)
  const saved = Object.assign(prefs, mail)
  await enter(page)
  await page.getByRole('button', { name: /^通知与外部程序/ }).click()
  await field(page, '收件人').fill('other@example.test')
  await expect(btn(page, '发送测试邮件')).toBeDisabled()
  await field(page, '收件人').fill(mail.mail_notification_email)
  await btn(page, '发送测试邮件').click()
  await expect(page.getByRole('alertdialog')).toContainText(mail.mail_notification_email)
  await modal(page, '取消')
  expect(calls.some((c) => c.path === 'app/sendTestEmail')).toBe(false)
  await btn(page, '发送测试邮件').click()
  await modal(page)
  await expect(page.getByRole('status')).toContainText('已请求')
  expect(calls.filter((c) => c.path === 'app/sendTestEmail')).toEqual([
    { method: 'POST', path: 'app/sendTestEmail', body: '' },
  ])
  await btn(page, '发送测试邮件').click()
  saved.mail_notification_email = 'changed@example.test'
  await modal(page)
  await expect(page.getByRole('alert')).toContainText('已变化')
  expect(calls.filter((c) => c.path === 'app/sendTestEmail')).toHaveLength(1)
})
test('插件来源校验、确认与异步列表读回，防止一次确认多处来源', async ({ page }) => {
  const { calls } = await mock(page)
  let polls = 0
  await page.route('**/api/v2/search/plugins', (r) => {
    const ready = calls.some((c) => c.path === 'search/installPlugin') && ++polls >= 2
    return r.fulfill({
      json: ready
        ? [{ name: 'demo', fullName: '本地演示插件', version: '1.0', enabled: true, supportedCategories: [] }]
        : [],
    })
  })
  await enter(page, '种子搜索')
  await btn(page, '插件 0').click()
  await btn(page, '安装插件').click()
  await field(page, '插件来源').fill('/plugins/demo.py|/plugins/other.py')
  await btn(page, '安装').click()
  await expect(page.getByRole('alert')).toContainText('单个')
  const url = 'https://plugins.example/demo.py?check=demo'
  await field(page, '插件来源').fill(url)
  await btn(page, '安装').click()
  await expect(page.getByRole('alertdialog')).toContainText('plugins.example')
  await expect(page.getByRole('alertdialog')).not.toContainText('?check=')
  await modal(page, '取消')
  expect(calls.some((c) => c.path === 'search/installPlugin')).toBe(false)
  await btn(page, '安装').click()
  await modal(page)
  await expect(page.locator('.page-host .panel-view:not([hidden])')).toContainText('本地演示插件', {
    timeout: 10000,
  })
  const reqs = calls.filter((c) => c.path === 'search/installPlugin')
  expect(reqs).toHaveLength(1)
  expect(new URLSearchParams(reqs[0].body).get('sources')).toBe(url)
  await page.route('**/api/v2/search/plugins', (r) => r.fulfill({ json: [] }))
  await btn(page, '卸载插件').click()
  await modal(page)
  await expect(btn(page, '插件 0')).toBeVisible()
  await expect(page.locator('.page-host .panel-view:not([hidden])')).not.toContainText('已在插件列表中确认')
})
test('显式关闭后停止同步，切回页面也不会重复请求，允许手动重连', async ({ page }) => {
  const { calls } = await mock(page)
  await enter(page)
  await page.getByPlaceholder('搜索设置').fill('关闭 qB')
  await btn(page, '关闭 qBittorrent').click()
  await expect(page.getByRole('alertdialog')).toContainText('所有任务')
  await modal(page, '取消')
  expect(calls.some((c) => c.path === 'app/shutdown')).toBe(false)
  await btn(page, '关闭 qBittorrent').click()
  await modal(page)
  await expect(page.getByText(/已请求关闭/)).toBeVisible()
  const count = calls.length
  await page.evaluate(() => {
    window.dispatchEvent(new Event('online'))
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.waitForTimeout(300)
  expect(calls.length).toBe(count)
  expect(calls.filter((c) => c.path === 'app/shutdown')).toEqual([
    { method: 'POST', path: 'app/shutdown', body: '' },
  ])
  await btn(page, '重新连接').click()
  await expect(btn(page, '设置')).toBeVisible()
})
