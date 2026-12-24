import { expect, test, type Page } from '@playwright/test'
import { isWrite, mock } from './fixture'

const prefix = 'qbreeze.display.v2.'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const toggle = (page: Page) => page.getByRole('checkbox', { name: '跨设备同步' })
const cached = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('qbreeze-v1:/') ?? '{}'))
const online = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('online')))
async function appearance(page: Page) {
  await button(page, '设置').click()
  await button(page, '界面与显示').click()
  await expect(toggle(page)).toBeVisible()
}
async function visibility(page: Page, hidden: boolean) {
  await page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { configurable: true, value })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
}

test('两台电脑自动同步目录列、顺序、宽度和排序，不同步侧栏或任务路径', async ({ page, browser }) => {
  await page.setViewportSize({ width: 1440, height: 850 })
  const { clientData, rows } = await mock(page)
  rows.splice(3)
  rows.forEach((t) => (t.save_path = '/demo/download/show'))
  await page.goto('/')
  await button(page, '收起概览侧栏').click()
  await button(page, '自选显示列').click()
  await page.getByLabel('保存目录', { exact: true }).check()
  await button(page, '拖动排序 保存目录').press('Home')
  await button(page, '完成').click()
  await expect(page.locator('.dhead').nth(1)).toHaveText('保存目录')
  await page.getByRole('separator', { name: '调整保存目录列宽' }).press('ArrowRight')
  await page.locator('.sort-column').filter({ hasText: '保存目录' }).click()
  await expect.poll(() => clientData[prefix + 'order']).toEqual({ sort: 'basename_save_path', desc: true })
  const width = (await page.locator('.key-basename_save_path').first().boundingBox())!.width
  expect(clientData[prefix + 'widths.basename_save_path']).toBe(width)
  expect(Object.keys(clientData).sort()).toEqual(
    ['columns', 'order', 'widths.basename_save_path'].map((x) => prefix + x),
  )
  expect(JSON.stringify(clientData)).not.toContain('/demo/')
  const second = await browser.newContext({ viewport: { width: 1440, height: 850 } })
  try {
    const other = await second.newPage()
    const remote = await mock(other, undefined, clientData)
    remote.rows.splice(2)
    remote.rows.forEach((t) => (t.save_path = '/demo/download/show/'))
    await other.goto(page.url())
    await expect(other.locator('.dhead.sorted')).toHaveText('保存目录')
    await expect(other.locator('.dhead').nth(1)).toHaveText('保存目录')
    const cell = other.locator('.key-basename_save_path').first()
    await expect(cell).toHaveText('show')
    expect((await cell.boundingBox())!.width).toBe(width)
    await expect(button(other, '收起概览侧栏')).toBeVisible()
    expect(remote.calls.filter(isWrite)).toEqual([])
    await other.getByRole('separator', { name: '调整保存目录列宽' }).press('Home')
    await expect.poll(() => clientData[prefix + 'widths.basename_save_path']).toBe(false)
    await visibility(page, true)
    await visibility(page, false)
    expect((await cached(page)).widths).toEqual({ basename_save_path: width })
    await page.reload()
    await expect.poll(async () => (await cached(page)).widths).toEqual({})
    await expect(button(page, '展开概览侧栏')).toBeVisible()
  } finally {
    await second.close()
  }
})

test('手机与电脑共享主题、单位和刷新频率，紧凑行高分别保存', async ({ page, browser }) => {
  await page.setViewportSize({ width: 393, height: 852 })
  const { clientData } = await mock(page)
  await page.goto('/')
  await appearance(page)
  await expect(toggle(page)).toBeChecked()
  await button(page, '深色').click()
  await page.getByLabel('紧凑行高').check()
  await page.getByLabel(/使用二进制单位/).check()
  await page.getByRole('combobox', { name: /列表刷新频率/ }).click()
  await page.getByRole('option', { name: '5 秒', exact: true }).click()
  await expect.poll(() => clientData[prefix + 'refresh']).toBe(5000)
  await expect(page.locator('html')).toHaveClass(/dense/)
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 850 } })
  try {
    const pc = await desktop.newPage()
    await mock(pc, undefined, clientData)
    await pc.goto(page.url())
    await appearance(pc)
    await expect(button(pc, '深色')).toHaveAttribute('aria-pressed', 'true')
    await expect(pc.getByLabel('紧凑行高')).not.toBeChecked()
    await expect(pc.getByLabel(/使用二进制单位/)).toBeChecked()
    await expect(pc.getByRole('combobox', { name: /列表刷新频率/ })).toContainText('5 秒')
    await button(pc, '浅色').click()
    await expect.poll(() => clientData[prefix + 'theme']).toBe('light')
    await online(page)
    await expect(button(page, '深色')).toHaveAttribute('aria-pressed', 'true')
    await page.reload()
    await appearance(page)
    await expect(button(page, '浅色')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByLabel('紧凑行高')).toBeChecked()
  } finally {
    await desktop.close()
  }
})

