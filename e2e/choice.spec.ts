import { expect, test, type Page } from '@playwright/test'
import { mock } from './fixture'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const box = (p: Page, name: string) => p.getByRole('combobox', { name, exact: true })
const option = (p: Page, name: string) => p.getByRole('option', { name, exact: true })
async function bounds(p: Page) {
  const list = p.getByRole('listbox')
  await expect(list).toBeVisible()
  await expect
    .poll(() =>
      list.evaluate((el) => {
        const r = el.getBoundingClientRect()
        return (
          r.left >= 6 &&
          r.top >= 6 &&
          r.bottom <= innerHeight - 6 &&
          r.right <= innerWidth - 6 &&
          el.scrollWidth <= el.clientWidth + 1 &&
          parseFloat(getComputedStyle(el).borderRadius) >= 10
        )
      }),
    )
    .toBe(true)
}
test('桌面内容布局菜单沿用主题，键盘预览、取消、选择不会关闭表单', async ({ page }) => {
  await mock(page)
  await page.goto('/')
  await button(page, '添加任务').click()
  await page.locator('summary').filter({ hasText: '更多选项' }).click()
  const field = box(page, '内容布局')
  await field.click()
  await bounds(page)
  await expect(page.getByRole('listbox')).toHaveAccessibleName('内容布局')
  await expect(field).toHaveAttribute('aria-expanded', 'true')
  const chosen = option(page, '原始布局')
  await expect(chosen).toHaveAttribute('aria-selected', 'true')
  await expect(chosen.locator('svg')).toBeVisible()
  expect(await chosen.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(234, 243, 239)')
  await page.keyboard.press('End')
  await expect(field).toHaveAttribute(
    'aria-activedescendant',
    (await option(page, '不创建子目录').getAttribute('id'))!,
  )
  await page.keyboard.press('Escape')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await expect(field).toBeFocused()
  await expect(field).toHaveText('原始布局')
  await page.keyboard.press('Space')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(field).toHaveText('创建子目录')
  await expect(field).toHaveAttribute('aria-expanded', 'false')
  await field.click()
  await option(page, '不创建子目录').click()
  await expect(field).toHaveText('不创建子目录')
  await field.click()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await expect(box(page, '停止条件')).toBeFocused()
})
test('排序菜单的键盘焦点不被静止的指针抢回，点菜单外只收起选项', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mock(page)
  await page.goto('/')
  await button(page, '筛选与排序').click()
  const sort = box(page, '排序字段')
  await sort.click()
  const list = page.getByRole('listbox')
  await expect(list).toHaveAccessibleName('排序字段')
  expect(await list.evaluate((el) => el.getAnimations().length)).toBe(0)
  const original = await sort.textContent()
  const rect = (await list.boundingBox())!
  const pointer = { clientX: Math.floor(rect.x + 40), clientY: Math.floor(rect.y + 65) }
  await page.mouse.move(pointer.clientX, pointer.clientY)
  await page.keyboard.press('End')
  const last = page.getByRole('option').last()
  await expect(last).toBeInViewport({ ratio: 0.95 })
  // Scrolling under a stationary mouse can dispatch another move at identical coordinates.
  await list.evaluate((_, p) => {
    document.elementFromPoint(p.clientX, p.clientY)?.dispatchEvent(
      new PointerEvent('pointermove', {
        ...p,
        pointerType: 'mouse',
        bubbles: true,
      }),
    )
  }, pointer)
  await expect(sort).toHaveAttribute('aria-activedescendant', (await last.getAttribute('id'))!)
  const close = (await button(page, '关闭').boundingBox())!
  await page.mouse.click(close.x + close.width / 2, close.y + close.height / 2)
  await expect(list).toHaveCount(0)
  await expect(sort).toHaveText(original!)
  await expect(sort).toBeFocused()
  await sort.press('Space')
  await expect(list).toBeVisible()
  await button(page, '关闭').focus()
  await expect(list).toHaveCount(0)
  await expect(button(page, '关闭')).toBeFocused()
})
test('没有 Popover API 时靠近底部的长菜单能向上展开并按前缀选择', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 510 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() =>
    Object.defineProperty(HTMLElement.prototype, 'showPopover', { value: undefined }),
  )
  await mock(page)
  await page.goto('/')
  await button(page, '筛选与排序').click()
  const sort = box(page, '排序字段')
  await sort.evaluate((el) => {
    const scroller = el.closest<HTMLElement>('.panel-main')!
    scroller.scrollTop += el.getBoundingClientRect().bottom - scroller.getBoundingClientRect().bottom + 16
  })
  await sort.click()
  await bounds(page)
  const field = (await sort.boundingBox())!
  const list = (await page.getByRole('listbox').boundingBox())!
  expect(list.y + list.height).toBeLessThan(field.y)
  await page.keyboard.type('Tra')
  await page.keyboard.press('Enter')
  await expect(sort).toHaveText(/^Tracker/)
  await expect(page.getByRole('listbox')).toHaveCount(0)
})
test.describe('触控菜单', () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 320, height: 568 }, colorScheme: 'dark' })
  test('深色模式长选项折行、点击遮罩和系统返回只收起选项', async ({ page }) => {
    const { prefs } = await mock(page)
    const initial = Object.assign(prefs, {
      torrent_content_layout: 'Original',
      current_network_interface: 'test-' + 'abcdefghijklmno'.repeat(5),
    })
    await page.goto('/')
    await button(page, '设置').tap()
    const search = page.getByLabel('搜索设置')
    await search.fill('torrent_content_layout')
    const field = box(page, '内容布局')
    await field.tap()
    await bounds(page)
    const chosen = option(page, '原始布局')
    expect(await chosen.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(35, 58, 52)')
    await expect.poll(async () => (await chosen.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await page.goBack()
    await expect(page.getByRole('listbox')).toHaveCount(0)
    await expect(field).toBeVisible()
    await field.tap()
    await page.touchscreen.tap(8, 8)
    await expect(page.getByRole('listbox')).toHaveCount(0)
    await expect(field).toBeVisible()
    await field.tap()
    await option(page, '创建子目录').tap()
    await expect(field).toHaveText('创建子目录')
    await search.fill('current_network_interface')
    const network = page.getByRole('combobox').first()
    await expect(network).toContainText('test-')
    await network.tap()
    await bounds(page)
    const long = page.getByRole('option', { name: /test-/ })
    await expect(long).toHaveAttribute('aria-selected', 'true')
    expect((await long.boundingBox())!.height).toBeGreaterThan(60)
    await page.keyboard.press('Escape')
    await search.fill('torrent_content_layout')
    await expect(field).toHaveText('创建子目录')
    await button(page, '保存更改').tap()
    await expect.poll(() => initial.torrent_content_layout).toBe('Subfolder')
  })
  test('长排序菜单滚动到键盘焦点，横竖屏旋转后仍能选择', async ({ page }) => {
    await mock(page)
    await page.goto('/')
    await button(page, '筛选与排序').tap()
    const sort = box(page, '排序字段')
    await sort.tap()
    await bounds(page)
    await page.keyboard.press('End')
    const last = page.getByRole('option').last()
    await expect(last).toBeInViewport({ ratio: 0.95 })
    await page.setViewportSize({ width: 568, height: 320 })
    await bounds(page)
    await expect(last).toBeInViewport({ ratio: 0.95 })
    const text = await last.innerText()
    await last.tap()
    await expect(sort).toHaveText(text)
  })
})

for (const width of [320, 1440]) {
  test.describe(`用户排序 · ${width}px`, () => {
    const phone = width === 320
    test.use({ viewport: { width, height: phone ? 568 : 900 }, isMobile: phone, hasTouch: phone })
    test('不同字数的排序选项都单行显示，与查找框等高，切换不挤动布局', async ({ page }) => {
      await mock(page)
      await page.goto('/')
      await page
        .locator(phone ? '.task' : '.drow')
        .first()
        .click()
      await button(page, '用户').click()
      const sort = box(page, '用户排序')
      const search = page.getByPlaceholder('查找用户')
      await expect(sort).toHaveText('上传速度')
      await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))))
      const input = (await search.boundingBox())!
      const initial = (await sort.boundingBox())!
      for (const label of ['进度', '已上传', '已下载', '下载速度', '上传速度']) {
        await sort.click()
        await option(page, label).click()
        await expect(sort).toHaveText(label)
        const field = (await sort.boundingBox())!
        const text = await sort.locator('span').evaluate((el) => ({
          height: el.getBoundingClientRect().height,
          line: parseFloat(getComputedStyle(el).lineHeight),
          clipped: el.scrollWidth > el.clientWidth + 1,
        }))
        expect(text.clipped, label).toBe(false)
        expect(text.height, label).toBeLessThanOrEqual(text.line + 1)
        expect(Math.abs(field.height - input.height), label).toBeLessThanOrEqual(1)
        expect(Math.abs(field.y - input.y), label).toBeLessThanOrEqual(1)
        expect(field, label).toEqual(initial)
        expect(field.x, label).toBeGreaterThan(input.x + input.width)
        expect(field.x + field.width, label).toBeLessThanOrEqual(width)
      }
    })
  })
}
