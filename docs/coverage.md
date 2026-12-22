# 功能对照

基线为 [qBittorrent 5.2.3 自带 WebUI](https://github.com/qbittorrent/qBittorrent/tree/release-5.2.3/src/webui/www)。按原生页面实际引用的独立 Web API 路径计，qBreeze 使用其中 97 / 104 个（93.3%）。一个接口可能支撑多种操作，每个接口的选项和界面细节也不尽相同。因此这个比例只描述接口覆盖，不能推算所有操作的完成度或测试通过率。

## 常用操作

| 工作 | 入口和范围 |
| --- | --- |
| 找任务 | 最新添加在前。可搜索名称、哈希、站点域名或简称、分类、标签、保存路径。支持多站点、多标签交并、排除标签、组合筛选和状态筛选 |
| 批量操作 | 本屏、全部结果、逐项、桌面 Shift 范围。启动、停止、强制、分类、标签、去向、限速、达限动作、队列、重新汇报、校验和移除 |
| 添加 | 链接、磁力链接、哈希、多个种子文件，桌面支持拖放。单条来源可预览并选文件，支持保存路径、独立下载目录、标签、分类、管理模式、启动选项和分享限制 |
| 详情 | 概览、完整信息、文件树、优先级、文件与目录重命名、Tracker、用户、分片、Web 种子。支持复制和导出 |
| 监控 | 全局概览、传输统计、剩余空间、缓存、限速、备用模式、运行及用户日志 |
| 管理 | 分类和标签维护、站点简称、首选项、版本信息、跨设备手动备份显示偏好 |
| 工具 | 制作种子、RSS 订阅与自动下载规则、调用服务器已有搜索插件并管理它们 |
| 设备 | 跟随系统或固定深浅色、紧凑行高、单位、刷新间隔。桌面提供 77 个可选字段，手机根据任务状态切换指标 |

5.2.3 测试实例返回的 223 个偏好键中，204 个提供编辑入口。其余 19 个只读或隐藏，包含安全防护、执行命令、API 密钥等。可用字段由服务端返回值决定。详见 [设置定义和只读清单](../src/settings.ts) 与 [列表列定义](../src/columns.ts)。偏好项数量独立计算，不加入上面的路径比例。

## 路径清单

以下名称省略了 `api/v2/` 和第一列的模块前缀。表内列出 UI 有实际入口的调用，包括按动作动态拼接的路径。

| 模块 | 已接入的方法 |
| --- | --- |
| app | buildInfo getDirectoryContent networkInterfaceAddressList networkInterfaceList preferences setPreferences version |
| auth | login logout |
| clientdata | load store |
| log | main peers |
| rss | addFeed addFolder items markAsRead matchingArticles moveItem refreshItem removeItem removeRule renameRule rules setFeedURL setRule |
| search | delete enablePlugin plugins results start stop uninstallPlugin updatePlugins |
| sync | maindata torrentPeers |
| torrentcreator | addTask deleteTask status torrentFile |
| torrents | add addPeers addTags addTrackers addWebSeeds categories createCategory createTags delete deleteTags editCategory editTracker editWebSeed export fetchMetadata filePrio files parseMetadata pieceAvailability pieceStates properties reannounce recheck removeCategories removeTags removeTrackers removeWebSeeds rename renameFile renameFolder saveMetadata setAutoManagement setCategory setForceStart setLocation setShareLimits setSuperSeeding start stop toggleFirstLastPiecePrio toggleSequentialDownload trackers webseeds |
| torrents | decreasePrio increasePrio topPrio bottomPrio uploadLimit downloadLimit setUploadLimit setDownloadLimit |
| transfer | banPeers toggleSpeedLimitsMode uploadLimit downloadLimit setUploadLimit setDownloadLimit |

### 未提供入口

| 模块 | 未接入的方法 |
| --- | --- |
| app | cookies deleteAPIKey rotateAPIKey sendTestEmail setCookies shutdown |
| search | installPlugin |

需要在 qB 上管理网站 Cookie、轮换或删除 API 密钥、发送测试邮件、关闭服务或安装搜索插件时，请暂时切回原生 WebUI。qBreeze 也有基线之外的操作，包括显示 Web API 版本、修改任务注释、替换全部标签、分别修改保存和未完成目录、设置 RSS 刷新间隔。

## 复核

在仓库根目录用 Node.js 24 或更高版本运行以下命令。第二个命令接收已解压的 qBittorrent 5.2.3 源码目录，不会连接 qB 服务。

```sh
node scripts/audit.mjs
node scripts/audit.mjs /path/to/qBittorrent
```

脚本核对本表、应用源文件和可选的上游源码。原生页面有 92 个直接写出的路径，另计 [队列优先级 4 个](https://github.com/qbittorrent/qBittorrent/blob/release-5.2.3/src/webui/www/private/scripts/mocha-init.js) 和 [全局及任务限速 8 个](https://github.com/qbittorrent/qBittorrent/blob/release-5.2.3/src/webui/www/private/speedlimit.html)。重复调用只计一次。静态扫描无法证明服务器执行成功。

## 验证范围

- `npm test` 覆盖增量同步、过滤和排序、标题压缩、文件树、请求编码、偏好差异、缓存边界和覆盖清单。
- `npm run test:e2e` 使用合成数据在 Chrome 和 WebKit 中测试列表、触摸操作、设置和任务流程。不会访问真实 qB 实例。
- 集成验收使用隔离的 qBittorrent 5.2.3 和临时文件，验证登录和会话过期、添加和导出、优先级、任务与目录变更、保留或删除数据、标签分类、限速、队列、设置冲突、RSS 管理、制种和离线回退。
- 断网环境无法验证第三方搜索服务、真实站点响应和对等用户传输。WebKit 桌面运行环境可验证引擎兼容性，仍需在实体 iPhone 上确认外观、键盘与系统集成。
