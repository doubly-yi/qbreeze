import { test, expect } from '@playwright/test'
import { mock, id } from './fixture'

test('任务 SSL 仅在主动打开时读取，私钥不回显，写入前检测其他设备的变更', async ({ page }) => {
  const { prefs } = await mock(page)
  Object.assign(prefs, { ssl_enabled: true })
  await page.setViewportSize({ width: 1280, height: 820 })
  const params = { ssl_certificate: '', ssl_private_key: 'dummy-content', ssl_dh_params: '' }
  let reads = 0,
    writes = 0
  await page.route('**/api/v2/torrents/SSLParameters?**', (r) => {
    reads++
    expect(new URL(r.request().url()).searchParams.get('hash')).toEqual(id(1))
    return r.fulfill({ json: params })
  })
  await page.route('**/api/v2/torrents/setSSLParameters', (r) => {
    writes++
    return r.fulfill({ body: '' })
  })
  await page.goto('/')
  await page.locator('.drow').first().click()
  await page.getByRole('button', { name: /完整信息/ }).click()
  expect(reads).toBe(0)
  await page.getByRole('button', { name: '种子 SSL 证书', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('私钥')
  await expect(page.locator('body')).not.toContainText('dummy-content')
  const file = (name: string, kind: string) =>
    page.getByLabel(name, { exact: true }).setInputFiles({
      name: 'mock.pem',
      mimeType: 'text/plain',
      buffer: Buffer.from('-----BEGIN ' + kind + '-----\nQUJD\n-----END ' + kind + '-----\n'),
    })
  await file('证书文件', 'CERTIFICATE')
  await file('私钥文件', 'PRIVATE KEY')
  await file('DH 参数文件', 'DH PARAMETERS')
  await page.getByRole('button', { name: '保存证书' }).click()
  const alert = page.getByRole('alertdialog')
  await expect(alert).not.toContainText('QUJD')
  params.ssl_certificate = 'new-content'
  await alert.getByRole('button', { name: '确认', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('已变化')
  expect(writes).toBe(0)
  expect(reads).toBe(2)
  expect(
    await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, history.state])),
  ).not.toContain('dummy-content')
})
