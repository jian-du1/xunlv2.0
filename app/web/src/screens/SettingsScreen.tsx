import { useEffect, useState } from 'react'
import { readAiConfig, writeAiConfig, clearAiConfig } from '../core/ai'
import { clearAuth, isLoggedIn, readAuth, writeAuth } from '../core/auth'
import { buildCrawledIndex, crawlShare, parseShareLink } from '../core/crawl'
import { deleteExternalLibrary, saveExternalLibrary } from '../core/library'
import { bridge, hasNative } from '../core/native'
import { parseColor, saveTheme, THEME_PRESETS, DEFAULT_THEME } from '../core/theme'
import type { LibraryIndex, LibraryMeta, Theme } from '../core/types'
import {
  GlassPopover, GlassPopoverContent, GlassPopoverTitle, GlassPopoverTrigger,
} from '../components/liquid-glass/glass-popover'
import { GlassButton, GlassDiv } from '../ui/Glass'
import '../ui/settings-popover.css'

export type SettingsView = 'menu' | 'sources' | 'ai' | 'theme' | 'update' | 'about'

const VIEW_TITLE: Record<SettingsView, string> = {
  menu: '设置', sources: '音源', ai: 'AI 配置', theme: '主题', update: '更新', about: '关于',
}

export interface SettingsProps {
  view: SettingsView
  onView: (v: SettingsView) => void
  index: LibraryIndex | null
  libId: string
  libName: string
  libs: LibraryMeta[]
  onRefreshLibs: () => void
  onSwitchLib: (id: string, name?: string) => void
  onLibDeleted: (id: string) => void
  theme: Theme
  onTheme: (t: Theme) => void
  onPickWallpaper: () => void
  onClearWallpaper: () => void
  notify: (msg: string, err?: boolean) => void
}

export function SettingsScreen(p: SettingsProps) {
  return (
    <section className="xlv-view">
      <div className="xlv-pagehead">
        <h2>设置</h2>
        <span>音源 · AI · 主题 · 更新 · 关于</span>
      </div>
      <div className="xlv-scroll">
        <MenuView {...p} version={bridge()?.version?.() || ''} />
      </div>
    </section>
  )
}

const SETTINGS_ROWS: { view: Exclude<SettingsView, 'menu'>; icon: string; title: string; sub: string }[] = [
  { view: 'sources', icon: '♪', title: '音源', sub: '音源库 · 139 登录凭证 · 诊断' },
  { view: 'ai', icon: '✦', title: 'AI 配置', sub: '接口地址 · API Key · 模型' },
  { view: 'theme', icon: '◐', title: '主题', sub: '外观配色 · 预设方案 · 背景图片' },
  { view: 'update', icon: '↑', title: '更新', sub: 'GitHub 更新页' },
  { view: 'about', icon: 'i', title: '关于', sub: '寻律 XunLv 2.0' },
]

function subviewOf(v: Exclude<SettingsView, 'menu'>, p: SettingsProps) {
  if (v === 'sources') return <SourcesView {...p} />
  if (v === 'ai') return <AiConfigView notify={p.notify} />
  if (v === 'theme') return <ThemeView {...p} />
  if (v === 'update') return <LinkView rows={[
    { title: '检查更新', sub: '打开 GitHub 最新发布页', href: 'https://github.com/jian-du1/xunlv2.0/releases/latest' },
    { title: '项目主页', sub: 'jian-du1/xunlv2.0', href: 'https://github.com/jian-du1/xunlv2.0' },
  ]} />
  return <AboutView />
}

function MenuView(p: SettingsProps & { version: string }) {
  return (
    <>
      <GlassDiv className="xlv-group">
        <div className="xlv-strow static"><span className="xlv-stmain"><b>寻律 XunLv {p.version || '2.0'}</b></span></div>
      </GlassDiv>
      <div className="xlv-settings-list">
        {SETTINGS_ROWS.map(r => (
          <GlassPopover
            key={r.view}
            open={p.view === r.view}
            tempo="quick"
            onOpenChange={open => {
              if (open) p.onView(r.view)
              else if (p.view === r.view) p.onView('menu')
            }}
          >
            <GlassPopoverTrigger className="xlv-strow xlv-poprow">
              <span className="xlv-sticon">{r.icon}</span>
              <span className="xlv-stmain"><b>{r.title}</b><em>{r.sub}</em></span>
              <span className="xlv-chev">›</span>
            </GlassPopoverTrigger>
            <GlassPopoverContent className="xlv-settings-pop" over="edge" side="bottom" collisionPadding={12}>
              <div className="xlv-pop-head">
                <GlassPopoverTitle>{VIEW_TITLE[r.view]}</GlassPopoverTitle>
              </div>
              <div className="xlv-pop-body">{subviewOf(r.view, p)}</div>
            </GlassPopoverContent>
          </GlassPopover>
        ))}
      </div>
      <div className="xlv-hint center">寻律 XunLv · 2.0 重构版</div>
    </>
  )
}