test('首次升级只上传自定义显示项，已有云端配置优先，再次打开不回写', async ({ page }) => {
  const { clientData, calls } = await mock(page, undefined, {
    [prefix + 'theme']: 'light',
    [prefix + 'order']: { desc: false, sort: 'name' },
  })
  await page.addInitScript(() =>
    localStorage.setItem(
      'qbreeze-v1:/',
      JSON.stringify({
        theme: 'dark',
        sort: 'size',
        aliases: { 'aurora.example': '极光' },
        widths: { tracker: 305 },
        overviewCollapsed: true,
        password: 'secret',
      }),
    ),
  )
  await page.goto('/')
  await expect(page.locator('.dhead.sorted')).toHaveText('任务名称')
  await expect.poll(() => clientData[prefix + 'aliases.aurora.example']).toBe('极光')
  expect(clientData[prefix + 'theme']).toBe('light')
  expect(clientData[prefix + 'widths.tracker']).toBe(305)
  expect(JSON.stringify(clientData)).not.toContain('secret')
  await page.reload()
  await expect.poll(() => calls.filter((c) => c.path === 'clientdata/load').length).toBe(2)
  await appearance(page)
  await expect(page.getByText('已同步', { exact: true })).toBeVisible()
  expect(calls.filter(isWrite)).toHaveLength(1)
})

test('兼容旧备份且保留原数据，其他客户端的字段和凭据不会带到新配置', async ({ page }) => {
  const legacy = {
    theme: 'dark',
    binary: true,
    columns: ['name', 'tracker', 'bad'],
    aliases: { 'aurora.example': '极光' },
    password: 'secret',
    overviewCollapsed: true,
  }
  const { clientData, calls } = await mock(page, undefined, { 'qbreeze.display.v1': legacy, other: 'keep' })
  await page.goto('/')
  await expect(page.locator('.dhead')).toHaveCount(2)
  await expect(page.locator('.key-tracker').first()).toHaveText('极光 +1')
  await expect.poll(() => clientData[prefix + 'binary']).toBe(true)
  expect(clientData['qbreeze.display.v1']).toEqual(legacy)
  expect(clientData.other).toBe('keep')
  expect(clientData[prefix + 'columns']).toEqual(['name', 'tracker'])
  expect((await cached(page)).overviewCollapsed).toBe(false)
  const post = calls.find((c) => c.path === 'clientdata/store')!
  expect(post.body).not.toMatch(/secret|overviewCollapsed|other|bad/)
})

test('关闭同步后保留本机修改，重载不读写，重新开启读取服务器', async ({ page }) => {
  const { clientData, calls } = await mock(page, undefined, { [prefix + 'theme']: 'light' })
  await page.goto('/')
  await appearance(page)
  await toggle(page).uncheck()
  await button(page, '深色').click()
  const requests = () => calls.filter((c) => c.path.startsWith('clientdata/'))
  const count = requests().length
  await page.reload()
  await appearance(page)
  await expect(toggle(page)).not.toBeChecked()
  await expect(button(page, '深色')).toHaveAttribute('aria-pressed', 'true')
  expect(requests()).toHaveLength(count)
  await toggle(page).check()
  await expect(button(page, '浅色')).toHaveAttribute('aria-pressed', 'true')
  expect(clientData[prefix + 'theme']).toBe('light')
  expect(requests().filter(isWrite)).toEqual([])
})

