import { test, expect, type Page } from '@playwright/test'
import { mock } from './fixture'
const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const confirm = (p: Page, name = '确认') =>
  p.getByRole('alertdialog').getByRole('button', { name, exact: true }).click()
const field = (p: Page, name: string) => p.getByLabel(name, { exact: true })
async function settings(page: Page) {
  const { calls, prefs } = await mock(page)
  const values = Object.assign(prefs, {
    web_ui_username: 'demo',
    web_ui_api_key: 'not-for-sending',
    web_ui_host_header_validation_enabled: true,
    web_ui_clickjacking_protection_enabled: false,
    web_ui_csrf_protection_enabled: true,
    ignore_ssl_errors: false,
    validate_https_tracker_certificate: true,
    ssrf_mitigation: true,
    autorun_enabled: false,
    autorun_program: 'keep-hidden-value',
    python_executable_path: 'mock-python',
    web_ui_use_custom_http_headers_enabled: false,
    web_ui_custom_http_headers: 'X-Demo: keep-hidden-value',
    bypass_auth_subnet_whitelist_enabled: false,
    bypass_auth_subnet_whitelist: '',
    bypass_local_auth: false,
    current_interface_name: 'demo-iface',
    add_trackers_url_list: 'https://example.test/announce',
  })
  await page.goto('/')
  await btn(page, '设置').click()
  await expect(btn(page, '网站 Cookie')).toBeVisible()
  return {
    values,
    writes: () =>
      calls
        .filter((c) => c.path === 'app/setPreferences')
        .map((c) => JSON.parse(new URLSearchParams(c.body).get('json')!)),
    query: (q: string) => field(page, '搜索设置').fill(q),
  }
}
test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true })
test('高级选项单独保存，普通草稿不丢失，值不在确认对话框中回显', async ({ page }) => {
  const { writes, query } = await settings(page)
  await query('最大连接数')
  await field(page, '最大连接数').fill('485')
  await query('点击劫持')
  await btn(page, 'WebUI 防护').click()
  await field(page, '防止点击劫持').check()
  await btn(page, '保存此组').click()
  await expect(page.getByRole('alertdialog')).toContainText('防止点击劫持')
  await confirm(page, '取消')
  expect(writes()).toHaveLength(0)
  await btn(page, '保存此组').click()
  await confirm(page)
  await expect(btn(page, 'WebUI 防护')).toBeVisible()
  expect(writes()).toEqual([{ web_ui_clickjacking_protection_enabled: true }])
  await query('最大连接数')
  await expect(field(page, '最大连接数')).toHaveValue('485')
  await btn(page, '保存更改').click()
  await expect.poll(writes).toEqual([{ web_ui_clickjacking_protection_enabled: true }, { max_connec: 485 }])
})
test('外部程序、响应头和登录例外分开管理，已有内容先隐藏，离开编辑会提示', async ({ page }) => {
  const { writes, query } = await settings(page)
  await query('外部程序')
  await btn(page, '外部程序').click()
  expect(
    await page
      .locator('input,textarea')
      .evaluateAll((inputs) => inputs.map((i) => (i as HTMLInputElement).value)),
  ).not.toContain('keep-hidden-value')
  await btn(page, '编辑完成时执行的命令').click()
  await expect(field(page, '完成时执行的命令')).toHaveValue('keep-hidden-value')
  await field(page, '完成时执行的命令').fill('')
  await btn(page, '返回上一级').click()
  await expect(page.getByRole('alertdialog')).toContainText('放弃')
  await confirm(page)
  await query('响应头')
  await btn(page, '自定义 HTTP 响应头').click()
  await btn(page, '编辑自定义响应头').click()
  await field(page, '自定义响应头').fill('X-Demo: new-value')
  await btn(page, '保存此组').click()
  await expect(page.getByRole('alertdialog')).not.toContainText('new-value')
  await confirm(page)
  await expect.poll(writes).toEqual([{ web_ui_custom_http_headers: 'X-Demo: new-value' }])
  await query('白名单')
  await btn(page, '登录例外').click()
  await field(page, '认证白名单').fill('192.0.2.1,192.0.2.2')
  await btn(page, '保存此组').click()
  await confirm(page)
  await expect
    .poll(() => writes().at(-1))
    .toEqual({ bypass_auth_subnet_whitelist: '192.0.2.1/32\n192.0.2.2/32' })
})
test('敏感设置发现同组并发冲突时不覆盖', async ({ page }) => {
  const { writes, query, values } = await settings(page)
  await query('ssrf')
  await btn(page, '证书与请求防护').click()
  await field(page, '忽略 SSL 错误').check()
  await btn(page, '保存此组').click()
  values.validate_https_tracker_certificate = false
  await confirm(page)
  await expect(page.getByRole('alert')).toContainText('已变化')
  expect(writes()).toHaveLength(0)
})
test('WebUI 密码单独双输并确认，无原值、无回显、无本机存储', async ({ page }) => {
  const { writes, query } = await settings(page)
  await query('登录密码')
  await btn(page, '修改登录密码').click()
  await field(page, '新密码').fill('demo-new-value')
  await field(page, '确认新密码').fill('different')
  await btn(page, '保存密码').click()
  await expect(page.getByRole('alert')).toContainText('不一致')
  await field(page, '确认新密码').fill('demo-new-value')
  await btn(page, '保存密码').click()
  await expect(page.getByRole('alertdialog')).not.toContainText('demo-new-value')
  await confirm(page)
  await expect(btn(page, '修改登录密码')).toBeVisible()
  expect(writes()).toEqual([{ web_ui_password: 'demo-new-value' }])
  expect(
    await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, history.state])),
  ).not.toContain('demo-new-value')
})