function SourcesView(p: SettingsProps & { onView?: unknown }) {
  const [auth, setAuth] = useState('')
  const [diag, setDiag] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [link, setLink] = useState('')
  const [pwd, setPwd] = useState('')
  const [name, setName] = useState('')
  const [prog, setProg] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const refresh = () => setAuth(readAuth())
    refresh()
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  const startCrawl = async () => {
    const linkId = parseShareLink(link)
    if (!linkId) { p.notify('链接里没找到 linkID', true); return }
    if (!isLoggedIn(readAuth())) { p.notify('先登录（需要凭证才能爬）', true); return }
    setBusy(true)
    setProg('开始爬取…')
    try {
      const raw = await crawlShare(linkId, pwd.trim(), (done, total) => setProg(`已处理 ${done} / ${total} 个目录…`))
      if (!raw.files.length) { setProg('没爬到文件，检查链接/提取码'); return }
      const libName = name.trim() || ('分享 ' + linkId)
      const idx = buildCrawledIndex(raw, p.index ? { pinyin: p.index.pinyin, t2s: p.index.t2s } : { pinyin: {}, t2s: {} })
      const lid = 'lib_' + linkId
      const ok = saveExternalLibrary(lid, libName, linkId, idx)
      setProg(ok ? `完成：${raw.files.length} 个文件 / ${raw.dirs.length} 个目录` : '保存失败（可能空间不足）')
      if (ok) {
        p.onRefreshLibs()
        if (confirm('爬取完成，切换到新库？')) {
          p.onSwitchLib(lid, libName)
          setAddOpen(false); setLink(''); setPwd(''); setName('')
        }
      }
    } catch (e) {
      setProg('失败：' + (e instanceof Error ? e.message : String(e)))
    } finally {
      setBusy(false)
    }
  }

  const switchLib = (id: string, nm?: string) => {
    p.onSwitchLib(id, nm)
    p.notify('已切换到 ' + (nm || (id === 'builtin' ? '内置库' : id)))
  }

  const delLib = (id: string) => {
    if (!confirm('删除这个音源库的本地索引？')) return
    deleteExternalLibrary(id)
    p.onRefreshLibs()
    p.onLibDeleted(id)
    p.notify('已删除')
  }

  return (
    <>
      <div className="xlv-subhead">音源库</div>
      <GlassDiv className="xlv-group">
        <div className="xlv-strow static">
          <span className="xlv-stmain"><b>内置库</b><em>{(p.index && p.libId === 'builtin' ? p.index.files.length : 0).toLocaleString()} 首 · {p.libName === '内置库' ? '当前' : '内置'}</em></span>
          {p.libId !== 'builtin' && <GlassButton className="xlv-btn small" onClick={() => switchLib('builtin')}>切换</GlassButton>}
        </div>
        {p.libs.map(L => (
          <div className="xlv-strow static" key={L.id}>
            <span className="xlv-stmain"><b>{L.name || L.id}</b><em>{(L.files || 0).toLocaleString()} 首 · {L.ts ? new Date(L.ts).toLocaleDateString() : ''}</em></span>
            {p.libId !== L.id && <GlassButton className="xlv-btn small" onClick={() => switchLib(L.id, L.name)}>切换</GlassButton>}
            <GlassButton className="xlv-btn small" onClick={() => delLib(L.id)}>删</GlassButton>
          </div>
        ))}
      </GlassDiv>
      {p.libs.length === 0 && <div className="xlv-hint">还没有添加其他库。点下面添加 139 分享链接。</div>}
      <div className="xlv-row2">
        <GlassButton className="xlv-btn primary" onClick={() => setAddOpen(v => !v)}>+ 添加 139 分享</GlassButton>
      </div>
      {addOpen && (
        <div className="xlv-form">
          <input className="xlv-input" placeholder="粘贴分享链接，或只填 linkID" value={link} onChange={e => setLink(e.target.value)} />
          <input className="xlv-input" placeholder="提取码（没有就留空）" value={pwd} onChange={e => setPwd(e.target.value)} />
          <input className="xlv-input" placeholder="名称（可选）" value={name} onChange={e => setName(e.target.value)} />
          <div className="xlv-row2">
            <GlassButton className="xlv-btn primary" disabled={busy} onClick={startCrawl}>{busy ? '爬取中…' : '开始爬取'}</GlassButton>
            <GlassButton className="xlv-btn" onClick={() => { setAddOpen(false); setProg('') }}>取消</GlassButton>
          </div>
          {prog && <div className="xlv-hint">{prog}</div>}
        </div>
      )}

      <div className="xlv-sep" />
      <div className="xlv-subhead">登录凭证</div>
      <div className="xlv-hint">
        {isLoggedIn(auth) ? '当前已登录：' : '当前未登录。'}把 139 登录后的 Authorization 请求头整行粘贴到下面保存；或点「网页登录」在云盘页面里自动抓取。凭证只存本机。
      </div>
      <textarea className="xlv-authbox" placeholder="Authorization: 粘贴到这里" value={auth} onChange={e => setAuth(e.target.value)} />
      <div className="xlv-row2">
        <GlassButton className="xlv-btn primary" onClick={() => {
          const v = auth.trim().replace(/\r/g, '')
          writeAuth(v); setAuth(readAuth()); p.notify('已保存')
        }}>保存</GlassButton>
        <GlassButton className="xlv-btn" onClick={() => { clearAuth(); setAuth(readAuth()); p.notify('已清除') }}>清除</GlassButton>
      </div>
      <div className="xlv-row2">
        <GlassButton className="xlv-btn primary" onClick={() => { if (hasNative()) bridge()!.login(); else p.notify('仅 App 内可用', true) }}>网页登录（自动抓取）</GlassButton>
        <GlassButton className="xlv-btn" onClick={() => { if (!auth) { p.notify('还没有凭证', true); return } navigator.clipboard.writeText(auth).then(() => p.notify('凭证已复制'), () => p.notify('复制失败', true)) }}>复制凭证</GlassButton>
      </div>
      <div className="xlv-row2">
        <GlassButton className="xlv-btn" onClick={() => { const b = bridge(); setDiag(b ? b.diag() : '无 bridge（浏览器版）') }}>诊断</GlassButton>
        <GlassButton className="xlv-btn" onClick={() => { setAuth(readAuth()); p.notify('已刷新登录状态') }}>刷新状态</GlassButton>
      </div>
      {diag && <div className="xlv-diag">{diag}</div>}
    </>
  )
}

