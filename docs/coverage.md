# 功能对照

对照 qBittorrent 5.2.3，qBreeze 已接入[原生 WebUI](https://github.com/qbittorrent/qBittorrent/tree/release-5.2.3/src/webui/www) 引用的 **104 / 104** 条 Web API 路径，以及[服务端控制器](https://github.com/qbittorrent/qBittorrent/tree/release-5.2.3/src/webui/api)中另外 19 条路径，合计 **123 / 123**。统计单位是去重后的接口路径。一个接口可能有多个参数、调用方式和界面操作，路径统计无法代表所有功能细节或测试通过率。

## 常用操作

| 工作 | 入口和范围 |
| --- | --- |
| 找任务 | 最新添加在前。可搜索名称、哈希、站点域名或简称、分类、标签、保存路径。支持多站点、多标签交并、排除标签、组合筛选和状态筛选 |
| 批量操作 | 本屏、全部结果、逐项、桌面 Shift 范围。启动、停止、强制、分类、标签、去向、限速、达限动作、队列、重新汇报、校验和移除 |
| 添加 | 链接、磁力链接、哈希、多个种子文件，桌面支持拖放。单条来源可预览并选文件，支持保存路径、独立下载目录、标签、分类、管理模式、启动选项和分享限制 |
| 详情 | 概览、完整信息、文件树、目录勾选、单项和跨目录批量优先级、修改冲突提示、文件与目录重命名、Tracker、用户、分片、Web 种子。支持复制和导出 |
| 监控 | 全局和单任务速度图、上传排行、传输统计、剩余空间、缓存、限速、备用模式、运行及用户日志 |
| 管理 | 分类与标签维护、内置和自定义站点简称、首选项、网站 Cookie、API 密钥、测试邮件、确认关闭服务、版本信息和跨设备自动同步显示偏好 |
| 工具 | 制作种子、RSS 订阅与自动下载规则、搜索、插件安装、更新、启停与卸载 |
| 设备 | 跟随系统或固定深浅色、紧凑行高、单位、刷新间隔。桌面提供 77 个可选字段，手机根据任务状态切换指标 |

## 偏好设置

[qB 5.2.3 的设置控制器](https://github.com/qbittorrent/qBittorrent/blob/release-5.2.3/src/webui/api/appcontroller.cpp)返回 223 个偏好键。以下数量按键名统计，独立于接口路径数量。

| 处理方式 | 数量 | 说明 |
| --- | ---: | --- |
| 常规编辑 | 204 | 保存时只提交有变化的字段及必要的关联字段 |
| 分组编辑 | 16 | 登录例外、WebUI 防护、自定义响应头、证书与请求防护、外部程序。每组单独确认并检查并发修改 |
| 单独管理 | 1 | API 密钥使用专用的生成、轮换和删除接口 |
| 只读 | 2 | 已拉取的 Tracker 列表和当前网络接口名称由 qB 生成，服务端未提供直接写入方式 |

此外，WebUI 密码只能写入，修改时需要输入两次。密码不在上述 223 个返回字段里。配置项会根据服务端实际返回值显示。详见[常规项](../src/settings.ts)、[分组项](../src/protected.ts)与[列表字段](../src/columns.ts)。

## 路径清单

以下名称省略了 `api/v2/` 和第一列的模块前缀。表内列出 UI 有实际入口的调用，包括按动作动态拼接的路径。

| 模块 | 已接入的方法 |
| --- | --- |
| app | buildInfo cookies deleteAPIKey getDirectoryContent networkInterfaceAddressList networkInterfaceList preferences rotateAPIKey sendTestEmail setCookies setPreferences shutdown version |
| auth | login logout |
| clientdata | load store |
| log | main peers |
| rss | addFeed addFolder items markAsRead matchingArticles moveItem refreshItem removeItem removeRule renameRule rules setFeedURL setRule |
| search | delete enablePlugin installPlugin plugins results start stop uninstallPlugin updatePlugins |
| sync | maindata torrentPeers |
| torrentcreator | addTask deleteTask status torrentFile |
| torrents | add addPeers addTags addTrackers addWebSeeds categories createCategory createTags delete deleteTags editCategory editTracker editWebSeed export fetchMetadata filePrio files parseMetadata pieceAvailability pieceStates properties reannounce recheck removeCategories removeTags removeTrackers removeWebSeeds rename renameFile renameFolder saveMetadata setAutoManagement setCategory setForceStart setLocation setShareLimits setSuperSeeding start stop toggleFirstLastPiecePrio toggleSequentialDownload trackers webseeds |
| torrents | decreasePrio increasePrio topPrio bottomPrio uploadLimit downloadLimit setUploadLimit setDownloadLimit |
| transfer | banPeers toggleSpeedLimitsMode uploadLimit downloadLimit setUploadLimit setDownloadLimit |

### 服务端的其他接口

| 模块 | 已接入的方法 |
| --- | --- |
| app | defaultSavePath processInfo webapiVersion |
| rss | setFeedRefreshInterval |
| search | downloadTorrent status |
| torrents | count info pieceHashes setComment setDownloadPath setSavePath setTags tags SSLParameters setSSLParameters |
| transfer | info setSpeedLimitsMode speedLimitsMode |

这些接口用于读取最新默认保存目录、查看运行时间和网络状态、显示版本、设置 RSS 刷新间隔、跟踪搜索进度、按默认设置直接添加结果、核对删除目标和标签、查看分片哈希、编辑注释、设置路径、管理单个 SSL 种子证书和确认备用限速模式。旧版 qB 不支持直接指定限速模式时，才在核对状态后使用切换接口。

## 复核

在仓库根目录用 Node.js 24 或更高版本运行以下命令。第二个命令接收已解压的 qBittorrent 5.2.3 源码目录，不会连接 qB 服务。

```sh
node scripts/audit.mjs
node scripts/audit.mjs /path/to/qBittorrent
```

不传参数时脚本检查本表、重复项和应用源码引用。传入上游源码后，脚本还会独立比对原生页面与服务端各控制器的 Action 声明及定义。原生页面有 92 个直接写出的路径，另计 [队列优先级 4 个](https://github.com/qbittorrent/qBittorrent/blob/release-5.2.3/src/webui/www/private/scripts/mocha-init.js) 和 [全局及任务限速 8 个](https://github.com/qbittorrent/qBittorrent/blob/release-5.2.3/src/webui/www/private/speedlimit.html)。重复调用只计一次。静态扫描无法证明服务器执行成功。

## 验证范围

0.4.0 通过 76 项单元测试和 356 项浏览器测试，Chrome 和 WebKit 各 178 项。覆盖跨设备显示偏好、首次导入旧备份、断网补传、手机窄屏多选和桌面侧栏双向速度。模拟跨天、切回页面及网络重连，确认已读取的偏好和已检查的版本不会重复请求。版本检查还覆盖手动查询、请求失败和无效版本号。

在独立的 qBittorrent 5.2.3 实例上，两个浏览器同时调整不同列宽，两项修改都保留。先后修改同一主题后，另一个页面在刷新时才应用最后保存的值。两款浏览器均验证了从 0.3.4 升级、回退、再次升级和离线载入。

0.3.4 通过 72 项单元测试和 330 项浏览器测试，Chrome 和 WebKit 各 165 项。手机传输列表在 320、375、393 像素宽度下检查了短站名旁的 `MOVIEPILOT` 标签，覆盖浏览和多选模式。长站名与长标签并排时，还检查了大小和传输速度的位置。

手机详情测试模拟 0、54、59 像素的顶部安全区，对比打开详情、进入更多操作和返回列表时的页面顶边像素。另在构建包上验证了浅色和深色、软键盘及叠加确认框。系统状态栏由 iOS 绘制，仍需实体 iPhone 确认。

从 0.3.3 升级、回退再升级后，两款浏览器均能断网载入对应的应用外壳。另在 WebKit 中模拟重连与刷新同时发生，在线页面使用了目标版本的脚本和样式，但离线缓存偶尔未能在测试时限内完成切换。

0.3.3 通过 72 项单元测试和 320 项浏览器测试，Chrome 和 WebKit 各 160 项。手机传输页使用合成数据检查了 21 种任务状态，覆盖 320 至 768 像素的 11 种屏宽、普通与紧凑行高、浏览与多选模式。另在 2,099 个任务的列表中连续更新同一任务，检查下载、做种和停止时的字段切换，以及从概览返回后的滚动位置。

Chrome 和 WebKit 在本地验证了从 0.3.2 升级、回退和再次升级的流程。刷新后保留本机主题、紧凑模式与站点简称。同步中断时隐藏旧速度，重新连接后使用新读数。

0.3.2 通过 72 项单元测试和 306 项浏览器测试。Chrome 和 WebKit 各运行 153 项浏览器测试。速度图测试覆盖手机和桌面的 60 秒窗口、切到后台再返回、过滤中断前发出的迟到响应，以及任务详情和概览的曲线一致性。另用 5,000 组非等间隔读数检查曲线通过采样点，且每一段都在两端实测值之间。

速度图压力测试用 2,099 个活跃任务模拟一小时的传输，每秒采样一次，期间中断 7 次。逐秒核对全局读数和时间窗口，逐项核对任务重连后的首个点、最近 60 秒的上传下载数据及退出后的清理。

0.3.0 通过 68 项单元测试和 296 项浏览器测试。下列接口集成验收和升级记录来自该版本。

- `npm test` 覆盖增量同步、过滤和排序、标题压缩、速度采样、恢复同步与曲线峰值、文件草稿和冲突、文件树、请求编码、偏好差异、缓存边界和覆盖清单。
- `npm run test:e2e` 使用合成数据在 Chrome 和 WebKit 中测试列表、独立页面、横滑分栏、分层返回、抽屉与表格位置、键盘焦点、修改后切换分栏和窗口大小、设置分组、拖动排序、键盘与触控选项、手机输入聚焦和多指手势、站点简称优先级和任务流程。不会访问真实 qB 实例。
- 0.3.0 的集成验收使用隔离的 qBittorrent 5.2.3 和临时文件。按浏览器从构建产物实际发出的请求去重，仅计入 qB 返回 2xx 的路径。测试准备、清理和脚本查询单独执行，不计入浏览器覆盖。关闭服务安排在最后，仅对临时实例执行。Chrome 和 WebKit 各有 123 条不同路径返回成功。
- 功能验证包括登录和会话过期、添加和导出、优先级、任务与目录变更、删除时保留或移除文件、标签分类、限速、队列、设置冲突、RSS 管理、制种及离线回退。另用临时凭据验证 Cookie、API 密钥、修改密码和 SSL 证书，使用本机邮件接收器与离线搜索插件。备用限速的旧版分支通过模拟 404 触发，封禁操作使用测试地址。
- Chrome 和 WebKit 分别验证了在同一目录下从 0.2.0 升级、回退和再次升级。普通刷新后主题、行高和自定义站点简称保留，断网后可打开应用外壳，重新联网后恢复同步。另模拟部署失败并检查旧版恢复。
- 手机测试检查登录、搜索、添加与编辑字段的聚焦，以及双指跨区域时取消长按、侧滑和详情下拉。Chrome 还用多点触控事件核对了页面比例。桌面窄窗口与触屏宽屏分别检查了缩放限制的适用范围。
- 一条路径返回成功不能代表所有参数组合都正确。未逐项写入全部偏好，也未验证第三方搜索服务、外部邮件投递、真实站点响应和对等用户传输。WebKit 测试仍需配合实体 iPhone 确认键盘和系统集成。
