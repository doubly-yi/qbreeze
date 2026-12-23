import { expect, test, type Page } from '@playwright/test'
import { mock } from './fixture'
test('长路径和任务名自动换行，换行符不会写入单行字段', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 })
  const { prefs } = await mock(page)
  prefs.save_path = '/downloads/season-03/video-new/episode-12/long-example-folder-name'
  await page.goto('/')
  await btn(page, '设置').click()
  await page.getByLabel('搜索设置').fill('默认保存路径')
  const path = page.getByLabel('默认保存路径', { exact: true })
  await expect(path).toHaveValue(prefs.save_path)
  await expect
    .poll(() =>
      path.evaluate(
        (el) =>
          el.scrollWidth <= el.clientWidth + 1 &&
          el.scrollHeight <= el.clientHeight + 1 &&
          el.clientHeight > 48,
      ),
    )
    .toBe(true)
  await path.fill('/down\nloads/videos')
  await expect(path).toHaveValue('/downloads/videos')
  await page.reload()
  await page.locator('.task').first().click()
  await btn(page, '更多操作').click()
  await btn(page, '重命名').click()
  const name = page.getByLabel('任务名称', { exact: true })
  await expect
    .poll(() => name.evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.clientHeight > 48))
    .toBe(true)
})
const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
test.use({ isMobile: true, hasTouch: true, viewport: { width: 375, height: 812 } })
test('三个独立页面与添加入口，低频工具在设置内，筛选集中在传输', async ({ page }) => {
  await mock(page)
  await page.goto('/')
  await expect(page.locator('.mobile-foot button')).toHaveText(['传输', '概览', '设置', ''])
  await btn(page, '全局概览').click()
  await expect(page.getByRole('region', { name: '全局概览' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await btn(page, '设置').click()
  const sheet = page.locator('.page-host .panel-view:not([hidden])')
  await expect(sheet).not.toContainText(/站点与简称|按分类筛选|按路径筛选|全局概览|种子搜索|RSS 订阅/)
  await btn(page, '界面与显示').click()
  await btn(page, '站点简称').click()
  await expect(sheet).not.toContainText('全部站点')
  await expect(sheet.getByRole('button', { name: '多选' })).toHaveCount(0)
  await btn(page, '返回上一级').click()
  await btn(page, '返回上一级').click()
  await btn(page, '工具').click()
  await expect(sheet).toContainText('种子搜索')
  await expect(sheet).toContainText('管理分类与标签')
  await expect(sheet).not.toContainText('qB 偏好设置')
  await btn(page, '传输').click()
  await btn(page, '筛选与排序').click()
  for (const n of ['站点', '标签', '分类', '路径'])
    await expect(page.getByRole('dialog').getByRole('button', { name: new RegExp('^' + n) })).toBeVisible()
})
for (const width of [320, 375, 393]) {
  test(width + ' 像素宽度不截断高位数、单位、长选项和种子操作控件', async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 812 })
    const { prefs } = await mock(page)
    Object.assign(prefs, {
      max_connec: 2147483647,
      torrent_content_layout: 'Subfolder',
      max_ratio_act: 1,
      web_ui_port: 49152,
      save_path: '/downloads/complete/series/season-12/episode-42/long-path',
    })
    await page.goto('/')
    await btn(page, '设置').click()
    async function check() {
      const failures = await page.locator('.panel-view:not([hidden]) .control:visible').evaluateAll((nodes) =>
        nodes.flatMap((el) => {
          const input = el as HTMLInputElement
          const style = getComputedStyle(input),
            r = input.getBoundingClientRect()
          const isSelect = el.getAttribute('role') === 'combobox'
          const text = isSelect ? (el.textContent?.trim() ?? '') : input.type === 'number' ? input.value : ''
          const ctx = document.createElement('canvas').getContext('2d')!
          ctx.font = style.fontSize + ' ' + style.fontFamily
          const needed =
            ctx.measureText(text).width +
            parseFloat(style.paddingLeft) +
            parseFloat(style.paddingRight) +
            (isSelect ? 22 : 3)
          const size = parseFloat(style.fontSize) * (r.width / input.offsetWidth)
          if (
            r.right <= innerWidth &&
            r.left >= 0 &&
            size <= 14.7 &&
            r.height >= 40 &&
            needed <= input.offsetWidth + 2
          )
            return []
          return [{ value: text, needed, available: input.offsetWidth, size, h: r.height }]
        }),
      )
      expect(failures).toEqual([])
    }
    for (const q of ['max_connec', 'torrent_content_layout', 'max_ratio_act', 'save_path']) {
      await page.getByLabel('搜索设置').fill(q)
      await page.locator('.pref-row .control').first().waitFor()
      await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))))
      await check()
    }
    await page.reload()
    await page.locator('.task').first().click()
    await btn(page, '更多操作').click()
    await btn(page, '速度与分享限制').click()
    await page.getByLabel('下载限速 KiB/s').fill('123456789')
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))))
    await check()
  })
}