function AiConfigView({ notify }: { notify: (msg: string, err?: boolean) => void }) {
  const init = readAiConfig()
  const [url, setUrl] = useState(init.url)
  const [key, setKey] = useState(init.key)
  const [model, setModel] = useState(init.model)
  return (
    <>
      <div className="xlv-hint">OpenAI 兼容接口（DeepSeek / 通义 / OpenAI 都行）。Key 只存本机，不上传。</div>
      <div className="xlv-form">
        <input className="xlv-input" placeholder="接口地址" value={url} onChange={e => setUrl(e.target.value)} />
        <input className="xlv-input" type="password" placeholder="API Key" value={key} onChange={e => setKey(e.target.value)} autoComplete="off" />
        <input className="xlv-input" placeholder="模型名，如 deepseek-chat" value={model} onChange={e => setModel(e.target.value)} />
        <div className="xlv-row2">
          <GlassButton className="xlv-btn primary" onClick={() => { writeAiConfig({ url, key, model }); notify('AI 设置已保存') }}>保存 AI 设置</GlassButton>
          <GlassButton className="xlv-btn" onClick={() => { clearAiConfig(); const c = readAiConfig(); setUrl(c.url); setKey(''); setModel(c.model); notify('已清除 AI 设置') }}>清除</GlassButton>
        </div>
      </div>
    </>
  )
}

