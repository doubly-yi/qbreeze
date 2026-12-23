import { test, expect, type Page } from '@playwright/test'
import { mock } from './fixture'
const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
async function more(page: Page, name: string) {
  await page.goto('/')
  await btn(page, '设置').click()
  await btn(page, '工具').click()
  await btn(page, name).click()
}
test.use({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true })
test('新建分类不自动移动现有任务，标签保留现有分类', async ({ page }) => {
  const { calls } = await mock(page)
  await more(page, '管理分类与标签')
  await btn(page, '新建分类').click()
  await page.getByLabel('分类名称').fill('电影/独立')
  await page.getByLabel('分类保存路径').fill('/demo/film')
  await btn(page, '保存').click()
  await expect.poll(() => calls.some((c) => c.path === 'torrents/createCategory')).toBe(true)
  const params = new URLSearchParams(calls.find((c) => c.path === 'torrents/createCategory')!.body)
  expect(params.get('category')).toBe('电影/独立')
  expect(params.get('savePath')).toBe('/demo/film')
  expect(calls.some((c) => c.path === 'torrents/setCategory')).toBeFalsy()
  await page
    .locator('.page-host .panel-view:not([hidden])')
    .getByRole('button', { name: '标签', exact: true })
    .click()
  await page.getByLabel('新标签').fill('作品，蓝色')
  await btn(page, '创建标签').click()
  await expect.poll(() => calls.some((c) => c.path === 'torrents/createTags')).toBe(true)
  expect(new URLSearchParams(calls.find((c) => c.path === 'torrents/createTags')!.body).get('tags')).toBe(
    '作品,蓝色',
  )
})
test('制种必须明确选择来源，保持默认不开始做种', async ({ page }) => {
  const { calls } = await mock(page)
  await more(page, '制作种子')
  await page.getByLabel('源文件或目录').fill('/demo/item')
  await btn(page, '开始制作').click()
  await expect.poll(() => calls.some((c) => c.path === 'torrentcreator/addTask')).toBe(true)
  const params = new URLSearchParams(calls.find((c) => c.path === 'torrentcreator/addTask')!.body)
  expect(params.get('sourcePath')).toBe('/demo/item')
  expect(params.get('startSeeding')).toBe('false')
})
test('RSS 文件夹与订阅文章操作只使用正确的层次路径', async ({ page }) => {
  const { calls, prefs } = await mock(page)
  Object.assign(prefs, { rss_processing_enabled: true })
  await page.route('**/api/v2/rss/items**', (r) =>
    r.fulfill({
      json: {
        测试: {
          小站: {
            uid: 'abc',
            url: 'https://rss.example/feed?key=private',
            articles: [
              { title: '最新一集', id: '42', torrentURL: 'https://example.org/ep.torrent', isRead: false },
            ],
          },
        },
      },
    }),
  )
  await more(page, 'RSS 订阅')
  await page.getByRole('button', { name: /小站/ }).click()
  await expect(page.locator('.page-host .panel-view:not([hidden])')).not.toContainText('key=private')
  await btn(page, '标为已读').click()
  await expect.poll(() => calls.some((c) => c.path === 'rss/markAsRead')).toBe(true)
  const params = new URLSearchParams(calls.find((c) => c.path === 'rss/markAsRead')!.body)
  expect(params.get('itemPath')).toBe('测试\\小站')
  expect(params.get('articleId')).toBe('42')
  await btn(page, '添加此任务').click()
  await expect(page.getByLabel('下载链接')).toHaveValue('https://example.org/ep.torrent')
})
test('搜索插件结果进入添加页，未经确认不提交下载', async ({ page }) => {
  const { calls } = await mock(page)
  await page.route('**/api/v2/search/plugins', (r) =>
    r.fulfill({
      json: [{ name: 'demo', fullName: '测试', enabled: true, version: '1.0', supportedCategories: [] }],
    }),
  )
  await page.route('**/api/v2/search/start', (r) => r.fulfill({ json: { id: 3 } }))
  await page.route('**/api/v2/search/results**', (r) =>
    r.fulfill({
      json: {
        status: 'Stopped',
        total: 1,
        results: [
          {
            fileName: 'Ubuntu Download',
            engineName: 'demo',
            fileSize: 1256,
            nbSeeders: 10,
            nbLeechers: 3,
            fileUrl: 'https://search.example/result.torrent',
          },
        ],
      },
    }),
  )
  await more(page, '种子搜索')
  await page.getByPlaceholder('搜索关键词').fill('Ubuntu')
  await btn(page, '开始搜索').click()
  await expect(page.locator('.page-host .panel-view:not([hidden])')).toContainText('Ubuntu Download')
  await btn(page, '添加搜索结果').click()
  await expect(page.getByLabel('下载链接')).toHaveValue('https://search.example/result.torrent')
  expect(calls.some((c) => c.path === 'torrents/add')).toBeFalsy()
})
