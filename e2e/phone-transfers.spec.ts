import { expect, test, type Page } from '@playwright/test'
import { mock } from './fixture'

test.use({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true })

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const totals = (page: Page) => button(page, '查看速度概览')

test('顶栏始终显示全局速度，点击进入概览再回来保留列表位置，搜索和选择独占顶栏', async ({ page }) => {
  await mock(page)
  await page.goto('/')
  const bar = totals(page)
  await expect(bar).toContainText('29.6 MB/s')
  await expect(bar).toContainText('7.7 MB/s')
  await expect(bar).toHaveAccessibleDescription(/下载速度.*29\.6 MB\/s.*上传速度.*7\.7 MB\/s/)
  await page.locator('.status-options').getByText('做种中').tap()
  await expect(page.locator('.task').first()).toContainText('夜航船')
  await expect(bar).toContainText('29.6 MB/s')
  const scroller = page.locator('.scroller')
  await scroller.evaluate((el) => (el.scrollTop = 1350))
  await bar.tap()
  await expect(page.getByRole('region', { name: '全局概览' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await button(page, '传输').tap()
  await expect(page.locator('.status-options .chosen')).toContainText('做种中')
  await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBe(1350)
  for (const name of ['搜索', '选择']) {
    await button(page, name).tap()
    await expect(bar).toHaveCount(0)
    await button(page, '取消').tap()
    await expect(bar).toBeVisible()
  }
})

test('全局与任务速度响应增量同步，中断时不显示旧速度，恢复后区分无读数和零速', async ({ page }) => {
  const { rows } = await mock(page)
  let rid = 0
  const t = rows[0]
  await page.route('**/api/v2/sync/maindata?**', (r) => {
    ++rid
    return r.fulfill({
      json: {
        rid,
        full_update: rid !== 2,
        torrents: { [t.hash]: rid === 2 ? { dlspeed: 14600 } : t },
        server_state: {
          refresh_interval: 30000,
          ...(rid === 1 ? { dl_info_speed: 24000000, up_info_speed: 0 } : { up_info_speed: 140000 }),
        },
      },
    })
  })
  await page.goto('/')
  const bar = totals(page)
  const task = page.locator('.task').first()
  await expect(bar).toContainText('24 MB/s')
  await expect(bar).toContainText('0 B/s')
  const sync = () => page.evaluate(() => window.dispatchEvent(new Event('online')))
  await sync()
  await expect(task).toContainText('14.6 KB/s')
  await expect(bar).toContainText('24 MB/s')
  await expect(bar).toContainText('140 KB/s')
  await page.evaluate(() => window.dispatchEvent(new Event('offline')))
  await expect(bar).not.toContainText('B/s')
  await expect(task).not.toContainText('14.6 KB/s')
  await sync()
  await expect(bar).toContainText('140 KB/s')
  await expect(bar).toContainText('—')
  await expect(task).toContainText('16.8 MB/s')
})

test('名称独占整行，速度靠右，站点同名标签让位给有用标签并保留全部筛选信息', async ({ page }) => {
  const { rows } = await mock(page)
  rows[0].tags = 'aUrOra, 纪录片, 高清'
  rows[1].tags = ''
  rows[2].tags = '北极星'
  await page.route('**/trackers.json', (r) =>
    r.fulfill({ json: { 'aurora.example': 'Aurora', 'polar.example': '北极星' } }),
  )
  await page.goto('/')
  const tasks = page.locator('.task')
  const info = tasks.first().locator('.metadata')
  await expect(info).toContainText('Aurora')
  await expect(info).toContainText('纪录片')
  await expect(info).not.toContainText(/aUrOra|\+\d/)
  await expect(tasks.nth(1).locator('.metadata')).toContainText('软件')
  await expect(tasks.nth(2).locator('.metadata')).toHaveText('北极星·3.64 GB')
  await expect(tasks.first()).toContainText('68.4%')
  await expect(tasks.first()).toContainText('05:49')
  await expect(tasks.nth(3)).toContainText('4.38 GB')
  await expect(tasks.nth(3)).toContainText('3.42')
  for (const [index, speed] of [
    [0, '16.8 MB/s'],
    [3, '2.6 MB/s'],
  ] as const) {
    const row = tasks.nth(index)
    const title = (await row.locator('.filename').boundingBox())!
    const rate = (await row.getByText(speed, { exact: true }).boundingBox())!
    expect(rate.y).toBeGreaterThan(title.y + title.height)
    expect(Math.abs(title.x + title.width - rate.x - rate.width)).toBeLessThan(2)
  }
  await button(page, '筛选与排序').tap()
  await page.getByRole('dialog').getByRole('button', { name: /^标签/ }).tap()
  await page.getByRole('dialog').locator('.menu-row').filter({ hasText: '高清' }).tap()
  await button(page, '选好了').tap()
  await button(page, '应用筛选').tap()
  await expect(info).toContainText('高清')
})

test('空闲、暂停和异常没有无效零速，强制传输和校验仍显示状态', async ({ page }) => {
  const { rows } = await mock(page)
  rows[0].state = 'forcedDL'
  rows[1].state = 'checkingDL'
  rows[3].state = 'forcedUP'
  rows[6].state = 'pausedDL'
  await page.goto('/')
  const tasks = page.locator('.task')
  await expect(tasks.nth(5)).toContainText('做种中')
  await expect(tasks.nth(5)).not.toContainText('0 B/s')
  await expect(tasks.nth(5)).toContainText('3.49 GB')
  await expect(tasks.nth(6)).toContainText('已暂停')
  await expect(tasks.nth(6)).toContainText('5.35 GB')
  await expect(tasks.nth(7)).toContainText('文件缺失')
  await expect(tasks.nth(7)).not.toContainText('0 B/s')
  await expect(tasks.first()).toContainText('强制下载')
  await expect(tasks.first()).toContainText('16.8 MB/s')
  await expect(tasks.nth(3)).toContainText('强制做种')
  await expect(tasks.nth(3)).toContainText('2.6 MB/s')
  await expect(tasks.nth(1)).toContainText('校验中')
  await expect(tasks.nth(1)).not.toContainText('8.6 MB/s')
})

test('小屏紧凑多选仍能读清两项总速和大数值，速度与内容不重叠', async ({ page }) => {
  const { rows } = await mock(page)
  const t = { ...rows[3], state: 'forcedUP', uploaded: 1000000000000000, ratio: 3256.78, upspeed: 1048500000 }
  await page.addInitScript(() =>
    localStorage.setItem('qbreeze-v1:/', JSON.stringify({ dense: true, binary: true })),
  )
  await page.route('**/api/v2/sync/maindata?**', (r) =>
    r.fulfill({
      json: {
        rid: 1,
        full_update: true,
        torrents: { [t.hash]: t },
        server_state: { dl_info_speed: 1048500000, up_info_speed: 1024000000, refresh_interval: 30000 },
      },
    }),
  )
  await page.goto('/')
  const bar = totals(page)
  await expect(bar).toContainText('999.93 MiB/s')
  await expect(bar).toContainText('976.56 MiB/s')
  const row = page.locator('.task').first()
  await expect(row).toContainText('909.49 TiB')
  for (const width of [320, 375, 393, 430]) {
    await page.setViewportSize({ width, height: 740 })
    expect(await page.locator('.mobile-head').evaluate((el) => el.clientHeight)).toBeLessThanOrEqual(53)
    const bounds = (await bar.boundingBox())!
    const values = await bar
      .locator('.metric-value')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))
    expect(values).toHaveLength(2)
    for (const v of values) {
      expect(v.left).toBeGreaterThanOrEqual(bounds.x - 1)
      expect(v.right).toBeLessThanOrEqual(bounds.x + bounds.width + 1)
      expect(v.height).toBeLessThanOrEqual(21)
    }
    await button(page, '选择').tap()
    const right = (await row.getByText('999.93 MiB/s', { exact: true }).boundingBox())!
    const stats = (await row.getByText('3256.78', { exact: true }).boundingBox())!
    expect(stats.x + stats.width).toBeLessThan(right.x)
    expect(await row.evaluate((el) => el.clientHeight)).toBe(76)
    await button(page, '取消').tap()
  }
})

test('只显示当前状态有意义的数据，不把缺失、停滞和无元数据解释成零或无限时间', async ({ page }) => {
  const { rows } = await mock(page)
  Object.assign(rows[0], { state: 'stalledDL', dlspeed: 0, eta: 8640000 })
  Object.assign(rows[1], {
    state: 'metaDL',
    has_metadata: false,
    size: 0,
    progress: 0,
    amount_left: 0,
    dlspeed: 0,
    eta: 8640000,
  })
  rows[2].eta = 8640000
  Object.assign(rows[3], { uploaded: undefined, ratio: -1 })
  Object.assign(rows[4], { uploaded: 0, ratio: 0, upspeed: 0, state: 'stalledUP' })
  await page.goto('/')
  const tasks = page.locator('.task')
  await expect(tasks.first()).toContainText('下载停滞')
  await expect(tasks.first()).not.toContainText(/∞|0 B\/s/)
  await expect(tasks.first()).toContainText('剩余 5.88 GB')
  await expect(tasks.nth(1)).toContainText('获取元数据')
  await expect(tasks.nth(1)).not.toContainText(/0 B|%|剩|∞/)
  await expect(tasks.nth(2)).toContainText('4.2 MB/s')
  await expect(tasks.nth(2)).not.toContainText(/∞|剩 —/)
  await expect(tasks.nth(3)).toContainText('2.6 MB/s')
  await expect(tasks.nth(3)).not.toContainText(/已传|分享率|剩|%/)
  await expect(tasks.nth(4)).toContainText('已传 0 B')
  await expect(tasks.nth(4)).toContainText('分享率 0.00')
  await expect(tasks.nth(4)).not.toContainText(/B\/s|剩|%/)
})

test('长 Tracker 在窄屏多选时仍给短标签留出完整宽度', async ({ page }) => {
  const { rows } = await mock(page)
  rows[0].tracker = 'https://www.very-long-tracker.chronicle.example/announce'
  rows[0].tags = '保种'
  rows[0].size = 976510000000
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  await button(page, '选择').tap()
  const meta = page.locator('.task .metadata').first()
  await expect(meta).toContainText('976.51 GB')
  const tag = meta.locator('.tag-text')
  await expect(tag).toHaveText('保种')
  expect(await tag.evaluate((el) => el.clientWidth >= el.scrollWidth)).toBe(true)
  expect(await meta.locator('b').evaluate((el) => el.clientWidth)).toBeGreaterThan(48)
})

test('MOVIEPILOT 标签在短站点旁可完整显示，下载、做种和窄屏多选都不截断', async ({ page }) => {
  const { rows } = await mock(page)
  for (const i of [0, 3, 5]) rows[i].tags = 'MOVIEPILOT'
  await page.route('**/trackers.json', (r) =>
    r.fulfill({ json: { 'aurora.example': '晨光', 'mori.example': '森林', 'northwind.example': '北风' } }),
  )
  await page.goto('/')
  await expect(page.locator('.metadata b').first()).toHaveText('晨光')
  await page.evaluate(() => document.fonts.ready)
  for (const width of [393, 375, 320]) {
    await page.setViewportSize({ width, height: 760 })
    for (const action of ['选择', '取消']) {
      await button(page, action).tap()
      const tags = page.locator('.task .tag-text').filter({ hasText: 'MOVIEPILOT' })
      await expect(tags).toHaveCount(3)
      const clipped = await tags.evaluateAll((els) =>
        els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => [el.clientWidth, el.scrollWidth]),
      )
      expect(clipped, width + 'px ' + action).toEqual([])
    }
  }
})

