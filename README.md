# TVBox Desktop · Windows x64

独立实现的中文桌面视频客户端，采用 Electron、React 和 hls.js。运行时无需 Android 环境、浏览器扩展、Node.js 或本地服务器。与 TVBoxOS 无官方关联。

## Windows x64 下载

[下载最新版免安装 ZIP](https://github.com/boxplay/PcBox/releases/latest/download/PcBox-win-x64.zip) · [选择安装程序或历史版本](https://github.com/boxplay/PcBox/releases) · [SHA-256 校验文件](https://github.com/boxplay/PcBox/releases/latest/download/SHA256SUMS.txt)

- 免安装版可直接下载。完整解压后双击 `TVBox.exe`，保留目录下的 DLL 和资源文件。带版本号的 ZIP 和固定名称 ZIP 内容相同。
- 安装版在发行页的 Assets 下选择 `PcBox-Setup-x.y.z.exe`，按当前用户安装。升级前退出正在运行的旧版。卸载保留个人配置。
- 安装程序和播放器均未做 Windows 代码签名。请核对文件来源和校验值。

![首次启动](docs/home.png)

## 配置地址与跨站搜索

在「数据源」输入 TVBox 配置地址或域名（省略协议时使用 HTTPS），点击「读取配置」。如果收到网页，应用会按 TVBox 常见的 OkHttp 请求方式重试一次。预览中可核对片单、点播站和不支持的项目。应用后地址保存在本机，可以更新订阅。

- 识别 `csp_PianDan` 的豆瓣模式，以桌面版内置分类显示豆瓣公开片单和评分。不会下载或运行远程 JAR，分类和安卓端可能不同。
- 识别 `csp_Kan360`，通过 360 影视公开片单浏览电影、剧集、综艺和动漫。仅提供片单，搜索和播放由搭配的点播站提供。
- 只有片单时，可在导入预览勾选搭配的桌面搜索源。优先列出当前可搜索站点，没有时列出本地精选站点。没有勾选时仅浏览片单。
- 点击影片或提交搜索词后，应用把片名发给所选站点，分站展示结果。普通订阅可切换「本站」和「全源」。一次最多查询 4 站，各站独立翻页和重试。
- 「清晰度」位于播放器右下角。移动鼠标可显示控件。多档 HLS 支持自动、优先最高、手动选档。偏好保存在本机，手动档位不可用时使用自动模式。持续卡顿时临时切回自动。菜单显示实际画面尺寸、估算的显示帧率和可用的码率信息。单档视频仅显示现有画质。

![多码率样片的播放菜单](docs/quality.png)

## 播放快捷键

窗口和全屏播放时，按 **空格** 暂停或继续，按 **←** 后退 10 秒，按 **→** 前进 10 秒。长按方向键连续跳转。直播可跳转的范围取决于频道提供的回看窗口。选集或切换线路后，空格仍控制播放，按 Enter 可操作当前聚焦的按钮。

## 播放失败时的处理

- 播放器优先选择带有真实媒体扩展名的地址。同名线路用序号区分。HLS 由播放器在加载时校验清单，无扩展名的地址先检查响应开头。网页不能直接播放。
- 点播失败时先尝试本站同一集的其他线路，再重新获取一次详情。若仍然失败，默认开启的「自动换源」会向当前配置内最多 4 个其他可搜索站点发送片名。可在「数据源」或播放器侧栏关闭。直播仅切换本频道线路。
- 跨站只接受片名和年份一致、集数相同且能唯一匹配当前集的结果。缺少年份、同名结果有歧义或无法核对集号时跳过。每轮最多尝试 10 条线路，切换时尽量保留播放进度。手动选集、换线或重试会重新开始计数。
- 在播放器侧栏展开失败记录，可查看各条线路的错误。数据源页显示每个站点域名最近 20 次线路尝试中成功出画的次数，自动换源优先尝试近期成功率较高的站点。统计仅保存在本机，最多保留 100 个域名，不记录片名或播放地址。

## 一键导入

Windows 解压版双击 `一键导入.cmd`，Mac 源码版双击 `一键导入.command`。也可以在首页或「数据源」页点「一键导入」。应用已运行时，脚本会唤起同一窗口。选中一项即应用，替换当前配置，保留收藏和历史。取消或加载出错时，当前配置保持不变。

![选择播放源](docs/presets.png)

- [精选配置](config/featured.json) 包含无尽、如意、量子和非凡 4 个点播站及 6 个直播频道。配置文件本身可离线读取，播放需要联网。新影片优先尝试 m3u8 线路。
- [预设列表](config/presets.json) 另含综合、家庭、中文直播、中国地区直播及国际新闻直播 5 条在线订阅。只在选择后请求相应订阅。链接来自下方测试记录和 [IPTV-org](https://github.com/iptv-org/iptv/blob/master/PLAYLISTS.md)。部分源使用明文 HTTP，频道和服务可用性随时可能变化。
- 可以编辑应用旁边的 `config` 文件，再打开选择窗口重新导入。每个预设使用唯一的 `id`、名称 `name` 和 `url` 或同目录的 JSON 文件名 `file`。不要把私人订阅或密钥提交到公开仓库。
- 源码版脚本首次运行需要 Node.js 24 和 npm。修改应用代码后可运行 `npm run import:sources` 重新构建并打开选择窗口。更新程序后首次使用请先退出旧版。

## 试用

1. 点击“播放样片”确认离线画面和开头的提示音。
2. 点击“本地配置”，选择包内 `Apple-HLS.json`，应用后从直播页播放 [Apple HLS 测试片](https://developer.apple.com/streaming/examples/)。这一步需要联网。
3. 在“数据源”中导入自己的 TVBox 订阅链接、JSON 文本或本地文件。可以直接粘贴 GitHub 的文件页面链接或 Raw 链接。多仓订阅先选一个子配置。应用新配置会替换原配置。
4. 通过顶部下拉框切换站点。可搜索本站或全部启用的点播站。播放页支持换线、选集、自动下一集、收藏与进度续播。直播页可以筛选组别和频道名。

![点播测试](docs/player.png)

## 接口范围

参考 [TVBoxOS 配置说明](https://github.com/q215613905/TVBoxOS) 与 [SourceViewModel 请求实现](https://github.com/q215613905/TVBoxOS/blob/main/app/src/main/java/com/github/tvbox/osc/viewmodel/SourceViewModel.java)。

| 类型 | 0.3.3 支持范围 |
| --- | --- |
| 配置 | JSON / JSON5，sites、lives、urls，远程相对路径，UTF-8 和常见 GB18030 文件 |
| type 0 | CMS XML RSS，分类、检索、详情、dl/dd 播放线路 |
| type 1 | CMS JSON，分类、分页、检索、批量详情、vod_play_from / vod_play_url |
| type 3 | 桌面适配豆瓣模式的 csp_PianDan 和 csp_Kan360 片单 |
| type 4 | 常见 T4 GET 请求，filter、ext、extend、quick、play、flag，返回直连地址 |
| 直播 | M3U、TXT、内嵌 channels、常见 proxy://do=live 外部列表引用和多线路 |
| 播放 | Chromium 支持的 HTTP(S) 直连媒体，如 H.264/AAC MP4，以及明确标识为 m3u8 的 HLS |

暂不执行 type 3 Spider、JAR、JS、Python，也没有网页嗅探、外部解析器、登录、加密配置、DRM、EPG 和 UDP/RTSP 支持。T4 需额外解析、登录或特定服务端扩展时可能不可用。未逐项实现 TVBox 所有功能。站点能导入不代表服务器在线或每条线路可播。

仅导入可信、获授权的来源。订阅可以指定网络地址，访问站点、海报和流媒体会向对应服务发出请求。不会自动运行来源提供的代码。配置、最近 100 部点播历史和收藏以本地明文保存，可能含有地址中的令牌。更换订阅不会删除历史与收藏。应用数据保存在 Electron 用户数据目录，不随 ZIP 一起迁移。单次文本读取上限为 12 MiB，实际可保存容量还受本地存储配额影响。

## 维护者发布流程

1. 日常打包请进入 [Windows Build](https://github.com/boxplay/PcBox/actions/workflows/windows.yml)。推送到 master、提交 PR 或点击 Run workflow 时，Windows 会构建免安装版和安装程序，测试播放与安装卸载。构建产物在任务的 Artifacts 下。
2. 正式发布请进入 [Windows Release](https://github.com/boxplay/PcBox/actions/workflows/release.yml)，点击 Run workflow，选 master，填写未使用的正式版本号（例如 `0.3.3`），再点击 Run workflow。留空会读取 package.json 的版本，已经发布的版本不能复用。
3. 也可以在准备发布的提交上打标签并推送，例如 `git tag v0.3.3` 和 `git push origin v0.3.3`。使用三段数字，标签和网页两种方式任选一种。版本号仅应用于构建工作区，不会自动提交到源码分支。
4. 发布任务复用 Windows Build。只有测试通过、校验值匹配并确认同名标签没有指向其他提交时，才会发布正式版。GitHub 自动附带的 Source code 压缩包仅用于查看源码。

## 本地打包

- Windows x64 解压 `release/TVBox-0.3.3-win-x64.zip`，双击 `TVBox.exe`。
- Apple Silicon Mac 可以直接打开 `release/TVBox-0.3.3-mac-arm64/TVBox Desktop.app`。应用使用本地临时签名，未经 Apple 公证。首次启动新版前请先退出旧程序。
- 两个平台共用桌面端源代码。开发时依次执行 `npm run dist:win` 和 `bash scripts/mac-local.sh`，后者使用安装在本机的 Electron 以及前一步生成的第三方许可文件。

## 验证记录

本地在 macOS ARM64 上用 Electron 加载 Windows 发布包内的同一份 app.asar。已通过 25 项单元测试及桌面端到端测试，覆盖 MP4、XML、JSON、T4、翻页、搜索、切集、收藏、重启后续播、HLS 和自定义 User-Agent。HLS 测试使用本地 FFmpeg 切片。另实播 Apple 测试流，播放器报告 768 × 432，播放时间持续增加。

另用 macOS 独立包验证了裸域名导入、两种片单切换、点击海报后在 4 个搭配站点搜索及播放。

GitHub 公开配置的单次读取结果如下。配置会更新，以下数字为导入及接口读取结果。未逐一试播第三方频道，应用会按用户选择读取预设订阅。

| 样本 | 可识别点播 | 直播列表 | 其他结果 |
| --- | ---: | ---: | --- |
| [JianghaoPi](https://github.com/JianghaoPi/my-tvbox-sources/blob/main/output/aggregate.json) | 17 | 6 | 跳过 136 个插件站，首个直播列表 377 条。一个 JSON 站点返回 63 个分类和 20 条带海报地址的记录 |
| [larry-biu](https://github.com/larry-biu/tvbox-config/blob/main/tvbox.json) | 3 | 1 | 跳过 15 个插件站，通过 proxy 列表引用读取 58 条频道记录 |
| [yondor](https://github.com/yondor/tvbox/blob/main/tvbox.json) | — | — | 识别 83 个子配置链接 |

Windows x64 EXE 已生成，检查了 PE 格式、归档内容、压缩完整性与 SHA-256。[0.2.0 Windows 自动测试](https://github.com/boxplay/PcBox/actions/runs/50760006814) 在 Windows runner 上启动了打包后的 TVBox.exe，验证了预设选择窗口、本地模拟订阅、MP4 播放、分类搜索、收藏、切集和重启续播。公开订阅和 HLS 的联网抽测在 macOS 上完成。

## 本地开发

使用 Node.js 24 和 npm。首次运行需能下载 Electron。打包时在 Windows 或 macOS 使用系统 tar，Linux 需要 unzip。

```sh
npm ci
npm test
npm start
npm run test:desktop
npm run dist:win
```

设置环境变量 `TEST_HLS=1` 可让桌面测试用 FFmpeg 生成本地 HLS 流。设置 `TVBOX_ASAR` 可指定测试的应用归档，设置 `TVBOX_EXE` 则直接启动指定的 Windows 可执行文件。生成的 ZIP、校验文件和解压目录在 release 中，均不进入 Git。构建使用锁定版本的 Electron 并按 npm 包内校验表检查 SHA-256。网络受限时可将对应官方运行时归档放入 .tmp 目录，保持其原文件名。

- desktop/sources.cjs 负责格式和协议转换。
- desktop/main.cjs 负责主进程、文件选择和网络访问。
- src/main.jsx 与 src/Player.jsx 负责界面与播放器。
- scripts/windows.mjs 生成 Windows ZIP。scripts/sample.mjs 用本地 Chrome 和 FFmpeg 生成离线样片，常规构建无需运行它。
