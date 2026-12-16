import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { GlassLayer } from './components/liquid-glass/glass-layer'
import { isLoggedIn, readAuth } from './core/auth'
import { applyTheme, loadTheme, saveTheme, themeFromImage } from './core/theme'
import { browse, CAT_NAMES, emptyFilter, filterActive, filterHits } from './core/data'
import { startDownload } from './core/download'
import { bumpDaily, dailyCounter, dailyPicks, playlists as buildPlaylists } from './core/home'
import { BUILTIN_ID, listLibraries, loadBuiltinIndex, loadExternalLibrary } from './core/library'
import { bridge, hasNative, initNative, onNative } from './core/native'
import { search } from './core/search'
import { readFileAsDataUrl, nativeClearWallpaper, nativePickWallpaper, nativeWallpaperData, shrinkImage } from './core/wallpaper'
import type { Filter, Hit, LibraryIndex, LibraryMeta, Theme } from './core/types'
import { AiScreen } from './screens/AiScreen'
import { HomeScreen } from './screens/HomeScreen'
import { SettingsScreen, type SettingsView } from './screens/SettingsScreen'
import { CategorySheet } from './ui/CategorySheet'

const PAGES = ['settings', 'home', 'ai'] as const
type Tab = typeof PAGES[number]
const TAB_LABEL: Record<Tab, string> = { settings: '设置', home: '首页', ai: 'AI' }