function ThemeView(p: SettingsProps) {
  const [draft, setDraft] = useState<Theme>(p.theme)
  useEffect(() => { setDraft(p.theme) }, [p.theme])
  const field = (k: keyof Theme, label: string) => (
    <div className="xlv-colorfield">
      <label>{label}</label>
      <input type="color" value={draft[k]} onChange={e => setDraft({ ...draft, [k]: e.target.value })} />
      <input value={draft[k]} onChange={e => setDraft({ ...draft, [k]: e.target.value })} />
    </div>
  )
  const save = () => {
    const keys: [keyof Theme, string][] = [['acc', '主色调'], ['bg', '页面背景'], ['card', '卡片背景'], ['fg', '文字颜色']]
    const t: Partial<Theme> = {}
    for (const [k, label] of keys) {
      const c = parseColor(draft[k])
      if (!c) { p.notify(label + ' 不是合法颜色', true); return }
      t[k] = c
    }
    const theme = t as Theme
    saveTheme(theme); p.onTheme(theme); p.notify('配色已保存')
  }
  const applyPreset = (t: Theme) => { saveTheme(t); p.onTheme({ ...t }); p.notify('已切换配色') }
  const reset = () => { saveTheme(DEFAULT_THEME); p.onTheme({ ...DEFAULT_THEME }); p.notify('已恢复默认') }
  return (
    <>
      <div className="xlv-hint">支持 #RRGGBB / #RGB / rgb(r,g,b) / 255,0,0。改完点保存立即生效，只存本机。</div>
      {field('acc', '主色调')}{field('bg', '页面背景')}{field('card', '卡片背景')}{field('fg', '文字颜色')}
      <div className="xlv-chiprow wrap" style={{ marginTop: 10 }}>
        {THEME_PRESETS.map(t => (
          <GlassButton key={t.id} className="xlv-chip" onClick={() => applyPreset(t.theme)}>{t.label}</GlassButton>
        ))}
      </div>
      <div className="xlv-row2">
        <GlassButton className="xlv-btn primary" onClick={save}>保存配色</GlassButton>
        <GlassButton className="xlv-btn" onClick={reset}>恢复默认</GlassButton>
      </div>
      <div className="xlv-sep" />
      <div className="xlv-subhead">背景图片</div>
      <div className="xlv-hint">从相册选一张图作为页面背景，主题色会按图片色调自动调整；图片只存本机。</div>
      <div className="xlv-row2">
        <GlassButton className="xlv-btn primary" onClick={p.onPickWallpaper}>选择图片</GlassButton>
        <GlassButton className="xlv-btn" onClick={p.onClearWallpaper}>清除背景</GlassButton>
      </div>
    </>
  )
}

function LinkView({ rows }: { rows: { title: string; sub: string; href: string }[] }) {
  return (
    <GlassDiv className="xlv-group">
      {rows.map(r => <a key={r.href} className="xlv-strow" href={r.href}><span className="xlv-stmain"><b>{r.title}</b><em>{r.sub}</em></span><span className="xlv-chev">›</span></a>)}
    </GlassDiv>
  )
}

function AboutView() {
  return (
    <>
      <GlassDiv className="xlv-group">
        <div className="xlv-strow static"><span className="xlv-stmain"><b>应用名称</b></span><span className="xlv-stval">寻律 XunLv</span></div>
        <div className="xlv-strow static"><span className="xlv-stmain"><b>版本</b></span><span className="xlv-stval">{bridge()?.version?.() || '2.0'}</span></div>
        <a className="xlv-strow" href="https://github.com/jian-du1/xunlv2.0"><span className="xlv-stmain"><b>GitHub 主页</b><em>jian-du1/xunlv2.0</em></span><span className="xlv-chev">›</span></a>
        <a className="xlv-strow" href="https://github.com/jian-du1/xunlv2.0/releases"><span className="xlv-stmain"><b>更新日志</b><em>GitHub Releases</em></span><span className="xlv-chev">›</span></a>
      </GlassDiv>
      <GlassDiv className="xlv-group">
        <div className="xlv-strow static"><span className="xlv-stmain"><b>图标</b><em>Phosphor Icons（MIT）</em></span></div>
      </GlassDiv>
      <div className="xlv-hint center">寻律 XunLv · 139 云盘分享 · 本地索引 · 一键下载</div>
    </>
  )
}
