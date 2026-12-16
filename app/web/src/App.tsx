import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { GlassLayer } from './components/liquid-glass'
import * as X from './lib/xunlv'

const Z = () => (window as any).Zhao

function GlassHost({ className = '', children, ...rest }: any) {
  return (
    <div data-glass-host className={className} {...rest}>
      <GlassLayer swell={false} pull={false} />
      {children}
    </div>
  )
}
const GlassCtx = createContext(true)
function GlassBtn({ className = '', children, ...rest }: any) {
  const allow = useContext(GlassCtx)
  if (!allow || className.indexOf('st-row') >= 0) return <button className={className} {...rest}>{children}</button>
  return (
    <button data-glass-host className={className} {...rest}>
      <GlassLayer pull={false} />
      {children}
    </button>
  )
}

type PageKey = 'settings' | 'home' | 'ai'
const PAGES: PageKey[] = ['settings', 'home', 'ai']
const TAB_LABEL: Record<PageKey, string> = { settings: '设置', home: '首页', ai: 'AI' }
type StKey = 'home' | 'src' | 'ai' | 'theme' | 'update' | 'about'
const ST_TITLES: Record<StKey, string> = { home: '设置', src: '音源', ai: 'AI 配置', theme: '主题', update: '更新', about: '关于' }
const DIMS: X.Dim[] = ['fmt', 'spec', 'region', 'kind']
const CAT_ORDER: Record<X.Dim, number[]> = { fmt: [1, 2, 4, 3, 6], spec: [1, 2, 3, 0], region: [1, 5, 2, 3, 4, 6, 7, 0], kind: [1, 5, 3, 6, 4, 2, 7] }
const CAT_NAME: Record<X.Dim, string> = { fmt: '载体 / 格式', spec: '音质规格', region: '地区 / 语种', kind: '内容类型' }
const QUICK_PROMPTS = [
  '晚上想听点安静的华语女声', '适合试低频的器乐', '人声发烧，女声为主',
  '适合散步听的轻松音乐', '下雨天的爵士乐', '适合深夜听的钢琴独奏',
]

function coverStyle(s: string) {
  const h = X.hue(s)
  return { background: `linear-gradient(135deg,hsl(${h},52%,40%),hsl(${(h + 45) % 360},58%,20%))` }
}
function fileCountOf(items: X.Item[]) {
  return items.filter(it => it.t === 'f').length
}
async function copyText(t: string, ok = '已复制') {
  try { await navigator.clipboard.writeText(t); X.toast(ok) } catch { X.toast('复制失败', true) }
}

/* ================= 结果卡片 ================= */
function DirSub({ idx }: { idx: number }) {
  const out: number[] = []
  for (let i = 0; i < X.S.files.length && out.length <= 400; i++) if (X.S.files[i][1] === idx) out.push(i)
  return (
    <div className="sub on">
      {out.length === 0 && <div className="hint">空目录</div>}
      {out.map(i => (
        <div className="row" key={i}>
          <b>{X.S.files[i][0]}</b>
          <em>{(X.S.files[i][3] || '').toUpperCase()} {X.fmt(X.S.files[i][2])}</em>
          <GlassBtn className="btn pri" onClick={e => { e.stopPropagation(); X.downloadFile(i) }}>下载</GlassBtn>
        </div>
      ))}
    </div>
  )
}

function ResultCard({ it, why }: { it: X.Item; why?: string }) {
  const [open, setOpen] = useState(false)
  const [dirOpen, setDirOpen] = useState(false)
  if (it.t === 'k') {
    const k = X.S.tracks[it.i]
    const iso = X.S.files[k[1]]
    const dur = k[3] ? ` · ${Math.floor(k[3] / 60)}:${('0' + (k[3] % 60)).slice(-2)}` : ''
    const txt = k[0] + ' ｜ 第 ' + k[2] + ' 轨 ｜ ' + (iso ? iso[0] : '')
    return (
      <div className={'item' + (open ? ' open' : '')} onClick={() => setOpen(v => !v)}>
        <div className="name">{k[0]}</div>
        <div className="meta"><span className="tag dir">第 {k[2]} 轨{dur}</span><span>在整轨镜像里</span></div>
        <div className="acts">
          <GlassBtn className="btn pri" onClick={e => { e.stopPropagation(); X.downloadFile(k[1]) }}>下载整轨</GlassBtn>
          <GlassBtn className="btn" onClick={e => { e.stopPropagation(); copyText(txt, '已复制') }}>复制曲目信息</GlassBtn>
        </div>
        <div className="folder">{iso ? iso[0] : ''}<br />{iso ? X.dirPath(iso[1]) : ''}</div>
      </div>
    )
  }
  if (it.t === 'f') {
    const f = X.S.files[it.i]
    const isIso = (f[3] || '') === 'iso'
    return (
      <div className={'item' + (open ? ' open' : '')} onClick={() => setOpen(v => !v)}>
        <div className="name">{f[0]}</div>
        <div className="meta">
          <span className="tag">{(f[3] || '?').toUpperCase()}</span>
          {isIso && <span className="tag dir">整轨镜像</span>}
          <span>{X.fmt(f[2])}</span>
        </div>
        {why !== undefined && <div className="aiwhy">🤖 {why}</div>}
        <div className="acts">
          <GlassBtn className="btn pri" onClick={e => { e.stopPropagation(); X.downloadFile(it.i) }}>下载</GlassBtn>
        </div>
        <div className="folder">{X.dirPath(f[1])}</div>
      </div>
    )
  }
  const d = X.S.dirs[it.i]
  return (
    <div className={'item' + (open ? ' open' : '')} onClick={() => setOpen(v => !v)}>
      <div className="name">{d[0]}</div>
      <div className="meta"><span className="tag dir">专辑/目录</span><span>{X.S.dirCount[it.i]} 个文件</span></div>
      <div className="acts">
        <GlassBtn className="btn pri" onClick={e => { e.stopPropagation(); setDirOpen(v => !v); setOpen(true) }}>看曲目</GlassBtn>
      </div>
      <div className="folder">{X.dirPath(it.i)}</div>
      {dirOpen && <DirSub idx={it.i} />}
    </div>
  )
}