test('写入失败后刷新仍能重试，只合并本机修改的站点和远端的其他修改', async ({ page }) => {
  const { clientData } = await mock(page, undefined, { [prefix + 'aliases.aurora.example']: '原名' })
  await page.route('**/api/v2/clientdata/store', (r) => r.fulfill({ status: 503 }), { times: 1 })
  await page.goto('/')
  await appearance(page)
  await button(page, '站点简称').click()
  await button(page, '编辑简称 aurora.example').click()
  await page.getByRole('textbox', { name: '站点简称' }).fill('本机修改')
  const failure = page.waitForResponse((r) => r.url().endsWith('/clientdata/store') && r.status() === 503)
  await button(page, '保存').click()
  await failure
  expect((await cached(page)).sync.pending).toContain('aliases.aurora.example')
  clientData[prefix + 'aliases.green.example'] = '远端修改'
  clientData[prefix + 'theme'] = 'dark'
  await page.reload()
  await expect.poll(() => clientData[prefix + 'aliases.aurora.example']).toBe('本机修改')
  expect(clientData[prefix + 'aliases.green.example']).toBe('远端修改')
  expect((await cached(page)).aliases).toEqual({ 'aurora.example': '本机修改', 'green.example': '远端修改' })
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect.poll(async () => (await cached(page)).sync.pending).toEqual([])
})

test('接口异常不阻塞任务，恢复联机后自动保留断网时的编辑', async ({ page }) => {
  const { clientData, calls } = await mock(page)
  await page.route('**/api/v2/clientdata/load**', (r) => r.fulfill({ json: [] }), { times: 1 })
  await page.goto('/')
  await expect(page.locator('.drow').first()).toBeVisible()
  await appearance(page)
  await expect(page.getByText('同步失败，刷新后重试')).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event('offline')))
  await button(page, '深色').click()
  await expect.poll(async () => (await cached(page)).theme).toBe('dark')
  expect(calls.filter(isWrite)).toHaveLength(0)
  clientData[prefix + 'binary'] = true
  await online(page)
  await expect(page.getByText('已同步', { exact: true })).toBeVisible()
  expect(clientData[prefix + 'theme']).toBe('dark')
  await expect(page.getByLabel(/使用二进制单位/)).toBeChecked()
})

test('读写有延迟时保留最新操作，连续改动按顺序保存', async ({ page }) => {
  const { clientData, calls } = await mock(page)
  let finishLoad!: () => void, finishSave!: () => void
  const loading = new Promise<void>((resolve) => {
    finishLoad = resolve
  })
  const saving = new Promise<void>((resolve) => {
    finishSave = resolve
  })
  await page.route(
    '**/api/v2/clientdata/load**',
    async (r) => {
      await loading
      await r.fulfill({ json: { [prefix + 'theme']: 'light' } })
    },
    { times: 1 },
  )
  await page.route(
    '**/api/v2/clientdata/store',
    async (r) => {
      await saving
      await r.fallback()
    },
    { times: 1 },
  )
  await page.goto('/')
  await appearance(page)
  await button(page, '深色').click()
  const sent = page.waitForRequest((r) => r.url().endsWith('/clientdata/store'))
  finishLoad()
  await sent
  await expect(button(page, '深色')).toHaveAttribute('aria-pressed', 'true')
  await button(page, '跟随系统').click()
  finishSave()
  await expect.poll(() => clientData[prefix + 'theme']).toBe('auto')
  await expect(page.getByText('已同步', { exact: true })).toBeVisible()
  const stores = calls.filter((c) => c.path === 'clientdata/store')
  expect(stores.map((c) => JSON.parse(new URLSearchParams(c.body).get('data')!)[prefix + 'theme'])).toEqual([
    'dark',
    'auto',
  ])
  expect((await cached(page)).sync.pending).toEqual([])
})

