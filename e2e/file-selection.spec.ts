import { test, expect, type Page } from '@playwright/test'
import { mock, id } from './fixture'
import type { RawFile } from '../src/fileTree'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const check = (page: Page, name: string) => page.getByRole('checkbox', { name: '选择 ' + name, exact: true })
const priority = (page: Page, name: string) =>
  page.getByRole('combobox', { name: name + ' 优先级', exact: true })
const option = (page: Page, name: string) => page.getByRole('option', { name, exact: true })
const browse = (page: Page, name: string) => page.getByText(name, { exact: true }).first().click()
const sample = (): RawFile[] => [
  { index: 8, name: 'A/01.mkv', priority: 6, size: 120, progress: 0.4, piece_range: [3, 8] },
  { index: 4, name: 'A/Sub/01.srt', priority: 0, size: 8, progress: 0 },
  { index: 7, name: 'A/02.mkv', priority: 1, size: 80, progress: 1 },
  { index: 0, name: 'B/03.mkv', priority: 7, size: 200, progress: 1 },
]
async function openFiles(page: Page, files = sample(), desktop = false) {
  const { calls } = await mock(page)
  const writes: Record<string, string>[] = []
  const server = { files, writes, reject: -1, calls }
  await page.route('**/api/v2/torrents/files?**', (route) => route.fulfill({ json: server.files }))
  await page.route('**/api/v2/torrents/filePrio', (route) => {
    const values = Object.fromEntries(new URLSearchParams(route.request().postData()!))
    writes.push(values)
    const p = Number(values.priority)
    if (server.reject === p) return route.fulfill({ status: 409 })
    for (const f of server.files) if (values.id.split('|').includes(String(f.index))) f.priority = p
    return route.fulfill({ body: '' })
  })
  await page.goto('/')
  await page
    .locator(desktop ? '.drow .key-name' : '.task')
    .first()
    .click()
  await button(page, '文件').click()
  await expect(page.locator('.file-entry').first()).toBeVisible()
  return server
}

