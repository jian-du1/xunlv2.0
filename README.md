# 寻律 XunLv 2.0

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

寻律是一款 Android 音乐检索与下载工具，支持浏览 **139 云盘分享音源**。输入歌名、歌手、拼音或首字母即可搜索，也可以按音质、格式、地区和内容类型组合筛选。找到整轨专辑后，还能查看其中的曲目。

## 下载安装

| 版本 | 适合谁 | 安装方式 |
| --- | --- | --- |
| [稳定版 2.3.17](https://github.com/jian-du1/xunlv2.0/releases/download/v2.3.17/xunlv-2.3.17.apk) | 日常使用 | 包名 `app.dsh.xunlv`，支持覆盖安装同签名旧版 |
| [预览版 2.3.17-preview.1](https://github.com/jian-du1/xunlv2.0/releases/tag/v2.3.17-preview.1) | 独立安装，保留预览版数据 | 包名 `app.dsh.xunlv.preview`，桌面名称为「寻律预览版」 |

**无需卸载稳定版。** 两个版本可以同时安装。预览版使用独立签名和应用数据，首次使用需要重新登录、添加外部音源库和设置偏好。两个版本使用相同的内置曲库索引。

- 系统要求为 Android 7.0 及以上，建议使用 Android 11 及以上。
- 在 [发行版页面](https://github.com/jian-du1/xunlv2.0/releases) 展开 Assets，下载以 `.apk` 结尾的文件。

## 2.3.17 有哪些变化？

- **动画优化**。首页卡片从原位置展开，分类面板从底部滑入。横滑时可以快速切页，也可以在过渡中重新拖动。开启系统减少动画偏好后会跳过这些过渡。
- **分类搜索更准确**。先按分类筛选，再返回排名靠前的 80 个文件。即使同名歌曲很多，符合条件的版本也不容易被其他格式挤掉。
- **可直接搜整轨中的曲名**。即使专辑文件名不含歌名，也能找到索引中收录的曲目。筛选时按所属整轨文件的分类判断。
- **减少拼音搜索的重复计算**。同一目录中的歌曲共用路径和拼音缓存，搜索时也会复用已预热的文件名。

## 主要功能

### 搜索、分类与曲库浏览
- **首页**：每日推荐（按日期和种子轮换的 DSD 大文件/整轨推荐）、精选歌单（按类型自动聚合）
- **搜索**：歌名 / 歌手 / 专辑 / 路径，支持**拼音全拼、首字母、繁简归一**与多关键词组合评分
- **拼音预热**：搜索拼音缓存按空闲时间分片构建，避免首次拼音搜索卡住主线程
- **分类**：载体格式、音质规格、地区语种、内容类型四个维度多选叠加
- **结果列表**：文件 / 目录 / 整轨曲目；目录可展开看曲目；每页 60 条随滚动追加，支持“显示更多”
- **页面动效**：每日推荐和精选歌单从卡片位置展开，分类面板从底部滑入。横滑切页支持短距离快划和中途接手，开启减少动画后跳过过渡。

### 下载与多音源库
- **下载**：解析 139 分享文件直链后交给系统 `DownloadManager`，按库使用各自的 `linkId`
  （内置库默认 `2uETPeEvKcMpi`，外部库写入 `meta.linkId`，旧库从 `lib_<linkId>` 回退）
- **下载按钮**：直接使用 Glass-UI `GlassActionButton`——蓝色胶囊「下载」+ 独立向下水滴，
  点击后水滴拉丝融进主体显示「正在下载」，成功后勾画 ✓「已开始」并膨胀，随后自动拆分复位；
  失败显示「重试」
- **多音源库**：粘贴 139 分享链接即可爬取整个目录树生成独立索引；修复根目录文件遗漏、
  单目录分页截断，并把并发限制为 4；支持切换 / 删除本地库，旧版库自动迁移
- **登录凭证**：可手动粘贴 `Authorization` 请求头，或使用内嵌网页登录自动抓取；凭证只保存在本机
- **AI 推荐**：OpenAI 兼容接口（DeepSeek / 通义 / OpenAI 等），先在本地筛选候选再让模型挑选；
  接口地址、API Key、模型名只保存在本机

### 设置、主题与界面
- **设置二级菜单**：音源 / AI 配置 / 主题 / 更新 / 关于五行为独立深色玻璃胶囊，点击后通过
  Glass-UI `GlassPopover` 从菜单行位置展开；按可用空间向上/向下翻边并自适应高度，
  面板内长内容可滚动且上下边缘淡入淡出，使用 `tempo="quick"` 快速展开；
  点击外部或按系统返回键收起
- **底部导航**：Glass-UI `GlassTabs` 三等分（设置 / 首页 / AI），选中项显示白色镜片并滑动
- **主题**：内置 6 套配色预设；主色调 / 页面背景 / 卡片背景 / 文字颜色都可自定义，
  支持 `#RRGGBB`、`#RGB`、`rgb()`、`255,0,0` 等格式
- **背景**：从相册选择图片作为全屏背景，按图片主色自动推导主题色；图片只存本机
- **全面屏**：内容延伸到刘海/挖孔区域，通过 `env(safe-area-inset-top)` 保留安全距离
- **键盘适配**：`ADJUST_NOTHING` + 原生 `WindowInsets` IME 高度监听，键盘弹起时
  背景图和底部 tab 保持原位；设置弹层收缩到键盘上方，输入框自动滚入可见区域
- **其他**：返回键逐级关闭弹层 / 菜单 / 搜索 / 页面；支持减少动画偏好

## Glass-UI 组件与样式

组件源码位于 `app/web/src/components/liquid-glass/`，复制自
[jian-du1/Glass-UI](https://github.com/jian-du1/Glass-UI)（MIT），不引入整个组件库：

| 场景 | 使用组件 |
| --- | --- |
| 底部三等分导航 | `GlassTabs` + `GlassLens`（选中镜片滑动） |
| 下载按钮 | `GlassActionButton`（WebGL 水滴拉丝/融合动画，箭头改为向下） |
| 设置二级菜单 | `GlassPopover` + `GlassPopup`（行位置展开、按位置翻边） |
| 卡片/面板表面 | 早期 2.2 性能优化后，列表卡片使用轻量 CSS 玻璃；关键表面保留真玻璃 |

Tailwind CSS v4 仅引入 `theme` 与 `utilities` 层（不引入 preflight），并把 `dark:` 变体绑定到
`[data-theme=dark]`；`@source` 只列出实际用到的 Glass-UI 文件以控制单文件体积。
由于没有 preflight，下载按钮显式清零了浏览器默认按钮边框，并使用纯色背景
（GlassLayer 要求 `background-image: none` 且边框样式为 `none/solid`，否则会回退为静态 CSS）。

## 项目结构

```
app/
  src/app/dsh/xunlv/        Android WebView 壳
    MainActivity.java        虚拟源加载、全面屏/刘海、软键盘、IME 高度监听
    Bridge.java / Events.java / AssetServer.java
    Net.java                 直链解析、分享 API 代理
    AuthStore.java / LibraryStore.java / Wallpaper.java / LoginActivity.java / XlvJson.java
  build_apk.py               不依赖 Gradle 的 APK 打包（AXML + D8 + apksigner）
  build_index.py             tools/music.db → web/public/data.json（原子写入）
  t2s.json                   繁简映射表
  assets/                    前端构建产物（打入 APK）
  web/
    src/components/liquid-glass/   vendored Glass-UI 组件
    src/core/                types / native / data / search / library / crawl / download /
                             auth / theme / wallpaper / ai / home
    src/screens/             HomeScreen / SettingsScreen / AiScreen
    src/ui/                  Glass / ResultCard / CategorySheet / settings-popover.css
    src/App.tsx              三页 pager、状态、返回键、IME 避让
    src/styles.css           应用样式（xlv-* 类名）+ Tailwind 工具层入口
    src/core/__tests__/      搜索 / 数据 / 链接解析 / 横滑手势单元测试（18 项）
    tools/crawl-smoke.mjs    爬取分页与并发冒烟脚本
tools/                       爬虫 / 建库 / 分类 / 曲目解析 / CLI
```

## 构建与开发

前端使用 React 19、TypeScript 和 Vite，构建为单文件页面，由 Android WebView 加载。

完整构建需要 Node/pnpm、Python 3、JDK 17 与 Android SDK 精简件
（`android.jar` / `r8.jar` / `apksig.jar` / `zipalign`）。

```bash
cd app/web
pnpm install
pnpm typecheck              # tsc --noEmit（TypeScript 5.9）
pnpm test                   # Vitest：18 项核心逻辑测试
pnpm build                  # TypeScript 检查 + Vite 单文件构建 → app/assets/index.html
cd ..
python3 build_index.py      # 可选：手动从 tools/music.db 生成 data.json
SDK_DIR=/path/to/sdk JAVA_DIR=/path/to/jdk/bin python3 build_apk.py
```

`build_apk.py` 会自动：
1. 检测索引源（`tools/music.db`、`exclude.json`、`t2s.json`、`build_index.py`）是否比
   `data.json` 新，更新则先重新生成索引；
2. 执行前端构建与类型检查；
3. 编译 Android Java 源码（`javac --release 8`）并用 D8 转 dex；
4. 打包、zipalign、签名（v1/v2/v3），并复制到 `/sdcard/Download/DSH-Go/`（若存在）。

环境变量：`SDK_DIR`、`JAVA_DIR`、`XLV_DB`、`XLV_EXCLUDE`。

索引 `app/web/public/data.json` **不提交到 git**（`.gitignore` 已忽略），由
`app/build_index.py` 从本地 `tools/music.db` 生成；构建脚本会在索引源更新时自动重建。
重建索引需要本地有 `tools/music.db` 及 `pypinyin`（生成拼音表）。

### 单独构建预览版

本次仅更新前端。完成 `pnpm build` 后，在 `app/` 目录运行以下命令。需要 JDK、Python 3、Google 的 `apksig`（本次使用 8.7.3）以及独立的 PKCS12 签名文件（别名 `preview`）。通过环境变量 `XLV_SIGN_PASSWORD` 提供密码，请勿提交密钥或密码。

```bash
python3 build_preview.py /path/to/xunlv-2.3.16.apk /path/to/apksig.jar /path/to/preview.p12
```

脚本校验 2.3.16 稳定版 APK 的 SHA-256 后，复用其中的 DEX、图标和内置索引，重建预览版清单与资源表，签名并验证。输出位于 `app/build/preview/`。该流程不会编译原生 Java 改动，修改原生功能时需使用完整构建流程。

## 数据与隐私

- 登录凭证保存在 Android `SharedPreferences`（`xunlv`），只存本机
- AI API Key、主题、音源库选择保存在 WebView `localStorage`；壁纸图片保存在应用私有目录
- 除用户主动发起的 139 云盘请求与 AI 接口请求外，不上传任何数据，无统计/遥测
- 需要的权限：`INTERNET`、`POST_NOTIFICATIONS`（Android 13+ 下载完成通知）

## 已知限制

- 139 分享接口可能随官方调整而变化；爬取按 `eNum=200` 分页并限制 4 并发
- 真实液态玻璃依赖 WebView 的 WebGL2；不可用时会回退到 CSS 观感（下载按钮仍保留真实组件
  的状态切换与标签动画）
- Android 11+ 使用 `ADJUST_NOTHING` 实现键盘覆盖布局；Android 7–10 回退 `ADJUST_PAN`，
  极端情况下底部 tab 可能被整体平移
- 暂未覆盖全部真机端到端自动化测试；APK 构建、类型检查、18 项单测与爬取冒烟均通过

## 更新记录（2.3.17）

- 首页卡片展开和横滑切页用时 280 毫秒，分类面板从底部滑入用时 450 毫秒。去掉反复回弹和大面积动态滤镜，支持系统减少动画偏好。
- 搜索先按分类筛选，再取排名靠前的 80 条结果。支持搜索整轨专辑内的曲目，并复用拼音缓存。
- 新增横滑手势单元测试

## 更新记录（2.3.16）

- 底部导航改 Glass-UI `GlassTabs`；下载改真实 `GlassActionButton`（修复回退与标签裁剪、按钮放大）；
  设置二级菜单改 `GlassPopover`（按位置展开、quick 节奏、键盘适配、上下淡出）
- 设置菜单五项独立间距、去除透光玻璃改深色磨砂
- 主页卡片展开 Q 弹动画；列表滚动顶部淡出；搜索/分页/重渲染性能优化
- 多音源库下载/爬取修复；类型检查纳入构建；README 与测试补齐
- 全面屏/刘海适配；键盘弹出时背景与底部 tab 保持原位

## 致谢与许可

- 液态玻璃组件：[Glass-UI](https://github.com/jian-du1/Glass-UI)（MIT）
- 图标：Phosphor Icons（MIT）
- 本项目基于 MIT License 开源，详见 [LICENSE](./LICENSE)