test('只在打开时读取，跨天、切回前台和网络重连都不拉取，刷新后应用新版布局', async ({ page }) => {
  const { clientData, calls } = await mock(page, undefined, {
    [prefix + 'order']: { sort: 'name', desc: false },
  })
  await page.clock.install()
  await page.goto('/')
  await expect(page.locator('.dhead.sorted')).toHaveText('任务名称')
  await page.locator('.drow .dcheck').first().click()
  await button(page, '自选显示列').click()
  const tag = page.getByLabel('标签', { exact: true })
  await tag.check()
  clientData[prefix + 'columns'] = ['name', 'tracker', 'size']
  clientData[prefix + 'order'] = { sort: 'size', desc: true }
  await page.clock.fastForward(25 * 3600 * 1000)
  await visibility(page, true)
  await visibility(page, false)
  const refreshed = page.waitForResponse((r) => r.url().includes('sync/maindata'))
  await page.evaluate(() => window.dispatchEvent(new Event('offline')))
  await online(page)
  await refreshed
  await expect(page.locator('.dhead.sorted')).toHaveText('任务名称')
  await expect(tag).toBeChecked()
  await button(page, '关闭').click()
  await expect(page.locator('.pc-select')).toContainText('已选 1 项')
  await expect(page.locator('.dhead')).not.toHaveCount(3)
  expect(calls.filter((c) => c.path === 'clientdata/load')).toHaveLength(1)
  await page.reload()
  await expect(page.locator('.dhead.sorted')).toHaveText('大小')
  await expect(page.locator('.dhead')).toHaveCount(3)
  expect(calls.filter((c) => c.path === 'clientdata/load')).toHaveLength(2)
  expect(calls.filter(isWrite)).toHaveLength(0)
})

test('同步关闭后忽略迟到的服务器响应，恢复前不提交本机修改', async ({ page }) => {
  const { calls } = await mock(page)
  let release!: () => void
  const wait = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/v2/clientdata/load**', async (r) => {
    await wait
    await r.fulfill({ json: { [prefix + 'theme']: 'dark' } })
  })
  await page.goto('/')
  await appearance(page)
  await toggle(page).uncheck()
  await button(page, '浅色').click()
  const response = page.waitForResponse((r) => r.url().includes('clientdata/load'))
  release()
  await response
  await online(page)
  await expect(page.getByText('仅保存在本机')).toBeVisible()
  await expect(button(page, '浅色')).toHaveAttribute('aria-pressed', 'true')
  expect(calls.filter(isWrite)).toHaveLength(0)
})

test('两台电脑同时改不同列宽分别保存，同一项以最后保存为准，打开期间不再拉取', async ({ page, browser }) => {
  const a = await mock(page)
  a.rows.splice(2)
  const context = await browser.newContext({ viewport: { width: 1440, height: 850 } })
  try {
    const other = await context.newPage()
    const b = await mock(other, undefined, a.clientData)
    b.rows.splice(2)
    await page.setViewportSize({ width: 1440, height: 850 })
    await page.goto('/')
    await other.goto(page.url())
    for (const p of [page, other]) await expect.poll(async () => (await cached(p)).sync?.initialized).toBe(true)
    const resize = (p: Page, label: string) =>
      p.getByRole('separator', { name: '调整' + label + '列宽' }).press('ArrowRight')
    await Promise.all([resize(page, '任务名称'), resize(other, '站点')])
    await expect
      .poll(() => Object.keys(a.clientData).sort())
      .toEqual([prefix + 'widths.name', prefix + 'widths.tracker'])
    const widths = {
      name: a.clientData[prefix + 'widths.name'],
      tracker: a.clientData[prefix + 'widths.tracker'],
    }
    expect((await cached(page)).widths).toEqual({ name: widths.name })
    expect((await cached(other)).widths).toEqual({ tracker: widths.tracker })
    await Promise.all([appearance(page), appearance(other)])
    await button(page, '深色').click()
    await expect.poll(() => a.clientData[prefix + 'theme']).toBe('dark')
    await other.getByLabel(/使用二进制单位/).check()
    await expect.poll(() => a.clientData[prefix + 'binary']).toBe(true)
    expect(a.clientData[prefix + 'theme']).toBe('dark')
    await expect(button(other, '跟随系统')).toHaveAttribute('aria-pressed', 'true')
    await button(other, '浅色').click()
    await expect.poll(() => a.clientData[prefix + 'theme']).toBe('light')
    await expect(button(page, '深色')).toHaveAttribute('aria-pressed', 'true')
    for (const { calls } of [a, b]) {
      const reads = calls.filter((c) => c.path === 'clientdata/load')
      expect(reads).toHaveLength(1)
      expect(reads[0].body).not.toContain('secret')
      for (const c of calls.filter(isWrite)) {
        expect(c.path).toBe('clientdata/store')
        expect(Object.keys(JSON.parse(new URLSearchParams(c.body).get('data')!))).toHaveLength(1)
      }
    }
    await page.reload()
    await appearance(page)
    await expect(button(page, '浅色')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByLabel(/使用二进制单位/)).toBeChecked()
    expect((await cached(page)).widths).toEqual(widths)
  } finally {
    await context.close()
  }
})
