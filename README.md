# TVBox Desktop · Windows x64

独立实现的中文桌面视频客户端，采用 Electron、React 和 hls.js。运行时无需 Android 环境、浏览器扩展、Node.js 或本地服务器。与 TVBoxOS 无官方关联。

## Windows x64 下载

[下载最新版免安装 ZIP](https://github.com/boxplay/PcBox/releases/latest/download/PcBox-win-x64.zip) · [选择安装程序或历史版本](https://github.com/boxplay/PcBox/releases) · [SHA-256 校验文件](https://github.com/boxplay/PcBox/releases/latest/download/SHA256SUMS.txt)

- 免安装版可直接下载。完整解压后双击 `TVBox.exe`，保留目录下的 DLL 和资源文件。带版本号的 ZIP 和固定名称 ZIP 内容相同。
- 安装版在发行页的 Assets 下选择 `PcBox-Setup-x.y.z.exe`，按当前用户安装。升级前退出正在运行的旧版。卸载保留个人配置。
- 安装程序和播放器均未做 Windows 代码签名。请核对文件来源和校验值。

![首次启动](docs/home.png)

## 维护者发布流程

1. 日常打包请进入 [Windows Build](https://github.com/boxplay/PcBox/actions/workflows/windows.yml)。推送到 master、提交 PR 或点击 Run workflow 时，Windows 会构建免安装版和安装程序，测试播放与安装卸载。构建产物在任务的 Artifacts 下。
2. 正式发布请进入 [Windows Release](https://github.com/boxplay/PcBox/actions/workflows/release.yml)，点击 Run workflow，选 master，填写未使用的正式版本号（例如 `0.2.1`），再点击 Run workflow。留空会读取 package.json 的版本，已经发布的版本不能复用。
3. 也可以在准备发布的提交上打标签并推送，例如 `git tag v0.2.1` 和 `git push origin v0.2.1`。使用三段数字，标签和网页两种方式任选一种。版本号仅应用于构建工作区，不会自动提交到源码分支。
4. 发布任务复用 Windows Build。只有测试通过、校验值匹配并确认同名标签没有指向其他提交时，才会发布正式版。GitHub 自动附带的 Source code 压缩包仅用于查看源码。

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
4. 通过顶部下拉框切换站点。搜索只查当前站。播放页支持换线、选集、自动下一集、收藏与进度续播。直播页可以筛选组别和频道名。

![点播测试](docs/player.png)

## 接口范围

参考 [TVBoxOS 配置说明](https://github.com/q215613905/TVBoxOS) 与 [SourceViewModel 请求实现](https://github.com/q215613905/TVBoxOS/blob/main/app/src/main/java/com/github/tvbox/osc/viewmodel/SourceViewModel.java)。

| 类型 | 0.2.0 支持范围 |
| --- | --- |
| 配置 | JSON / JSON5，sites、lives、urls，远程相对路径，UTF-8 和常见 GB18030 文件 |
| type 0 | CMS XML RSS，分类、检索、详情、dl/dd 播放线路 |
| type 1 | CMS JSON，分类、分页、检索、批量详情、vod_play_from / vod_play_url |
| type 4 | 常见 T4 GET 请求，filter、ext、extend、quick、play、flag，返回直连地址 |
| 直播 | M3U、TXT、内嵌 channels、常见 proxy://do=live 外部列表引用和多线路 |
| 播放 | Chromium 支持的 HTTP(S) 直连媒体，如 H.264/AAC MP4，以及明确标识为 m3u8 的 HLS |

暂不执行 type 3 Spider、JAR、JS、Python，也没有网页嗅探、外部解析器、登录、加密配置、DRM、EPG 和 UDP/RTSP 支持。T4 需额外解析、登录或特定服务端扩展时可能不可用。未逐项实现 TVBox 所有功能。站点能导入不代表服务器在线或每条线路可播。

仅导入可信、获授权的来源。订阅可以指定网络地址，访问站点、海报和流媒体会向对应服务发出请求。不会自动运行来源提供的代码。配置、最近 100 部点播历史和收藏以本地明文保存，可能含有地址中的令牌。更换订阅不会删除历史与收藏。应用数据保存在 Electron 用户数据目录，不随 ZIP 一起迁移。单次文本读取上限为 12 MiB，实际可保存容量还受本地存储配额影响。

## 验证记录

本地在 macOS ARM64 上用 Electron 加载 Windows 发布包内的同一份 app.asar。已通过 10 组协议和预设测试和桌面端到端测试，覆盖 MP4、XML、JSON、T4、翻页、搜索、切集、收藏、重启后续播、HLS 和自定义 User-Agent。HLS 测试使用本地 FFmpeg 切片。另实播 Apple 测试流，播放器报告 768 × 432，播放时间持续增加。

GitHub 公开配置的单次读取结果如下。配置会更新，以下数字为导入及接口读取结果。未逐一试播第三方频道，应用会按用户选择读取预设订阅。

| 样本 | 可识别点播 | 直播列表 | 其他结果 |
| --- | ---: | ---: | --- |
| [JianghaoPi](https://github.com/JianghaoPi/my-tvbox-sources/blob/main/output/aggregate.json) | 17 | 6 | 跳过 136 个插件站，首个直播列表 377 条。一个 JSON 站点返回 63 个分类和 20 条带海报地址的记录 |
| [larry-biu](https://github.com/larry-biu/tvbox-config/blob/main/tvbox.json) | 3 | 1 | 跳过 15 个插件站，通过 proxy 列表引用读取 58 条频道记录 |
| [yondor](https://github.com/yondor/tvbox/blob/main/tvbox.json) | — | — | 识别 83 个子配置链接 |

Windows x64 EXE 已生成，检查了 PE 格式、归档内容、压缩完整性与 SHA-256。[Windows 自动测试](https://github.com/boxplay/PcBox/actions/runs/50760006814) 在 Windows runner 上启动了打包后的 TVBox.exe，验证了预设选择窗口、本地模拟订阅、MP4 播放、分类搜索、收藏、切集和重启续播。公开订阅和 HLS 的联网抽测在 macOS 上完成。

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