/* ================= 分类弹层 ================= */
function CatSheet({ filter, setFilter, onClose, onApply }: {
  filter: X.FilterMap
  setFilter: (f: X.FilterMap) => void
  onClose: () => void
  onApply: () => void
}) {
  const toggle = (k: X.Dim, v: number) => {
    const nf: X.FilterMap = { fmt: { ...filter.fmt }, spec: { ...filter.spec }, region: { ...filter.region }, kind: { ...filter.kind } }
    const key = String(v)
    if (nf[k][key]) delete nf[k][key]; else nf[k][key] = 1
    setFilter(nf)
  }
  const reset = () => setFilter(X.EMPTY_FILTER())
  const counts = X.S.catCount
  return (
    <div className="panel on" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div data-glass-host className="sheet"><GlassLayer swell={false} pull={false} />
        <GlassCtx.Provider value={false}>
        <h2>分类浏览</h2>
        <div className="hint">多选叠加，例如「DSD + 华语 + 演唱会」。选完点应用。</div>
        <div className="catgrid">
          {DIMS.map(k => (
            <div key={k}>
              <div className="catlab">{CAT_NAME[k]}</div>
              <div className="catrow">
                {CAT_ORDER[k].map(v => {
                  const n = (counts && counts[k][String(v)]) || 0
                  if (!n) return null
                  const on = !!filter[k][String(v)]
                  return (
                    <GlassBtn key={v} className={'chip' + (on ? ' on' : '')} onClick={() => toggle(k, v)}>
                      {X.CAT[k][v] || v} {n}
                    </GlassBtn>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
        <div className="row2">
          <GlassBtn className="btn pri" style={{ flex: 2 }} onClick={onApply}>应用</GlassBtn>
          <GlassBtn className="btn" onClick={reset}>重置</GlassBtn>
          <GlassBtn className="btn" onClick={onClose}>关闭</GlassBtn>
        </div>
        </GlassCtx.Provider>
      </div>
    </div>
  )
}

/* ================= 设置 ================= */
function SettingsHome({ onOpen }: { onOpen: (k: StKey) => void }) {
  const rows: { k: StKey; ico: string; t: string; s: string }[] = [
    { k: 'src', ico: '🎵', t: '音源', s: '音源库 · 139 登录凭证 · 诊断' },
    { k: 'ai', ico: '✨', t: 'AI 配置', s: '接口地址 · API Key · 模型' },
    { k: 'theme', ico: '🎨', t: '主题', s: '外观配色 · 预设方案 · 背景图片' },
  ]
  const rows2: { k: StKey; ico: string; t: string; s: string; v?: string }[] = [
    { k: 'update', ico: '⬆', t: '更新', s: 'GitHub 更新页', v: '2.0' },
    { k: 'about', ico: 'ℹ', t: '关于', s: '寻律 XunLv' },
  ]
  const row = (r: { k: StKey; ico: string; t: string; s: string; v?: string }) => (
    <GlassBtn key={r.k} className="st-row" onClick={() => onOpen(r.k)}>
      <span className="st-ico">{r.ico}</span>
      <span className="st-main"><b>{r.t}</b><em>{r.s}</em></span>
      {r.v && <span className="st-val">{r.v}</span>}
      <span className="st-chev">›</span>
    </GlassBtn>
  )
  return (
    <>
      <div data-glass-host className="st-group"><GlassLayer swell={false} pull={false} />
        <div className="st-row static"><span className="st-main"><b>寻律 XunLv 2.0</b><em>React + WebGL2 液态玻璃</em></span></div>
      </div>
      <div data-glass-host className="st-group"><GlassLayer swell={false} pull={false} />{rows.map(row)}</div>
      <div data-glass-host className="st-group"><GlassLayer swell={false} pull={false} />{rows2.map(row)}</div>
      <div className="hint" style={{ textAlign: 'center', marginTop: 20 }}>寻律 XunLv · 2.0</div>
    </>
  )
}

function SrcSettings({ tick, onLibChanged }: { tick: number; onLibChanged: () => void }) {
  const [auth, setAuth] = useState('')
  const [libs, setLibs] = useState<ReturnType<typeof X.listLibs>>([])
  const [addOpen, setAddOpen] = useState(false)
  const [link, setLink] = useState('')
  const [pwd, setPwd] = useState('')
  const [name, setName] = useState('')
  const [prog, setProg] = useState('')
  const [busy, setBusy] = useState(false)
  const [diag, setDiag] = useState('')

  const refresh = () => { setAuth(X.authText()); setLibs(X.listLibs()) }
  useEffect(() => { refresh() }, [tick])
  useEffect(() => {
    const f = () => refresh()
    window.addEventListener('focus', f)
    document.addEventListener('visibilitychange', f)
    return () => { window.removeEventListener('focus', f); document.removeEventListener('visibilitychange', f) }
  }, [])

  const switchLib = (id: string, nm?: string) => {
    if (X.applyLib(id, nm)) {
      onLibChanged()
      X.toast('已切换到 ' + (nm || X.S.current.name))
    }
  }
  const delLib = (id: string) => {
    if (!confirm('删除这个音源库的本地索引？')) return
    Z()?.delLib?.(id)
    if (X.S.current.id === id) X.applyLib('builtin')
    onLibChanged(); refresh(); X.toast('已删除')
  }
  const crawl = async () => {
    const id = X.parseLink(link)
    if (!id) { X.toast('链接里没找到 linkID', true); return }
    if (!X.myAccount()) { X.toast('先在上方登录（需要凭证才能爬）', true); return }
    const lid = 'lib_' + id
    setBusy(true); setProg('开始爬取…')
    try {
      const r = await X.crawlLib(id, pwd.trim(), (d, t) => setProg(`已处理 ${d} / ${t} 个目录…`))
      if (!r.files.length) { setProg('没爬到文件，检查链接/提取码'); setBusy(false); return }
      const payload = {
        meta: { id: lid, name: name.trim() || ('分享 ' + id), linkId: id, pwd: pwd.trim(), files: r.files.length, dirs: r.dirs.length, ts: Date.now() },
        d: r.dirs, f: r.files, t: [],
      }
      const ok = Z()?.saveLib ? Z().saveLib(lid, JSON.stringify(payload)) : false
      setProg(ok ? `完成：${r.files.length} 个文件 / ${r.dirs.length} 个目录` : '保存失败（可能空间不足）')
      setBusy(false)
      if (ok && confirm('爬取完成，切换到新库？')) { X.applyLib(lid, payload.meta.name); onLibChanged(); setLink(''); setPwd(''); setName(''); setAddOpen(false) }
    } catch (e: any) {
      setProg('失败：' + (e && e.message ? e.message : e)); setBusy(false)
    }
  }
  return (
    <>
      <h2>音源库</h2>
      <div data-glass-host className="gl" style={{ marginBottom: 7 }}><GlassLayer swell={false} pull={false} />
        <div className="cv" style={{ width: 38, height: 38, fontSize: 11, background: 'linear-gradient(135deg,#1f4c7a,#173253)' }}>内置</div>
        <div><b>发烧音源分享</b><em>{(X.S.current.id === 'builtin' ? X.S.files.length : (window as any).__XLV__?.data?.f?.length || 0)} 首 · 内置</em></div>
        <GlassBtn className="btn" style={{ marginLeft: 'auto', padding: '6px 9px', fontSize: 11.5 }} onClick={() => switchLib('builtin')}>切换</GlassBtn>
      </div>
      {libs.map(L => (
        <div data-glass-host className="gl" style={{ marginBottom: 7 }} key={L.id}><GlassLayer swell={false} pull={false} />
          <div className="cv" style={{ width: 38, height: 38, fontSize: 11, ...coverStyle(L.name || '') }}>{(L.name || '库').slice(0, 2)}</div>
          <div><b>{L.name || L.id}</b><em>{(L.files || 0).toLocaleString()} 首 · {new Date(L.ts || 0).toLocaleDateString()}</em></div>
          <GlassBtn className="btn pri" style={{ marginLeft: 'auto', padding: '6px 9px', fontSize: 11.5 }} onClick={() => switchLib(L.id, L.name)}>切换</GlassBtn>
          <GlassBtn className="btn" style={{ padding: '6px 8px', fontSize: 11.5 }} onClick={() => delLib(L.id)}>删</GlassBtn>
        </div>
      ))}
      {libs.length === 0 && <div className="hint">还没有添加其他库。点下面添加 139 分享链接。</div>}
      <div className="row2"><GlassBtn className="btn pri" onClick={() => setAddOpen(v => !v)}>+ 添加 139 分享</GlassBtn></div>
      {addOpen && (
        <div style={{ marginTop: 10 }}>
          <input className="inp" placeholder="粘贴分享链接，或只填 linkID" value={link} onChange={e => setLink(e.target.value)} />
          <input className="inp" placeholder="提取码（没有就留空）" value={pwd} onChange={e => setPwd(e.target.value)} />
          <input className="inp" placeholder="名称（可选，例如 某某的 SACD 库）" value={name} onChange={e => setName(e.target.value)} />
          <div className="row2"><GlassBtn className="btn pri" disabled={busy} onClick={crawl}>{busy ? '爬取中…' : '开始爬取'}</GlassBtn><GlassBtn className="btn" onClick={() => { setAddOpen(false); setProg('') }}>取消</GlassBtn></div>
          <div className="hint" style={{ marginTop: 8 }}>{prog}</div>
        </div>
      )}
      <div className="sep" />
      <h2>登录凭证</h2>
      <div className="hint">139 的下载接口必须带登录态，二选一：<br />
        ① 自动：点「网页登录」，在云盘页面里登录你的账号，抓到登录态后会自动保存并返回。<br />
        ② 手动：在电脑浏览器登录 yun.139.com，复制请求头里的 Authorization 整行，粘到下面保存。<br />
        凭证只存在本机，不会上传。</div>
      <textarea id="auth" placeholder="Authorization: 粘贴到这里" value={auth} onChange={e => setAuth(e.target.value)} />
      <div className="row2"><GlassBtn className="btn pri" onClick={() => { const v = auth.trim().replace(/\r/g, ''); localStorage.setItem('zy_auth', v); setAuth(v); X.toast('已保存') }}>保存</GlassBtn><GlassBtn className="btn" onClick={() => { localStorage.removeItem('zy_auth'); setAuth(''); X.toast('已清除') }}>清除</GlassBtn></div>
      <div className="row2"><GlassBtn className="btn pri" onClick={() => Z()?.openLogin?.()}>网页登录（自动抓取）</GlassBtn><GlassBtn className="btn" onClick={() => copyText(auth, '凭证已复制')}>复制凭证</GlassBtn></div>
      <div className="row2"><GlassBtn className="btn" onClick={() => { try { setDiag(Z()?.diag ? Z().diag() : '无 bridge') } catch (e: any) { setDiag('错误 ' + e.message) } }}>诊断</GlassBtn><GlassBtn className="btn" onClick={() => { setAuth(X.authText()); X.toast('已刷新登录状态') }}>刷新状态</GlassBtn></div>
      <div id="diag" style={{ fontSize: 11, color: '#7d8794', marginTop: 8, wordBreak: 'break-all' }}>{diag}</div>
      <div className="hint" style={{ marginTop: 6 }}>当前状态：{X.authText().length > 6 ? '已登录' : '未登录'}</div>
    </>
  )
}

function AiSettings() {
  const init = X.aiCfg()
  const [url, setUrl] = useState(init.url)
  const [key, setKey] = useState(init.key)
  const [model, setModel] = useState(init.model)
  return (
    <>
      <h2>AI 推荐</h2>
      <div className="hint">OpenAI 兼容接口（DeepSeek / 通义 / OpenAI 都行）。Key 只存本机，不上传。</div>
      <input className="inp" placeholder="接口地址，如 https://api.deepseek.com/v1/chat/completions" value={url} onChange={e => setUrl(e.target.value)} />
      <input className="inp" placeholder="API Key（sk-... 或 sk-ant-...）" value={key} onChange={e => setKey(e.target.value)} />
      <input className="inp" placeholder="模型名，如 deepseek-chat" value={model} onChange={e => setModel(e.target.value)} />
      <div className="row2">
        <GlassBtn className="btn pri" onClick={() => { localStorage.setItem('zy_ai_url', url.trim()); localStorage.setItem('zy_ai_key', key.trim()); localStorage.setItem('zy_ai_model', model.trim()); X.toast('AI 设置已保存') }}>保存 AI 设置</GlassBtn>
        <GlassBtn className="btn" onClick={() => { localStorage.removeItem('zy_ai_url'); localStorage.removeItem('zy_ai_key'); localStorage.removeItem('zy_ai_model'); const c = X.aiCfg(); setUrl(c.url); setKey(''); setModel(c.model); X.toast('已清除 AI 设置') }}>清除</GlassBtn>
      </div>
    </>
  )
}

function ThemeSettings({ theme, setTheme, bg, setBg }: {
  theme: X.Theme
  setTheme: (t: X.Theme) => void
  bg: string
  setBg: (s: string) => void
}) {
  const [draft, setDraft] = useState<X.Theme>(theme)
  useEffect(() => { setDraft(theme) }, [theme])
  const field = (k: keyof X.Theme, label: string) => (
    <div className="throw">
      <label>{label}</label>
      <input type="color" value={draft[k]} onChange={e => setDraft({ ...draft, [k]: e.target.value })} />
      <input value={draft[k]} onChange={e => setDraft({ ...draft, [k]: e.target.value })} placeholder="#5aa9ff" />
    </div>
  )
  const save = () => {
    const keys: [keyof X.Theme, string][] = [['acc', '主色调'], ['bg', '页面背景'], ['card', '卡片背景'], ['fg', '文字颜色']]
    const t: any = {}
    for (const [k, nm] of keys) {
      const c = X.parseColor(draft[k])
      if (!c) { X.toast(nm + ' 不是合法颜色', true); return }
      t[k] = c
    }
    localStorage.setItem('zy_theme', JSON.stringify(t)); X.applyTheme(t); setTheme(t); X.toast('配色已保存')
  }
  const reset = () => { localStorage.removeItem('zy_theme'); X.applyTheme(X.THEME_DEF); setTheme({ ...X.THEME_DEF }); setDraft({ ...X.THEME_DEF }); X.toast('已恢复默认配色') }
  const applyPreset = (name: string) => {
    const t = X.THEME_PRESETS[name] || X.THEME_DEF
    localStorage.setItem('zy_theme', JSON.stringify(t)); X.applyTheme(t); setTheme({ ...t }); setDraft({ ...t }); X.toast('已切换配色')
  }
  const pickBg = () => {
    if (Z()?.pickImage) Z().pickImage()
    else (document.getElementById('bgFile') as HTMLInputElement | null)?.click()
  }
  const onFile = async (f: File | undefined | null) => {
    if (!f) return
    if (!/^image\//.test(f.type || '')) { X.toast('请选择图片文件', true); return }
    const src = await new Promise<string>((res, rej) => {
      const fr = new FileReader()
      fr.onload = () => res(String(fr.result || '')); fr.onerror = () => rej(new Error('读取文件失败'))
      fr.readAsDataURL(f)
    }).catch((e: any) => { X.toast(e.message, true); return '' })
    if (!src) return
    try {
      const { data, img } = await X.shrinkImage(src, 720, 0.78)
      setBg(data)
      const t = X.themeFromImage(img)
      setTheme(t); setDraft(t)
      X.toast('背景已应用，配色已按图片调整')
    } catch (e: any) { X.toast('处理图片失败：' + e.message, true) }
  }
  return (
    <>
      <h2>外观配色</h2>
      <div className="hint">支持 #RRGGBB / #RGB / rgb(r,g,b) / 255,0,0。改完点保存立即生效，只存本机。</div>
      {field('acc', '主色调')}{field('bg', '页面背景')}{field('card', '卡片背景')}{field('fg', '文字颜色')}
      <div className="catrow" style={{ margin: '10px 0 2px' }}>
        {[['blue', '经典蓝'], ['gold', '暖金'], ['green', '墨绿'], ['purple', '紫夜'], ['red', '朱砂'], ['teal', '青瓷']].map(([k, n]) => (
          <GlassBtn key={k} className="chip" onClick={() => applyPreset(k)}>{n}</GlassBtn>
        ))}
      </div>
      <div className="row2"><GlassBtn className="btn pri" onClick={save}>保存配色</GlassBtn><GlassBtn className="btn" onClick={reset}>恢复默认</GlassBtn></div>
      <div className="sep" />
      <h2>背景图片</h2>
      <div className="hint">从相册选一张图作为页面背景，主题色会自动按图片色调调整；图片只存本机。</div>
      <div className="row2">
        <GlassBtn className="btn pri" onClick={pickBg}>选择图片</GlassBtn>
        <GlassBtn className="btn" onClick={() => { Z()?.clearBg?.(); localStorage.removeItem('zy_bg'); setBg(''); X.toast('已清除背景') }}>清除背景</GlassBtn>
      </div>
      <input id="bgFile" type="file" accept="image/*" style={{ display: 'none' }} onChange={e => { const f = e.target.files && e.target.files[0]; onFile(f); e.currentTarget.value = '' }} />
      <div className="hint" style={{ marginTop: 6 }}>{bg ? '已设置背景图片' : '未设置背景图片'}</div>
    </>
  )
}

function UpdateSettings() {
  const v = (window as any).Zhao?.version ? '2.1.4' : '2.1.4'
  return (
    <>
      <div data-glass-host className="st-group"><GlassLayer swell={false} pull={false} />
        <div className="st-row static"><span className="st-main"><b>当前版本</b></span><span className="st-val">{v}</span></div>
        <a className="st-row" href="https://github.com/jian-du1/xunlv2.0/releases/latest"><span className="st-main"><b>检查更新</b><em>打开 GitHub 最新发布页</em></span><span className="st-chev">›</span></a>
      </div>
      <div className="hint">GitHub 更新页（最新版本与 APK 下载）：<br />
        <a href="https://github.com/jian-du1/xunlv2.0/releases/latest" style={{ color: 'var(--acc)', wordBreak: 'break-all' }}>https://github.com/jian-du1/xunlv2.0/releases/latest</a></div>
      <div className="row2">
        <a className="btn pri" href="https://github.com/jian-du1/xunlv2.0/releases/latest" style={{ flex: 1, textAlign: 'center', textDecoration: 'none' }}>打开更新页</a>
        <a className="btn" href="https://github.com/jian-du1/xunlv2.0" style={{ flex: 1, textAlign: 'center', textDecoration: 'none' }}>项目主页</a>
      </div>
    </>
  )
}

function AboutSettings() {
  return (
    <>
      <div data-glass-host className="st-group"><GlassLayer swell={false} pull={false} />
        <div className="st-row static"><span className="st-main"><b>应用名称</b></span><span className="st-val">寻律 XunLv 2.0</span></div>
        <div className="st-row static"><span className="st-main"><b>版本</b></span><span className="st-val">2.1.4</span></div>
        <a className="st-row" href="https://github.com/jian-du1/xunlv2.0"><span className="st-main"><b>GitHub 主页</b><em>jian-du1/xunlv2.0</em></span><span className="st-chev">›</span></a>
        <a className="st-row" href="https://github.com/jian-du1/xunlv2.0/releases"><span className="st-main"><b>更新日志</b><em>GitHub Releases</em></span><span className="st-chev">›</span></a>
      </div>
      <div data-glass-host className="st-group"><GlassLayer swell={false} pull={false} />
        <div className="st-row static"><span className="st-main"><b>开源许可</b><em>MIT License · 图标基于 Phosphor Icons（MIT）</em></span></div>
        <div className="st-row static"><span className="st-main"><b>液态玻璃</b><em>Liquid Glass UI（MIT）· WebGL2 折射玻璃</em></span></div>
      </div>
      <div className="hint" style={{ textAlign: 'center', marginTop: 20 }}>寻律 XunLv<br />139 云盘分享 · 本地索引 · 一键下载</div>
    </>
  )
}

/* ================= 主应用 ================= */
export default function App() {
  const [ready, setReady] = useState(false)
  const [page, setPage] = useState<PageKey>('home')
  const [stPage, setStPage] = useState<StKey>('home')
  const [view, setView] = useState<'home' | 'list'>('home')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<X.Item[]>([])
  const [listTitle, setListTitle] = useState('')
  const [filter, setFilter] = useState<X.FilterMap>(X.EMPTY_FILTER())
  const [catOpen, setCatOpen] = useState(false)
  const [toast, setToast] = useState<{ t: string; err?: boolean; id: number } | null>(null)
  const [tick, setTick] = useState(0)
  const [theme, setTheme] = useState<X.Theme>(() => X.themeLoad())
  const [bg, setBg] = useState('')
  const [session, setSession] = useState('')
  const [aiq, setAiq] = useState('')
  const [aiRes, setAiRes] = useState<X.Item[]>([])
  const [aiWhy, setAiWhy] = useState<Record<number, string>>({})
  const [aiStat, setAiStat] = useState('')
  const [aiBusy, setAiBusy] = useState(false)
  const dragRef = useRef({ active: false, x: 0, y: 0, axis: '' as '' | 'x' | 'y', w: 1 })
  const [dragX, setDragX] = useState(0)
  const [dragging, setDragging] = useState(false)
  const backRef = useRef<() => void>(() => {})
  const live = useRef({ page, stPage, view, query, catOpen })
  live.current = { page, stPage, view, query, catOpen }

  /* ---- 启动 ---- */
  useEffect(() => {
    X.installBridge()
    X.initData()
    X.applyTheme(X.themeLoad())
    setSession(X.authText())
    try { if (Z()?.hasBg && Z().hasBg()) setBg(X.readNativeBg()) } catch { /* */ }
    setReady(true)
  }, [])

  /* 背景选图回调（原生） */
  useEffect(() => {
    ;(window as any).__bgReady = async () => {
      const src = X.readNativeBg()
      if (!src) { X.toast('没有拿到图片', true); return }
      try {
        const { data, img } = await X.shrinkImage(src, 720, 0.78)
        setBg(data)
        const t = X.themeFromImage(img)
        setTheme(t)
        X.toast('背景已应用，配色已按图片调整')
      } catch (e: any) { X.toast('处理图片失败：' + e.message, true) }
    }
  }, [])

  /* toast 与主题 */
  useEffect(() => {
    ;(window as any).__xlvSetToast = (t: string, err: boolean) => setToast({ t, err, id: Date.now() })
  }, [])
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), 2200)
    return () => clearTimeout(id)
  }, [toast])
  useEffect(() => { X.applyTheme(theme) }, [theme])

  /* 搜索 debounce */
  useEffect(() => {
    if (!ready) return
    const id = setTimeout(() => { runSearch(query, filter) }, 180)
    return () => clearTimeout(id)
  }, [query, filter, tick, ready])

  /* 返回键 */
  backRef.current = () => {
    if (catOpen) { setCatOpen(false); return }
    if (page === 'settings' && stPage !== 'home') { setStPage('home'); return }
    if (page !== 'home') { setPage('home'); return }
    if (view === 'list' || query || X.catActive(filter)) { setQuery(''); setFilter(X.EMPTY_FILTER()); setView('home'); setResults([]); return }
    Z()?.exitApp?.()
  }
  useEffect(() => { ;(window as any).__xunlvBack = () => backRef.current() }, [])
  const needBack = catOpen || (page === 'settings' && stPage !== 'home') || page !== 'home' || view === 'list' || !!query || X.catActive(filter)
  useEffect(() => { try { Z()?.setBackHandler?.(needBack) } catch { /* */ } }, [needBack, tick])

  /* 切页 */
  const go = (k: PageKey | number) => {
    const p = typeof k === 'number' ? PAGES[k] : k
    setPage(p)
    if (p === 'settings') setStPage('home')
    if (p === 'ai') setAiStat('')
  }
  const onTouchStart = (e: React.TouchEvent) => {
    const el = e.target as HTMLElement
    if (el && el.closest && el.closest('.hs,input,textarea,select,.catbar,.sheet')) { dragRef.current.active = false; return }
    dragRef.current = { active: true, x: e.touches[0].clientX, y: e.touches[0].clientY, axis: '', w: window.innerWidth || 360 }
  }
  const onTouchMove = (e: React.TouchEvent) => {
    const d = dragRef.current
    if (!d.active) return
    const dx = e.touches[0].clientX - d.x, dy = e.touches[0].clientY - d.y
    if (!d.axis) {
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.1) { d.axis = 'x'; setDragging(true) }
      else if (Math.abs(dy) > 8) { d.axis = 'y'; d.active = false }
      return
    }
    if (d.axis === 'x') {
      const idx = PAGES.indexOf(page)
      let x = dx
      if ((idx === 0 && x > 0) || (idx === PAGES.length - 1 && x < 0)) x *= 0.28
      setDragX(x)
    }
  }
  const onTouchEnd = (e: React.TouchEvent) => {
    const d = dragRef.current
    if (!d.active) return
    d.active = false
    const dx = e.changedTouches[0].clientX - d.x
    const idx = PAGES.indexOf(page)
    if (d.axis === 'x' && dragging) {
      const th = d.w * 0.2
      let n = idx
      if (dx < -th) n = idx + 1
      else if (dx > th) n = idx - 1
      n = Math.max(0, Math.min(PAGES.length - 1, n))
      setDragging(false)
      setDragX(0)
      if (n !== idx) go(PAGES[n])
    } else { setDragging(false); setDragX(0) }
  }

  /* 搜索/分类浏览 */
  function runSearch(q = query, f = filter) {
    if (!q.trim()) {
      if (X.catActive(f)) { setResults(X.browse(f)); setView('list'); setListTitle('分类浏览') }
      else if (view === 'list') { setView('home'); setResults([]) }
      return
    }
    let r = X.search(q)
    if (X.catActive(f)) r = r.filter(x => x.t === 'd' || X.matchCat(X.S.files[x.i][5] || 0, f))
    setResults(r); setView('list'); setListTitle('搜索：' + q)
  }
  const openIds = (title: string, ids: number[]) => {
    setResults(ids.map(i => ({ t: 'f', i } as X.Item))); setListTitle(title); setView('list')
  }
  const clearCat = () => {
    setFilter(X.EMPTY_FILTER())
    if (query.trim()) runSearch(query, X.EMPTY_FILTER())
    else { setResults([]); setView('home') }
  }
  const applyCat = () => {
    setCatOpen(false)
    if (query.trim()) runSearch(query, filter)
    else { const b = X.browse(filter); setResults(b); setListTitle('分类浏览'); setView('list') }
  }
  const backHome = () => {
    setQuery(''); setFilter(X.EMPTY_FILTER()); setView('home'); setResults([])
  }
  const catNames = useMemo(() => {
    const out: string[] = []
    for (const k of DIMS) for (const v of Object.keys(filter[k])) out.push(X.CAT[k][Number(v)] || v)
    return out.join(' · ')
  }, [filter])

  /* 首页数据 */
  const home = useMemo(() => (ready ? X.homeData() : { day: [] as number[], playlists: [] as any[] }), [tick, ready])

  /* AI */
  const runAI = async (qOverride?: string) => {
    const q = (qOverride !== undefined ? qOverride : aiq).trim()
    if (!q) { X.toast('先写一句想听什么', true); return }
    const cfg = X.aiCfg()
    if (!cfg.key) { setAiStat('还没填 API Key，去「设置 → AI 配置」里填'); return }
    let cands = X.aiCandidates(q)
    if (!cands.length) { X.toast('候选为空', true); return }
    cands = cands.slice().sort(() => Math.random() - 0.5)
    setAiStat(`已筛出 ${cands.length} 条候选，模型挑选中…`)
    setAiBusy(true)
    const seed = Math.floor(Math.random() * 1000000)
    const body = JSON.stringify({
      model: cfg.model, stream: false, temperature: 0.9,
      messages: [
        { role: 'system', content: '你是音乐推荐助手，只输出 JSON。' },
        { role: 'user', content: X.aiPrompt(q, cands) + '\n\n（随机种子 ' + seed + '：在符合需求的候选里换着挑，每次尽量给出不同组合。）' },
      ],
    })
    try {
      const text = await X.aiCall(cfg.url, cfg.key, body)
      const picks = X.aiExtract(text)
      const res: X.Item[] = []; const why: Record<number, string> = {}
      for (const p of picks || []) {
        const n = parseInt(p && p.id, 10)
        if (!(n >= 1 && n <= cands.length)) continue
        const fi = cands[n - 1]
        if (why[fi] !== undefined) continue
        why[fi] = String((p && p.why) || '').slice(0, 80)
        res.push({ t: 'f', i: fi })
      }
      if (!res.length) throw new Error('模型没给出有效编号')
      setAiRes(res); setAiWhy(why); setAiq(''); setAiStat(`挑出 ${res.length} 条`)
      X.toast('AI 挑了 ' + res.length + ' 条')
    } catch (e: any) {
      setAiStat('失败：' + (e && e.message ? e.message : e))
    } finally { setAiBusy(false) }
  }
  const randomAI = () => { const q = X.aiRandomPrompt(); setAiq(q); runAI(q) }

  const pageIdx = PAGES.indexOf(page)
  const count = X.S.files.length

  return (
    <div className="app">
      <div id="bgLayer" className={bg ? 'on' : ''} style={bg ? { backgroundImage: `url("${bg}")` } : undefined} />
      <div id="bgVeil" className={bg ? 'on' : ''} />
      <div className="pager" style={{ transform: `translateX(calc(${-pageIdx * 100}vw + ${dragX}px))`, transition: dragging ? 'none' : undefined }}
        onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onTouchCancel={onTouchEnd}>

        {/* ---------- 设置 ---------- */}
        <section className="page" id="pageSettings">
          <div className="st-head">
            {stPage !== 'home' && <GlassBtn className="st-back" onClick={() => setStPage('home')}>‹</GlassBtn>}
            <div><h2>{ST_TITLES[stPage]}</h2><span>音源 · AI · 主题 · 更新 · 关于</span></div>
          </div>
          <div className="pscroll">
            {stPage === 'home' && <SettingsHome onOpen={setStPage} />}
            {stPage === 'src' && <SrcSettings tick={tick} onLibChanged={() => setTick(t => t + 1)} />}
            {stPage === 'ai' && <AiSettings />}
            {stPage === 'theme' && <ThemeSettings theme={theme} setTheme={setTheme} bg={bg} setBg={setBg} />}
            {stPage === 'update' && <UpdateSettings />}
            {stPage === 'about' && <AboutSettings />}
          </div>
        </section>

        {/* ---------- 首页 ---------- */}
        <section className="page" id="pageHome">
          <header>
            <h1>寻律 <small>{count.toLocaleString()} 首 · {X.S.dirs.length.toLocaleString()} 专辑</small></h1>
            <div className="bar">
              {view === 'list' && <GlassBtn id="back" className="icobtn" onClick={backHome}>‹</GlassBtn>}
              <div data-glass-host className="searchpill">
                <GlassLayer swell={false} pull={false} blur={10} />
                <input id="k" type="search" value={query} placeholder="歌名 / 歌手 / 专辑（可拼音）" autoComplete="off" enterKeyHint="search"
                  onChange={e => setQuery(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') { runSearch() } }} />
              </div>
              <GlassBtn className="icobtn" onClick={() => go('settings')}>⚙</GlassBtn>
            </div>
            <div className="stat">
              <span><i className={'dot ' + (session.length > 6 ? 'on' : 'off')} /><span>{session.length > 6 ? '已登录，可直接下载' : '未登录（下载前需填凭证）'}</span></span>
              <span>点结果可看路径</span>
            </div>
            <div className="catbar">
              <GlassBtn className={'chip' + (X.catActive(filter) ? ' act' : '')} onClick={() => setCatOpen(true)}>☰ 分类</GlassBtn>
              <span className="catnow">{catNames}</span>
              {X.catActive(filter) && <GlassBtn className="chip" onClick={clearCat}>清除</GlassBtn>}
              <GlassBtn className="chip" onClick={() => go('ai')}>✨ AI 推荐</GlassBtn>
            </div>
          </header>
          <main className="pscroll home-main">
            {view === 'home' ? (
              <>
                <div className="sec">每日推荐<span>每天换一批 · DSD 专辑</span>
                  <GlassBtn className="btn" style={{ marginLeft: 'auto', padding: '3px 9px', fontSize: 11.5 }} onClick={() => { X.bumpDaily(); setTick(t => t + 1) }}>↻ 换一批</GlassBtn>
                </div>
                <div className="hs">
                  {home.day.map(i => (
                    <div className="card" key={i} onClick={() => openIds(X.albumOf(i), [i])}>
                      <div className="cv" style={coverStyle(X.coverText(i))}>{X.coverText(i)}</div>
                      <b>{X.albumOf(i)}</b>
                      <em>{X.fmt(X.S.files[i][2])} · {(X.S.files[i][3] || '').toUpperCase()}</em>
                    </div>
                  ))}
                </div>
                <div className="sec">精选歌单<span>按类型聚合</span></div>
                <div className="grid2">
                  {home.playlists.map((p: any) => (
                    <div className="gl" key={p.pi} onClick={() => openIds(p.t, p.arr.slice(0, 300))}>
                      <div className="cv" style={coverStyle(X.coverText(p.seed))}>{X.coverText(p.seed)}</div>
                      <div><b>{p.t}</b><em>{p.s} · {p.arr.length} 项</em></div>
                    </div>
                  ))}
                  {home.playlists.length === 0 && <div className="hint">这个库还没有分类数据（内置库才有），先用搜索或下面的列表。</div>}
                </div>
              </>
            ) : (
              <>
                <div className="hint" style={{ padding: '4px 2px' }}>{listTitle} · {results.length} 条 {fileCountOf(results) > 0 ? `（文件 ${fileCountOf(results)}）` : ''}</div>
                {results.length === 0 && <div className="hint" style={{ padding: 10 }}>{X.catActive(filter) ? '这个组合下没有文件' : '没找到，换个词试试（可拼音）'}</div>}
                <GlassCtx.Provider value={false}>
                  {results.map((it, idx) => <ResultCard key={it.t + ':' + it.i + ':' + idx} it={it} why={aiWhy[it.i]} />)}
                </GlassCtx.Provider>
              </>
            )}
          </main>
        </section>

        {/* ---------- AI ---------- */}
        <section className="page" id="pageAI">
          <div className="ptitle"><h2>AI 推荐</h2><span>描述此刻想听什么</span></div>
          <div className="pscroll">
            <div className="ai-hero">
              <div className="ai-hero-t">今天想听点什么？</div>
              <div className="ai-hero-s">一句话描述心情、场景或风格，AI 从你库里挑出真实存在的唱片，点一下就能下载。首次使用请到「设置 → AI 配置」填好 API Key。</div>
            </div>
            <textarea id="aiq" value={aiq} onChange={e => setAiq(e.target.value)} placeholder="例如：晚上想听点安静的，华语女声，最好人声发烧的" />
            <div className="ai-actions">
              <GlassBtn className="btn pri ai-go" disabled={aiBusy} onClick={() => runAI()}>✨ 开始推荐</GlassBtn>
              <GlassBtn className="btn ai-rand" disabled={aiBusy} onClick={randomAI}>🎲 随机推荐</GlassBtn>
            </div>
            <div id="aiStat" className="hint" style={{ marginTop: 10, textAlign: 'center' }}>{aiStat}</div>
            <div className="sec" style={{ marginTop: 18 }}>试试这些<span>点一下填入输入框</span></div>
            <div className="catrow" style={{ margin: '0 0 6px' }}>
              {QUICK_PROMPTS.map(q => <GlassBtn key={q} className="chip" onClick={() => setAiq(q)}>{q}</GlassBtn>)}
            </div>
            <div id="aiList" style={{ marginTop: 14 }}>
              {aiRes.length === 0 && aiStat && <div className="hint">还没结果</div>}
              <GlassCtx.Provider value={false}>
                {aiRes.map((it, idx) => <ResultCard key={it.t + ':' + it.i + ':' + idx} it={it} why={aiWhy[it.i]} />)}
              </GlassCtx.Provider>
            </div>
          </div>
        </section>
      </div>

      <div id="tabbar">
        <GlassCtx.Provider value={false}>
          <div data-glass-host className="tabpill">
            <GlassLayer swell={false} pull={false} />
            {PAGES.map(p => (
              <button key={p} className={'tabbtn' + (page === p ? ' on' : '')} onClick={() => go(p)}>{TAB_LABEL[p]}</button>
            ))}
          </div>
        </GlassCtx.Provider>
      </div>

      {catOpen && <CatSheet filter={filter} setFilter={setFilter} onClose={() => setCatOpen(false)} onApply={applyCat} />}
      {toast && <div className="toast on" style={{ background: toast.err ? '#8b2c2c' : undefined }}>{toast.t}</div>}
    </div>
  )
}
