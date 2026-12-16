# 寻律 XunLv 2.0（试验）

寻律 XunLv 的 React 重写试验：用 **React 19 + Tailwind CSS v4 + Vite** 重做前端，
界面接入 [Liquid Glass UI](https://github.com/jian-du1/Glass-UI)（MIT）的 WebGL2 折射玻璃组件，
Android 外壳沿用 1.x 的原生 WebView 壳（下载 / 登录抓取 / AI 请求 / 多音源库 / 返回键）。

> 目前是 **最小试验壳**：一个液态玻璃首页 + 底部三段式 `GlassTabs`。
> 搜索、分类、列表、AI、设置等旧功能还没迁移过来。

## 结构

```
app/
  src/…/xunlv/           Android WebView 壳（MainActivity / LoginActivity / LibStore）
  build_apk.py           不依赖 Gradle 的 APK 打包（AXML + D8 + apksigner）
  mkdata.py              music.db → web/public/data.js（window.__XLV__）
  icon.svg / make_icon.py 图标
  web/                   前端：Vite + React + Tailwind v4
    src/components/liquid-glass/   复制自 Glass-UI 的液态玻璃组件
    src/App.tsx          2.0 首页
    src/styles.css       Tailwind v4 主题令牌 + 壳样式
tools/                   爬虫 / 建库 / 分类 / 曲目解析 / CLI（同 1.x）
```

## 构建

```bash
cd app
python3 mkdata.py              # 需要 tools/music.db
cd web && pnpm install && pnpm build   # 产物输出到 app/assets
cd .. && python3 build_apk.py  # 需要 SDK_DIR（android.jar / r8.jar / apksig.jar / zipalign）与 JDK 17
```

## 路线

- [x] Vite + React + Tailwind v4 + 玻璃组件 脚手架
- [x] 数据注入改 `window.__XLV__`（data.js）
- [x] 液态玻璃首页 + 底部 GlassTabs
- [ ] 搜索 / 拼音 / 繁简 / 分类 / 列表
- [ ] 下载 / 登录 / 多音源库 / AI
- [ ] 设置二级菜单 / 主题 / 自定义背景
- [ ] 返回键与动效细节

## License

MIT