test.describe('手机文件选择', () => {
  test.use({ viewport: { width: 360, height: 700 }, isMobile: true, hasTouch: true })
  test('下载勾选递归、保留优先级，取消恢复，搜索全选仅作用于匹配项', async ({ page }) => {
    const server = await openFiles(page)
    await expect(check(page, 'A')).toBeChecked({ indeterminate: true })
    await expect(check(page, 'B')).toBeChecked()
    await expect(priority(page, 'A')).toHaveText('混合')
    await expect(page.getByText(/已选 3 项.*400 B/)).toBeVisible()
    await check(page, 'A').click()
    await expect(check(page, 'A')).toBeChecked()
    await check(page, 'A').uncheck()
    await expect(priority(page, 'A')).toBeDisabled()
    await check(page, 'A').check()
    await browse(page, 'A')
    await expect(priority(page, '01.mkv')).toHaveText('高')
    await expect(priority(page, 'Sub')).toHaveText('普通')
    await browse(page, '01.mkv')
    await expect(page.getByText(/分片 3–8/)).toBeVisible()
    await button(page, '取消').click()
    await expect(check(page, 'Sub')).not.toBeChecked()
    await page.getByPlaceholder('查找文件').fill('02')
    await button(page, '取消全选').click()
    await expect(check(page, '02.mkv')).not.toBeChecked()
    await expect(page.getByText(/已选 2 项.*320 B/)).toBeInViewport()
    await button(page, '应用').click()
    await expect(page.getByRole('alertdialog')).toContainText('不下载')
    await page.getByRole('alertdialog').getByRole('button', { name: '取消' }).click()
    expect(server.writes).toHaveLength(0)
    await button(page, '全选').click()
    await expect(button(page, '应用')).toHaveCount(0)
  })

  test('目录优先级跳过未勾选文件，部分失败保留未确认的改动供重试', async ({ page }) => {
    const server = await openFiles(page)
    await priority(page, 'A').click()
    await expect(page.getByRole('option')).toHaveText(['普通', '高', '最高'])
    await option(page, '最高').click()
    await check(page, 'B').uncheck()
    expect(server.writes).toHaveLength(0)
    server.reject = 0
    await button(page, '应用').click()
    await button(page, '确认').click()
    await expect(page.getByRole('alert')).toContainText('1 项')
    await expect(button(page, '应用')).toBeEnabled()
    expect(server.writes).toEqual([
      { hash: id(1), id: '7|8', priority: '7' },
      { hash: id(1), id: '0', priority: '0' },
    ])
    server.reject = -1
    await button(page, '应用').click()
    await button(page, '确认').click()
    await expect(button(page, '应用')).toHaveCount(0)
    expect(server.writes.slice(2)).toEqual([{ hash: id(1), id: '0', priority: '0' }])
    await expect(check(page, 'A')).toBeChecked({ indeterminate: true })
    await expect(check(page, 'B')).not.toBeChecked()
  })

  test('跨目录批量调优先级独立于下载勾选，完成仍需应用', async ({ page }) => {
    const server = await openFiles(page)
    await button(page, '文件更多操作').click()
    await button(page, '批量设置优先级').click()
    await browse(page, 'A')
    await expect(page.getByLabel('调整 Sub')).toBeDisabled()
    await page.getByLabel('调整 02.mkv').check()
    await button(page, '上级').click()
    await browse(page, 'B')
    await page.getByLabel('调整 03.mkv').check()
    await page.getByRole('combobox', { name: '批量优先级' }).click()
    await option(page, '高').click()
    await button(page, '完成').click()
    await expect(page.getByText(/已选 3 项.*400 B/)).toBeVisible()
    await expect(check(page, '03.mkv')).toBeChecked()
    expect(server.writes).toHaveLength(0)
    await button(page, '应用').click()
    await expect(button(page, '应用')).toHaveCount(0)
    expect(server.writes).toEqual([{ hash: id(1), id: '0|7', priority: '6' }])
  })

  test('窄屏长列表能全选未显示的匹配文件，取消批量操作保留下载草稿', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    const files = Array.from({ length: 103 }, (_, index) => ({
      index,
      name: '片段' + index + '.mkv',
      size: 1,
      progress: 0,
      priority: 0,
    }))
    files.push({ index: 104, name: '说明.txt', size: 12, progress: 1, priority: 1 })
    const server = await openFiles(page, files)
    await page.getByPlaceholder('查找文件').fill('.mkv')
    await button(page, '全选').click()
    await expect(page.getByText(/已选 104 项.*115 B/)).toBeInViewport()
    await button(page, '显示更多').click()
    await expect(check(page, '片段102.mkv')).toBeChecked()
    await button(page, '文件更多操作').click()
    await button(page, '批量设置优先级').click()
    await button(page, '全选').click()
    await expect(page.getByText('调整 103 项')).toBeInViewport()
    await button(page, '取消').click()
    await expect(page.getByText(/已选 104 项.*115 B/)).toBeInViewport()
    await button(page, '取消').click()
    await expect(page.getByText(/已选 1 项.*12 B/)).toBeInViewport()
    expect(server.writes).toHaveLength(0)
  })

  test('应用前重读数据，不能覆盖其他客户端的新优先级', async ({ page }) => {
    const server = await openFiles(page)
    await priority(page, 'B').click()
    await option(page, '高').click()
    server.files[3].priority = 1
    await button(page, '应用').click()
    await expect(page.getByRole('alert')).toContainText('已变化')
    await expect(priority(page, 'B')).toHaveText('高')
    expect(server.writes).toHaveLength(0)
    await button(page, '取消').click()
    await expect(priority(page, 'B')).toHaveText('普通')
    await expect(button(page, '应用')).toHaveCount(0)
  })

  test('重命名前核对文件身份和目标，不能更改同一路径下的其他文件', async ({ page }) => {
    const server = await openFiles(page)
    await browse(page, 'A')
    await page
      .locator('.file-entry')
      .filter({ hasText: '01.mkv' })
      .getByRole('button', { name: '重命名文件或目录' })
      .click()
    const field = page.getByLabel('文件名称')
    await field.fill('new.mkv')
    server.files[0].index = 18
    await button(page, '保存').click()
    await expect(page.getByRole('alert')).toContainText('已变化')
    await expect(field).toHaveValue('new.mkv')
    await button(page, '取消').click()
    await page
      .locator('.file-entry')
      .filter({ hasText: '01.mkv' })
      .getByRole('button', { name: '重命名文件或目录' })
      .click()
    await field.fill('new.mkv')
    server.files.push({ ...server.files[0], index: 28, name: 'A/new.mkv' })
    await button(page, '保存').click()
    await expect(page.getByRole('alert')).toContainText('已存在')
    expect(server.calls.filter((call) => call.path === 'torrents/renameFile')).toHaveLength(0)
  })

  test('重命名目录时核对编辑开始时的全部子路径和大小，轮询不能替换核对依据', async ({ page }) => {
    const server = await openFiles(page)
    await button(page, '重命名文件或目录').first().click()
    await page.getByLabel('目录名称').fill('New')
    server.files[0].size++
    server.files[1].size--
    const refresh = page.waitForResponse('**/api/v2/torrents/files?**')
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await (await refresh).finished()
    await button(page, '保存').click()
    await expect(page.getByRole('alert')).toContainText('已变化')
    await button(page, '取消').click()
    await button(page, '重命名文件或目录').first().click()
    await page.getByLabel('目录名称').fill('New')
    server.files[1].name = 'A/Sub/other.srt'
    await button(page, '保存').click()
    await expect(page.getByRole('alert')).toContainText('已变化')
    expect(server.calls.filter((call) => call.path === 'torrents/renameFolder')).toHaveLength(0)
  })

  test('写入回复丢失但回读全部生效时提示成功，不重复提交', async ({ page }) => {
    const server = await openFiles(page)
    let writes = 0
    await page.route('**/api/v2/torrents/filePrio', (route) => {
      writes++
      server.files[3].priority = 6
      return route.abort('connectionclosed')
    })
    await priority(page, 'B').click()
    await option(page, '高').click()
    await button(page, '应用').click()
    await expect(page.getByRole('status')).toContainText('已更新文件')
    await expect(button(page, '应用')).toHaveCount(0)
    expect(writes).toBe(1)
  })

  test('延迟到达的轮询响应不会覆盖已提交的状态', async ({ page }) => {
    const server = await openFiles(page)
    let release!: () => void
    const wait = new Promise<void>((done) => {
      release = done
    })
    let held = false
    await page.route(
      '**/api/v2/torrents/files?**',
      async (route) => {
        held = true
        await wait
        await route.fulfill({ json: sample() })
      },
      { times: 1 },
    )
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect.poll(() => held).toBe(true)
    await priority(page, 'B').click()
    await option(page, '普通').click()
    await button(page, '应用').click()
    await expect(button(page, '应用')).toHaveCount(0)
    expect(server.writes).toHaveLength(1)
    await expect(priority(page, 'B')).toBeEnabled()
    const response = page.waitForResponse('**/api/v2/torrents/files?**')
    release()
    await (await response).finished()
    await expect(priority(page, 'B')).toHaveText('普通')
    await priority(page, 'B').click()
    await expect(option(page, '普通')).toHaveAttribute('aria-selected', 'true')
  })
})

test('桌面支持键盘切换，长文件名不挤出优先级与应用按钮', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 840 })
  const name = '长文件名'.repeat(24) + '.mkv'
  const server = await openFiles(page, [{ ...sample()[0], name }], true)
  const title = page.getByText(name, { exact: true })
  const height = await title.evaluate((node) => node.getBoundingClientRect().height)
  expect(height).toBeLessThan(60)
  await title.click()
  expect(await title.evaluate((node) => node.getBoundingClientRect().height)).toBeGreaterThan(height)
  await check(page, name).press('Space')
  await expect(priority(page, name)).toBeDisabled()
  await check(page, name).press('Space')
  await expect(priority(page, name)).toHaveText('高')
  await priority(page, name).press('End')
  await priority(page, name).press('Enter')
  await expect(priority(page, name)).toHaveText('最高')
  await expect(button(page, '应用')).toBeInViewport()
  expect(await page.locator('.file-entry').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true)
  await button(page, '取消').click()
  expect(server.writes).toHaveLength(0)
})