export default function App() {
  const [bootState, setBootState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [bootMsg, setBootMsg] = useState('正在加载索引…')
  const [index, setIndex] = useState<LibraryIndex | null>(null)
  const [libId, setLibId] = useState(BUILTIN_ID)
  const [libName, setLibName] = useState('内置库')
  const [libs, setLibs] = useState<LibraryMeta[]>([])
  const [tab, setTab] = useState<Tab>('home')
  const [settingsView, setSettingsView] = useState<SettingsView>('menu')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Hit[] | null>(null)
  const [resultsTitle, setResultsTitle] = useState('')
  const [filter, setFilter] = useState<Filter>(() => emptyFilter())
  const [sheetOpen, setSheetOpen] = useState(false)
  const [toast, setToast] = useState<{ msg: string; err?: boolean; id: number } | null>(null)
  const [theme, setTheme] = useState<Theme>(() => loadTheme())
  const [wallpaper, setWallpaper] = useState('')
  const [dayCounter, setDayCounter] = useState(0)
  const drag = useRef({ active: false, x: 0, y: 0, axis: '' as '' | 'x' | 'y', w: 1, last: 0 })
  const pagerRef = useRef<HTMLDivElement>(null)
  const rafRef = useRef(0)
  const backRef = useRef<() => void>(() => {})
  const stateRef = useRef({ tab, settingsView, sheetOpen, query, results, filter })
  stateRef.current = { tab, settingsView, sheetOpen, query, results, filter }

  const notify = useCallback((msg: string, err?: boolean) => {
    setToast({ msg, err, id: Date.now() })
  }, [])

  /* ---- 启动 ---- */
  useEffect(() => {
    initNative()
    let cancelled = false
    ;(async () => {
      try {
        const ix = await loadBuiltinIndex()
        if (cancelled) return
        setIndex(ix)
        setLibs(listLibraries())
        setDayCounter(dailyCounter())
        const last = localStorage.getItem('xunlv_lib')
        if (last && last !== BUILTIN_ID) {
          const loaded = loadExternalLibrary(last, ix)
          if (loaded) {
            setIndex(loaded.index)
            setLibId(last)
            setLibName(loaded.meta?.name || last)
          }
        }
        const wp = hasNative() ? nativeWallpaperData() : (localStorage.getItem('xunlv_bg') || '')
        if (wp) setWallpaper(wp)
        setBootState('ready')
      } catch (e) {
        if (cancelled) return
        setBootState('error')
        setBootMsg(e instanceof Error ? e.message : String(e))
      }
    })()
    return () => { cancelled = true }
  }, [])

  useEffect(() => { applyTheme(theme) }, [theme])

  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), 2200)
    return () => clearTimeout(id)
  }, [toast])

  /* ---- 原生事件 ---- */
  useEffect(() => {
    const offWallpaper = onNative('wallpaper', async (data: { ok?: boolean }) => {
      if (!data || !data.ok) { notify('读取图片失败', true); return }
      const src = nativeWallpaperData()
      if (!src) { notify('没有拿到图片', true); return }
      try {
        const { data: shrunk, img } = await shrinkImage(src, 1080)
        setWallpaper(shrunk)
        const t = themeFromImage(img)
        saveTheme(t)
        setTheme(t)
        notify('背景已应用，配色已按图片调整')
      } catch (e) {
        notify('处理图片失败：' + (e instanceof Error ? e.message : String(e)), true)
      }
    })
    const offResume = onNative('resume', () => {
      setLibs(listLibraries())
    })
    return () => { offWallpaper(); offResume() }
  }, [notify])

  /* ---- 搜索（防抖） ---- */
  const runSearch = useCallback((q: string, f: Filter, ix: LibraryIndex | null) => {
    if (!ix) return
    if (!q.trim()) {
      if (filterActive(f)) {
        setResults(browse(ix, f))
        setResultsTitle('分类浏览')
      } else {
        setResults(null)
        setResultsTitle('')
      }
      return
    }
    let hits = search(ix, q)
    if (filterActive(f)) hits = filterHits(ix, hits, f)
    setResults(hits)
    setResultsTitle('搜索「' + q.trim() + '」')
  }, [])

  useEffect(() => {
    const id = setTimeout(() => runSearch(query, filter, index), 160)
    return () => clearTimeout(id)
  }, [query, filter, index, runSearch])

  /* ---- 首页数据 ---- */
  const daily = useMemo(() => (index ? dailyPicks(index, dayCounter) : []), [index, dayCounter])
  const listPlaylists = useMemo(() => (index ? buildPlaylists(index) : []), [index])

  /* ---- 返回键 ---- */
  backRef.current = () => {
    const s = stateRef.current
    if (s.sheetOpen) { setSheetOpen(false); return }
    if (s.tab === 'settings' && s.settingsView !== 'menu') { setSettingsView('menu'); return }
    if (s.tab !== 'home') { setTab('home'); return }
    if (s.results !== null || s.query || filterActive(s.filter)) {
      setQuery(''); setFilter(emptyFilter()); setResults(null); return
    }
    bridge()?.exit()
  }
  useEffect(() => {
    window.__xunlvBack = () => backRef.current()
  }, [])
  const needBack = sheetOpen || (tab === 'settings' && settingsView !== 'menu') || tab !== 'home'
    || results !== null || !!query || filterActive(filter)
  useEffect(() => { bridge()?.backHandler?.(needBack) }, [needBack])

  /* ---- 库切换 ---- */
  const switchLib = async (id: string, name?: string) => {
    try {
      if (id === BUILTIN_ID) {
        const ix = await loadBuiltinIndex()
        setIndex(ix); setLibId(BUILTIN_ID); setLibName('内置库')
      } else {
        const base = index || await loadBuiltinIndex()
        const loaded = loadExternalLibrary(id, base)
        if (!loaded) { notify('音源库读取失败', true); return }
        setIndex(loaded.index); setLibId(id); setLibName(loaded.meta?.name || name || id)
      }
      localStorage.setItem('xunlv_lib', id)
      setQuery(''); setFilter(emptyFilter()); setResults(null)
      setSettingsView('menu'); setTab('home')
      setLibs(listLibraries())
    } catch (e) {
      notify('切换失败：' + (e instanceof Error ? e.message : String(e)), true)
    }
  }

  const handleDeleted = async (id: string) => {
    if (id === libId) await switchLib(BUILTIN_ID)
  }

  /* ---- 下载 ---- */
  const download = async (fileIdx: number) => {
    if (!index) return
    if (!hasNative()) { notify('浏览器版不支持下载', true); return }
    if (!isLoggedIn(readAuth())) notify('未登录，下载可能失败（可在设置里填凭证）', true)
    try {
      await startDownload(index, fileIdx)
      notify('已开始下载')
    } catch (e) {
      notify('下载失败：' + (e instanceof Error ? e.message : String(e)), true)
    }
  }

  /* ---- 背景图 ---- */
  const pickWallpaper = () => {
    if (hasNative()) { nativePickWallpaper(); return }
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.onchange = async () => {
      const file = input.files && input.files[0]
      if (!file) return
      try {
        const dataUrl = await readFileAsDataUrl(file)
        const { data, img } = await shrinkImage(dataUrl, 1080)
        setWallpaper(data)
        localStorage.setItem('xunlv_bg', data)
        const t = themeFromImage(img)
        saveTheme(t); setTheme(t)
        notify('背景已应用，配色已按图片调整')
      } catch (e) {
        notify('处理图片失败：' + (e instanceof Error ? e.message : String(e)), true)
      }
    }
    input.click()
  }
  const clearWallpaper = () => {
    if (hasNative()) nativeClearWallpaper()
    else localStorage.removeItem('xunlv_bg')
    setWallpaper('')
    notify('已清除背景')
  }

  const changeTheme = (t: Theme) => { saveTheme(t); setTheme(t) }

  /* ---- 翻页 ---- */
  const goTab = (t: Tab) => {
    setTab(t)
    if (t === 'settings') setSettingsView('menu')
  }
  const tabIndex = PAGES.indexOf(tab)

  const onTouchStart = (e: React.TouchEvent) => {
    const el = e.target as HTMLElement
    if (el && el.closest && el.closest('input,textarea,.xlv-tiles,.xlv-chiprow,.xlv-sheet,.xlv-tabs')) {
      drag.current.active = false
      return
    }
    drag.current = { active: true, x: e.touches[0].clientX, y: e.touches[0].clientY, axis: '', w: window.innerWidth || 360, last: 0 }
  }
  const paintPager = (dx: number) => {
    const el = pagerRef.current
    if (!el) return
    el.style.transition = 'none'
    el.style.transform = `translateX(calc(${-tabIndex * 100}vw + ${dx}px))`
  }
  const settlePager = (toIndex: number) => {
    const el = pagerRef.current
    if (!el) return
    el.style.transition = ''
    el.style.transform = `translateX(${-toIndex * 100}vw)`
  }
  const onDisposeDrag = () => {
    if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = 0 }
    drag.current.active = false
    settlePager(tabIndex)
  }
  const onTouchMove = (e: React.TouchEvent) => {
    const d = drag.current
    if (!d.active) return
    const dx = e.touches[0].clientX - d.x
    const dy = e.touches[0].clientY - d.y
    if (!d.axis) {
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.1) {
        d.axis = 'x'
      } else if (Math.abs(dy) > 8) {
        d.axis = 'y'
        d.active = false
      }
      return
    }
    if (d.axis === 'x') {
      let x = dx
      if ((tabIndex === 0 && x > 0) || (tabIndex === PAGES.length - 1 && x < 0)) x *= 0.25
      d.last = x
      // 直接写 DOM，不走 React state，避免每帧重渲染整个三页树
      if (!rafRef.current) {
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = 0
          paintPager(drag.current.last)
        })
      }
    }
  }
  const onTouchEnd = (e: React.TouchEvent) => {
    const d = drag.current
    if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = 0 }
    if (!d.active || d.axis !== 'x') {
      d.active = false
      settlePager(tabIndex)
      return
    }
    d.active = false
    const dx = e.changedTouches[0].clientX - d.x
    let n = tabIndex
    if (dx < -d.w * 0.2) n = tabIndex + 1
    else if (dx > d.w * 0.2) n = tabIndex - 1
    n = Math.max(0, Math.min(PAGES.length - 1, n))
    settlePager(n)
    if (n !== tabIndex) goTab(PAGES[n])
  }

  /* ---- 分类 ---- */
  const filterNames = useMemo(() => {
    const names: string[] = []
    for (const dim of ['fmt', 'spec', 'region', 'kind'] as const) {
      for (const v of filter[dim]) names.push(CAT_NAMES[dim][v] || String(v))
    }
    return names.join(' · ')
  }, [filter])

  if (bootState === 'loading') {
    return (
      <div className="xlv-splash">
        <div className="xlv-splashmark">寻律</div>
        <div className="xlv-splashmsg">{bootMsg}</div>
      </div>
    )
  }
  if (bootState === 'error') {
    return (
      <div className="xlv-splash">
        <div className="xlv-splashmark">寻律</div>
        <div className="xlv-splashmsg">{bootMsg}</div>
        <button className="xlv-btn primary" onClick={() => location.reload()}>重试</button>
      </div>
    )
  }
  if (!index) return null

  return (
    <div className="xlv-app">
      {wallpaper && <div className="xlv-bg" style={{ backgroundImage: `url("${wallpaper}")` }} />}
      {wallpaper && <div className="xlv-veil" />}

      <div
        ref={pagerRef}
        className="xlv-pager"
        style={{ transform: `translateX(${-tabIndex * 100}vw)` }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onDisposeDrag}
      >
        <SettingsScreen
          view={settingsView}
          onView={setSettingsView}
          index={index}
          libId={libId}
          libName={libName}
          libs={libs}
          onRefreshLibs={() => setLibs(listLibraries())}
          onSwitchLib={switchLib}
          onLibDeleted={handleDeleted}
          theme={theme}
          onTheme={changeTheme}
          onPickWallpaper={pickWallpaper}
          onClearWallpaper={clearWallpaper}
          notify={notify}
        />
        <HomeScreen
          index={index}
          query={query}
          onQuery={setQuery}
          results={results}
          resultsTitle={resultsTitle}
          filterActive={filterActive(filter)}
          filterNames={filterNames}
          onOpenFilter={() => setSheetOpen(true)}
          onClearFilter={() => { setFilter(emptyFilter()); runSearch(query, emptyFilter(), index) }}
          onOpenAI={() => goTab('ai')}
          onBack={() => { setQuery(''); setFilter(emptyFilter()); setResults(null) }}
          onOpenSettings={() => goTab('settings')}
          onSearchNow={() => runSearch(query, filter, index)}
          onDownload={download}
          onOpenList={(title, hits) => {
            setResults(hits)
            setResultsTitle(title)
          }}
          daily={daily}
          onBumpDaily={() => setDayCounter(1 + bumpDaily())}
          playlists={listPlaylists}
          loggedIn={isLoggedIn(readAuth())}
          notify={notify}
        />
        <AiScreen index={index} onDownload={download} notify={notify} />
      </div>

      <nav className="xlv-tabbar">
        <div data-glass-host className="xlv-tabs">
          <GlassLayer swell={false} pull={false} />
          {PAGES.map(p => (
            <button key={p} className={'xlv-tab' + (tab === p ? ' on' : '')} onClick={() => goTab(p)}>{TAB_LABEL[p]}</button>
          ))}
        </div>
      </nav>

      {sheetOpen && (
        <CategorySheet
          index={index}
          filter={filter}
          onChange={setFilter}
          onClose={() => setSheetOpen(false)}
          onApply={() => {
            setSheetOpen(false)
            runSearch(query, filter, index)
          }}
        />
      )}
      {toast && <div className={'xlv-toast' + (toast.err ? ' err' : '')}>{toast.msg}</div>}
    </div>
  )
}
