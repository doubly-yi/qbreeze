import { test, expect, type Page } from '@playwright/test'
import { mock } from './fixture'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
async function overflow(page: Page, selectors: string) {
  return page
    .locator(selectors)
    .evaluateAll((els) => [
      ...new Set(
        els
          .filter((el) => el.clientWidth && el.scrollWidth - el.clientWidth > 2)
          .map((el) => el.className + ' +' + (el.scrollWidth - el.clientWidth)),
      ),
    ])
}
test.describe('触摸布局', () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 320, height: 568 } })
  test('长站点、长标签和大数在小屏和横屏不覆盖状态栏及主要操作', async ({ page }) => {
    const { rows } = await mock(page)
    for (const t of rows.slice(0, 25)) {
      t.name = '长文件名.S02E06.' + '北极纪录片'.repeat(14) + '.2160p.HDR.WEB-DL.HEVC-Sample.mkv'
      t.tracker = 'https://a-very-long-subdomain.tracker.example/secret/announce'
      t.tags = '完整收藏合集三季度中字4K, 音乐, 保种'
      t.ratio = 3256.78
      t.uploaded = 912.31e12
      t.upspeed = 526.81e6
      t.dlspeed = 126.82e6
      t.size = 236.78e9
      t.eta = 8167631
    }
    await page.goto('/')
    await expect(page.locator('.task').first()).toBeVisible()
    for (const [width, height] of [
      [320, 568],
      [360, 740],
      [393, 852],
      [844, 390],
    ]) {
      await page.setViewportSize({ width, height })
      if (width < 840) await expect(page.locator('.task').first()).toBeVisible()
      else if (!(await page.locator('.task').count())) continue
      await button(page, '选择').click()
      await page.locator('.task').first().click()
      expect
        .soft(await overflow(page, '.stat-line,.metadata,.group-sum,.multi-foot,.main-line'), String(width))
        .toEqual([])
      await button(page, '删除').click()
      await page.getByRole('checkbox', { name: '同时删除硬盘文件' }).check()
      await expect(button(page, '确认删除 1 项及文件')).toBeInViewport()
      expect
        .soft(await overflow(page, '.panel-actions,.sheet,.sheet-head,.confirm-box'), String(width))
        .toEqual([])
      await button(page, '取消').last().click()
      await button(page, '取消').first().click()
      await button(page, '添加任务').click()
      await expect(page.getByRole('dialog')).toBeVisible()
      expect.soft(await overflow(page, '.panel-main,.panel-actions,.sheet-head'), String(width)).toEqual([])
      await button(page, '关闭').click()
    }
  })
})
test('桌面批量工具栏在侧栏和详情同时展开时仍可操作', async ({ page }) => {
  await mock(page)
  await page.goto('/')
  await page.locator('.drow .key-name').first().click()
  await page.locator('.drow .dcheck').first().click()
  await button(page, '全选结果').click()
  for (const width of [1440, 1280, 1200, 1120, 1041, 1024, 840]) {
    await page.setViewportSize({ width, height: 760 })
    await expect(page.locator('.pc-select')).toBeVisible()
    expect
      .soft(await overflow(page, '.pc-top,.pc-select,.inspect-head,.inspector .panel-actions'), String(width))
      .toEqual([])
  }
})
