# qBreeze

适合手机单手操作的 qBittorrent 替代 WebUI，支持 iOS 主屏幕 Web App 和桌面浏览器。界面使用简体中文，默认跟随系统切换深浅色。

<p>
  <img src="docs/images/phone-light.png" alt="浅色任务列表" width="310">
  <img src="docs/images/phone-dark.png" alt="深色任务列表" width="310">
</p>

## 手机

- 最近添加的任务排在前面。长名称保留集数和结尾，点开查看全名。下载时看进度、速度和预计剩余时间，做种时看上传速度、累计上传和分享率。
- 点右上角**筛选与排序**，按 Tracker 站点、标签、分类和路径组合筛选。标签可以多选、要求全部匹配或排除。
- 左滑启动或停止，长按进入多选。可选择当前屏幕或全部筛选结果。删除确认沿用 qB 的默认设置，临时改选只影响当次操作。
- 点 **+**，在一页内粘贴链接、选取种子文件、指定分类、标签和保存路径。单项添加后可以直接查看任务。
- 底栏依次是**传输、概览、添加、工具、设置**。点**概览**查看全局速度、剩余空间和限速。打开任务后可以左右滑动切换详情分栏。
- 子页面点左上角**返回**回到上一层。点遮罩不会退出表单。切换分组会保留尚未提交的普通设置，退出时会询问是否放弃更改。

## 桌面

![桌面任务表格与详情侧栏](docs/images/desktop.png)

可选择和排列 77 个字段。在**自选显示列**中拖动右侧把手，点把手可逐行微调。键盘可用上下方向键、Home 和 End。任务名称固定在首列，点**完成**后保存顺序。点击列头排序，拖动列头右边缘调整宽度，双击边缘复原。横向滚动时固定任务名和选择框。单击任务打开详情，右键打开操作菜单，拖入 `.torrent` 文件开始添加。

| 快捷键 | 功能 |
| --- | --- |
| `/` | 聚焦搜索 |
| `Shift` + 单击 | 范围选择 |
| `Ctrl` 或 `⌘` + 单击 | 增减选择 |
| `Ctrl` 或 `⌘` + `A` | 全选筛选结果 |
| `Delete` | 打开删除确认 |
| `Esc` | 依次收起下拉菜单、取消拖动、返回上一级或退出选择 |

截图使用合成数据。qBreeze 已接入 qBittorrent 5.2.3 原生 WebUI 引用的 104 条接口，连同额外的 19 条服务端接口，合计 123 条。各项操作与测试范围见[功能对照](docs/coverage.md)。

## 站点简称

安装包自带 [`public/trackers.json`](public/trackers.json)，按 Tracker 主机名和完整的域名后缀匹配，优先使用更具体的配置。直接编辑该文件后刷新即可生效。它不随页面资源缓存，升级前请另存自定义的版本。

**设置 → 界面与显示 → 站点简称**只列出当前任务的站点。可以按原域名或简称查找，手动设置优先，清空并保存会恢复预设。未配置的站点继续显示原域名。相同简称的不同域名仍可分别筛选。解析在浏览器本地完成，不查询外部站点，也不改动 Tracker 和任务标签。

整理简称时交叉参考了 [PT-depiler 的站点定义](https://github.com/pt-plugins/PT-depiler/tree/master/src/packages/site/definitions)、[Jackett 的站点定义](https://github.com/Jackett/Jackett/tree/master/src/Jackett.Common/Definitions) 和 [PT Tracker Rules](https://github.com/xinya585/pt-tracker-rules)。提交配置时请只用公开域名与简称，不要包含完整链接、账号、路径、参数或密钥。

## 管理与工具

手机底栏和桌面侧栏均可直接进入**工具**或**设置**。设置首页的 **qB 偏好设置** 分组列出了各类选项。

| 操作 | 入口 |
| --- | --- |
| 管理下载和订阅使用的网站 Cookie | 设置 → 网站 Cookie。只在点开时读取。保存前会核对整个列表，发现其他修改时保留草稿 |
| 更改密码、生成或轮换 API 密钥 | 设置 → WebUI。密钥默认隐藏，显示 30 秒后自动收起。轮换或删除会立即使旧密钥失效 |
| 发送测试邮件 | 设置 → 通知与外部程序。先启用并保存邮件配置，再确认收件人 |
| 关闭 qBittorrent | 设置 → 高级 → 关闭 qBittorrent。会中断全部任务，退出登录请用设置首页末尾的退出按钮 |
| 安装搜索插件 | 工具 → 种子搜索 → 插件 → 安装插件。填写 HTTPS 地址或选择服务器上的 `.py` 文件。插件会在服务器运行，请只安装可信来源 |
| 查看分片哈希 | 任务详情 → 分片 → 查看分片哈希。可按从 0 开始的分片编号定位 |
| 设置 SSL 种子证书 | 开启 SSL 种子功能后，在任务详情 → 概览 → 完整信息中操作。请通过 HTTPS 或本机访问，准备证书、私钥和 DH 参数的 PEM 文件 |

在设置中也能直接搜索选项名称或接口字段名。登录例外、防护、响应头、外部程序等分组单独保存，未提交的常规设置会留在当前面板里。

## 构建与安装

推荐使用 qBittorrent 5.2.3（Web API 2.15.1），这是当前验证基线。较旧版本的按钮、元数据、制种及分享限制接口可能不同。qBreeze 直接访问同源的 qB Web API，部署后不需要额外的 Node 服务。

1. 安装 Node.js 24 或更高版本，在仓库根目录执行以下命令。

   ```sh
   npm ci
   npm run build
   ```

2. 将 `dist/qbreeze-0.2.0.zip` 解压到 qB 能读取的独立目录，保留顶层 `public/`。也可以直接复制 `dist/public/`。构建会生成对应的 `.sha256` 校验文件。
3. 记下当前的替代界面路径并保留旧目录。在 qB **选项 → WebUI** 中启用替代 WebUI，填入包含 `public/` 的父目录。比如文件为 `/ui/qbreeze/public/index.html`，则填写 `/ui/qbreeze`。Docker 部署需填容器内路径。
4. 保存并刷新原有 qB 地址。使用反向代理子路径时，入口需以 `/` 结束，静态文件与 `api/v2/` 必须由同一路径转发到 qB。

### iPhone

在 Safari 通过 HTTPS 打开 qB 地址，从分享菜单选择“添加到主屏幕”。如果系统提供“作为网页 App 打开”选项，请将其开启。首次从主屏幕打开时可能需要重新登录。外观可在**设置 → 界面与显示**选择跟随系统、浅色或深色。

如果反向代理要求登录，请先在同一个浏览器中完成登录。清单使用同源相对路径，并按 [Web App Manifest 的凭据要求](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest) 声明 `crossorigin="use-credentials"`，无需给清单单独开放匿名访问。

Service Worker 只缓存应用静态资源，离线时显示重连入口。任务列表、凭据、API 响应和操作请求不写入该缓存。显示偏好和手动设置的简称默认保存在本机，手动备份后，同一个 qB 实例的其他登录设备也能读取这些偏好。

### 更换或恢复

- 在 **设置 → WebUI** 中将“替代 WebUI 根目录”改回旧目录，或关闭“使用替代 WebUI”恢复原生界面。保存后刷新。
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
