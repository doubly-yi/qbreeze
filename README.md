# qBreeze

适合手机单手操作的 qBittorrent 替代 WebUI，支持 iOS 主屏幕 Web App 和桌面浏览器。界面使用简体中文，默认跟随系统切换深浅色。

<p>
  <img src="docs/images/phone-light.png" alt="浅色任务列表" width="310">
  <img src="docs/images/phone-dark.png" alt="深色任务列表" width="310">
</p>

## 手机

- 最近添加的任务排在前面。长名称保留集数和结尾，点开查看全名。下载时看进度、速度和预计剩余时间，做种时看上传速度、累计上传和分享率。
- 底部的**站点**按 Tracker 主机名筛选，可给常用站点设置简称。**标签**可多选，筛选面板还可指定必须同时包含的标签、排除标签、分类和路径。
- 左滑启动或停止，长按进入多选。可选择当前屏幕或全部筛选结果。删除确认沿用 qB 的默认设置，临时改选只影响当次操作。
- 点 **+**，在一页内粘贴链接、选取种子文件、指定分类、标签和保存路径。单项添加后可以直接查看任务。
- 点左上角标志查看全局速度、空间与限速。**更多**中提供界面偏好、qB 设置、日志、搜索、RSS 和制作种子。

## 桌面

![桌面任务表格与详情侧栏](docs/images/desktop.png)

可选择和排列 77 个字段。点击列头排序，拖动列头右边缘调整宽度，双击边缘复原。横向滚动时固定任务名和选择框。单击任务打开详情，右键打开操作菜单，拖入 `.torrent` 文件开始添加。

| 快捷键 | 功能 |
| --- | --- |
| `/` | 聚焦搜索 |
| `Shift` + 单击 | 范围选择 |
| `Ctrl` 或 `⌘` + 单击 | 增减选择 |
| `Ctrl` 或 `⌘` + `A` | 全选筛选结果 |
| `Delete` | 打开删除确认 |
| `Esc` | 关闭弹层或取消选择 |

截图使用合成数据。具体支持范围和已知限制见 [功能对照](docs/coverage.md)。

## 构建与安装

推荐使用 qBittorrent 5.2.3（Web API 2.15.1），这是当前验证基线。较旧版本的按钮、元数据、制种及分享限制接口可能不同。qBreeze 直接访问同源的 qB Web API，部署后不需要额外的 Node 服务。

1. 安装 Node.js 24 或更高版本，在仓库根目录执行以下命令。

   ```sh
   npm ci
   npm run build
   ```

2. 将 `dist/qbreeze-0.1.1.zip` 解压到 qB 能读取的独立目录，保留顶层 `public/`。也可以直接复制 `dist/public/`。构建会生成对应的 `.sha256` 校验文件。
3. 记下当前的替代界面路径并保留旧目录。在 qB **选项 → WebUI** 中启用替代 WebUI，填入包含 `public/` 的父目录。比如文件为 `/ui/qbreeze/public/index.html`，则填写 `/ui/qbreeze`。Docker 部署需填容器内路径。
4. 保存并刷新原有 qB 地址。使用反向代理子路径时，入口需以 `/` 结束，静态文件与 `api/v2/` 必须由同一路径转发到 qB。

### iPhone

在 Safari 通过 HTTPS 打开 qB 地址，从分享菜单选择“添加到主屏幕”。如果系统提供“作为网页 App 打开”选项，请将其开启。首次从主屏幕打开时可能需要重新登录。外观可在**更多 → 界面与显示**选择跟随系统、浅色或深色。

如果反向代理要求登录，请先在同一个浏览器中完成登录。清单使用同源相对路径，并按 [Web App Manifest 的凭据要求](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest) 声明 `crossorigin="use-credentials"`，无需给清单单独开放匿名访问。

Service Worker 只缓存应用静态资源，离线时显示重连入口。任务列表、凭据、API 响应和操作请求不写入该缓存。显示偏好和站点简称默认保存在本机，手动备份后，同一个 qB 实例的其他登录设备也能读取这些偏好。

### 更换或恢复

- 在 **qB 偏好设置 → WebUI** 中将“替代 WebUI 根目录”改回旧目录，或关闭“使用替代 WebUI”恢复原生界面。保存后刷新。
- 如果填写错误导致界面无法打开，可通过已登录的同源 Web API 将 `alternative_webui_enabled` 设置为 `false`。也可先停止 qB，备份配置后在 `qBittorrent.conf` 的 `[Preferences]` 中设置 `WebUI\AlternativeUIEnabled=false`，再启动 qB。
- 升级建议解压到新目录后再改路径，避免新旧文件混用。无需关闭身份验证、CSRF 或主机头校验。

## 开发和验证

```sh
npm run format:check
npm test
npm run build
npx playwright install webkit
npm run test:e2e
```

浏览器用例使用本机 Google Chrome 和 Playwright WebKit，自行启动本地服务和模拟 API。将环境变量 `QBREEZE_BUILT` 设为 `1` 后再执行测试，可改为验证刚构建的静态文件。`npm run dev` 只提供前端开发服务，不会自动连接任意远程 qB。

qBreeze 用 Vue 3、TypeScript 和 Vite 编写，图标来自 Lucide。交互设计参考了 [qBittorrent 原生 WebUI](https://github.com/qbittorrent/qBittorrent) 和 [VueTorrent](https://github.com/VueTorrent/VueTorrent)。本项目独立实现，未与上述项目建立隶属关系。

## License

[MIT](LICENSE) © 2026 doubly-yi。构建产物的 `public/licenses.txt` 包含所用运行时依赖的许可声明。
