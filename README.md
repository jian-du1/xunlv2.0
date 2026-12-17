# 寻律 XunLv 2.0

寻律的 2.x 重写版：**React 19 + Vite + TypeScript** 前端，界面接入
[Liquid Glass UI](https://github.com/jian-du1/Glass-UI)（MIT）的 WebGL2 折射玻璃组件；
Android 外壳是不依赖 Gradle 的精简 WebView 壳（虚拟 `https://xunlv.local/` 源 + JS 桥），
负责下载、登录抓取、AI 请求、多音源库、壁纸与返回键。

## 已实现功能

- **首页**：每日推荐、精选歌单，两列网格 / 横向卡片
- **搜索**：歌名 / 歌手 / 专辑，支持拼音全拼与首字母、繁简归一、路径匹配；空闲时分片预热拼音索引
- **分类**：载体格式、音质规格、地区语种、内容类型多选叠加
- **结果列表**：文件 / 目录 / 整轨曲目，目录可展开看曲目，按 60 条分页随滚动追加
- **下载**：139 分享直链解析（按音源库各自的 `linkId`）、系统 DownloadManager
- **多音源库**：添加 139 分享链接爬取索引、切换 / 删除本地库、旧版库自动迁移
- **登录凭证**：手动粘贴 Authorization 或网页登录自动抓取，只存本机
- **AI 推荐**：OpenAI 兼容接口，从本地曲库筛候选后让模型挑选
- **设置**：音源、AI 配置、主题配色 / 预设 / 自定义背景（按图片取色）、更新 / 关于
- **液态玻璃**：关键表面用 WebGL 真玻璃，列表卡片等用轻量 CSS 玻璃；翻页拖动直写 DOM
- **Glass-UI 组件**：底部三等分 `GlassTabs`（选中镜片滑动）、下载 `GlassActionButton`（蓝色胶囊 + 独立向下箭头水滴，点击水滴拉丝融进主体并显示「正在下载」）、设置二级菜单 `GlassPopover`（从菜单行展开，面板内可滚动）
- **返回键**：依次关闭弹层 / 返回设置主菜单 / 回首页 / 清搜索 / 退出

## 结构

```
app/
  src/app/dsh/xunlv/     Android WebView 壳
    MainActivity / Bridge / AssetServer / Events
    Net（直链解析）/ AuthStore / LibraryStore / Wallpaper / LoginActivity / XlvJson
  build_apk.py           不依赖 Gradle 的 APK 打包（AXML + D8 + apksigner）
  build_index.py         tools/music.db → web/public/data.json（索引，可按需重建）
  t2s.json               繁简映射表
  assets/                前端构建产物（index.html + data.json，打包进 APK）
  web/
    src/components/liquid-glass/  复制自 Glass-UI 的液态玻璃组件
    src/core/            types / native / data / search / library / crawl / download /
                         auth / theme / wallpaper / ai / home
    src/screens/         HomeScreen / SettingsScreen / AiScreen
    src/ui/              Glass / ResultCard / CategorySheet
    src/App.tsx          三页 pager + 状态与返回键
    src/styles.css       2.x 自有样式（xlv-* 类名）
tests/                   前端核心逻辑测试（Vitest）
tools/                   爬虫 / 建库 / 分类 / 曲目解析 / CLI
```

索引 `app/web/public/data.json` 不提交到 git，由 `app/build_index.py` 从
`tools/music.db` 生成；`build_apk.py` 会在索引源更新时自动重建。

## 构建

需要 Node/pnpm、Python 3、JDK 与 Android SDK 精简件（`android.jar` / `r8.jar` / `apksig.jar` / `zipalign`）。

```bash
cd app/web
pnpm install
pnpm typecheck        # tsc --noEmit（TypeScript 5）
pnpm test             # Vitest 单元测试
pnpm build            # 产物输出到 app/assets/index.html（单文件）
cd ..
python3 build_index.py   # 可选：手动重建 data.json（需要 tools/music.db）
python3 build_apk.py     # 自动按需重建索引 + 构建前端 + 打包签名 + 复制到手机下载目录
```

环境变量：`SDK_DIR`、`JAVA_DIR`、`XLV_DB`、`XLV_EXCLUDE`。

## License

MIT