test('短状态腾出的宽度可用于长标签，长站点和长标签同时存在也不会遮住文件大小', async ({ page }) => {
  const { rows } = await mock(page)
  rows[5].tags = 'MOVIEPILOT-蓝光原盘自动归档'
  rows[3].tracker = 'https://a-very-long-subdomain.tracker.example/announce'
  rows[3].tags = 'MOVIEPILOT-蓝光原盘自动归档'
  await page.route('**/trackers.json', (r) => r.fulfill({ json: { 'northwind.example': '北风' } }))
  await page.goto('/')
  const idle = page.locator('.task').nth(5)
  await expect(idle.locator('.metadata b')).toHaveText('北风')
  await expect(idle).toContainText('做种中')
  const tag = idle.locator('.tag-text')
  expect(await tag.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  await page.setViewportSize({ width: 320, height: 680 })
  await button(page, '选择').tap()
  const row = page.locator('.task').nth(3)
  await expect(row.locator('.sizetxt')).toHaveText('1.28 GB')
  const size = (await row.locator('.sizetxt').boundingBox())!
  const speed = (await row.getByText('2.6 MB/s', { exact: true }).boundingBox())!
  expect(size.x + size.width).toBeLessThan(speed.x)
  for (const el of [row.locator('.metadata b'), row.locator('.tag-text')]) {
    const box = (await el.boundingBox())!
    expect(box.width).toBeGreaterThan(26)
    expect(box.x + box.width).toBeLessThan(size.x)
  }
})
