import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { fmtSize, albumOf, coverTextOf, coverGradient, shortName } from '../core/data'
import type { Playlist } from '../core/home'
import type { DownloadFn, Hit, LibraryIndex } from '../core/types'
import { GlassButton, GlassDiv } from '../ui/Glass'
import { ResultCard } from '../ui/ResultCard'

/** 结果列表每页渲染的卡片数：先渲染一页，滚到底再追加，避免一次挂 80~300 张卡片 */
const PAGE_SIZE = 60

export interface HomeProps {
  index: LibraryIndex
  query: string
  onQuery: (v: string) => void
  results: Hit[] | null
  resultsTitle: string
  filterActive: boolean
  filterNames: string
  onOpenFilter: () => void
  onClearFilter: () => void
  onOpenAI: () => void
  onBack: () => void
  onOpenSettings: () => void
  onSearchNow: () => void
  onDownload: DownloadFn
  onOpenList: (title: string, hits: Hit[]) => void
  daily: Hit[]
  onBumpDaily: () => void
  playlists: Playlist[]
  loggedIn: boolean
  notify: (msg: string, err?: boolean) => void
}

function HomeScreenInner(p: HomeProps) {
  const ix = p.index
  const list = p.results
  // 分页状态绑定当前列表对象：列表一变立刻按第一页派生，避免旧页数残留一帧
  const [page, setPage] = useState<{ list: Hit[] | null; shown: number }>({ list: null, shown: PAGE_SIZE })
  const shown = page.list === list ? page.shown : PAGE_SIZE
  const loadMore = useCallback(() => {
    if (!list) return
    setPage(p => {
      const cur = p.list === list ? p.shown : PAGE_SIZE
      return { list, shown: Math.min(list.length, cur + PAGE_SIZE) }
    })
  }, [list])
  const scrollRef = useRef<HTMLElement>(null)
  const moreRef = useRef<HTMLButtonElement>(null)
  const viewRef = useRef<HTMLElement>(null)
  const expandFromRef = useRef<DOMRect | null>(null)
  /** 点开主页卡片（每日推荐/精选歌单）时记录卡片位置，新结果页从卡片矩形向四周展开铺满屏幕 */
  const openFrom = (e: React.MouseEvent, title: string, hits: Hit[]) => {
    expandFromRef.current = (e.currentTarget as HTMLElement).getBoundingClientRect()
    p.onOpenList(title, hits)
  }

  useLayoutEffect(() => {
    const from = expandFromRef.current
    if (!from || !list) return
    expandFromRef.current = null
    const el = viewRef.current
    if (!el || typeof el.animate !== 'function') return
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const box = el.getBoundingClientRect()
    const top = Math.max(0, from.top - box.top)
    const left = Math.max(0, from.left - box.left)
    const right = Math.max(0, box.right - from.right)
    const bottom = Math.max(0, box.bottom - from.bottom)
    // 从卡片矩形向四周展开成矩形铺满屏幕，带弹簧式过冲/回弹（Q弹）与轻微玻璃高光
    const anim = el.animate(
      [
        {
          clipPath: `inset(${top}px ${right}px ${bottom}px ${left}px round 28px)`,
          opacity: 0.88, transform: 'scale(.94)',
          filter: 'brightness(1.12) blur(1px)',
        },
        {
          offset: 0.4,
          clipPath: 'inset(0px 0px 0px 0px round 16px)',
          opacity: 1, transform: 'scale(1.06)',
          filter: 'brightness(1.05) blur(0px)',
        },
        {
          offset: 0.62,
          clipPath: 'inset(0px 0px 0px 0px round 0px)',
          transform: 'scale(.97)',
        },
        { offset: 0.82, transform: 'scale(1.025)' },
        {
          offset: 1,
          clipPath: 'inset(0px 0px 0px 0px round 0px)',
          opacity: 1, transform: 'scale(1)',
          filter: 'none',
        },
      ],
      { duration: 720, easing: 'cubic-bezier(.2,1.5,.4,1)' },
    )
    return () => { anim.cancel() }
  }, [list])

  // 新的结果集（搜索/分类/打开歌单）到来时回到顶部并从第一页重新开始
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0
    setPage(p => (p.list === list ? p : { list, shown: PAGE_SIZE }))
  }, [list])

  // 滚动到哨兵附近自动加载下一页，覆盖滚动容器与视口两种根
  useEffect(() => {
    if (!list || list.length <= shown) return
    const el = moreRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) loadMore()
    }, { rootMargin: '360px' })
    io.observe(el)
    return () => io.disconnect()
  }, [list, shown, loadMore])

  const visible = list ? list.slice(0, shown) : []
  const remaining = list ? list.length - visible.length : 0

  return (
    <section className="xlv-view" ref={viewRef}>
      <header className="xlv-top">
        <h1 className="xlv-brand">寻律 <small>{ix.files.length.toLocaleString()} 首 · {ix.dirs.length.toLocaleString()} 专辑</small></h1>
        <div className="xlv-searchrow">
          {p.results !== null && <GlassButton real className="xlv-round" onClick={p.onBack} aria-label="返回">‹</GlassButton>}
          <GlassDiv real className="xlv-search">
            <input
              type="search" value={p.query} placeholder="歌名 / 歌手 / 专辑（可拼音）" autoComplete="off" enterKeyHint="search"
              onChange={e => p.onQuery(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  expandFromRef.current = e.currentTarget.getBoundingClientRect()
                  p.onSearchNow()
                }
              }}
            />
          </GlassDiv>
          <GlassButton real className="xlv-round" onClick={p.onOpenSettings} aria-label="设置">⚙</GlassButton>
        </div>
        <div className="xlv-statline">
          <span><i className={'xlv-dot' + (p.loggedIn ? ' on' : '')} />{p.loggedIn ? '已登录，可直接下载' : '未登录（下载前需填凭证）'}</span>
          <span>点卡片看路径</span>
        </div>
        <div className="xlv-chiprow">
          <GlassButton real className={'xlv-chip' + (p.filterActive ? ' on' : '')} onClick={p.onOpenFilter}>☰ 分类</GlassButton>
          {p.filterNames && <span className="xlv-filternow">{p.filterNames}</span>}
          {p.filterActive && <GlassButton real className="xlv-chip" onClick={p.onClearFilter}>清除</GlassButton>}
          <GlassButton real className="xlv-chip" onClick={p.onOpenAI}>✨ AI 推荐</GlassButton>
        </div>
      </header>

      <main className="xlv-scroll" ref={scrollRef}>
        {list === null ? (
          <>
            <div className="xlv-section">每日推荐<span>每天换一批 · DSD 专辑</span>
              <GlassButton className="xlv-btn small" onClick={p.onBumpDaily}>↻ 换一批</GlassButton>
            </div>
            <div className="xlv-tiles">
              {p.daily.map(h => {
                const f = ix.files[h.index]
                const ct = coverTextOf(ix, h.index)
                return (
                  <GlassButton className="xlv-tile" key={h.index} onClick={(e) => openFrom(e, albumOf(ix, h.index), [h])}>
                    <span className="xlv-cover" style={{ background: coverGradient(ct) }}>{ct}</span>
                    <span className="xlv-tiletitle">{albumOf(ix, h.index)}</span>
                    <span className="xlv-tilesub">{fmtSize(f[2])} · {(f[3] || '').toUpperCase()}</span>
                  </GlassButton>
                )
              })}
            </div>

            <div className="xlv-section">精选歌单<span>按类型聚合</span></div>
            <div className="xlv-grid">
              {p.playlists.map(pl => (
                <GlassButton className="xlv-listtile" key={pl.id} onClick={(e) => openFrom(e, pl.title, pl.hits)}>
                  <span className="xlv-cover small" style={{ background: coverGradient(pl.cover) }}>{shortName(pl.cover).slice(0, 4)}</span>
                  <span className="xlv-listmeta">
                    <b>{pl.title}</b>
                    <em>{pl.sub} · {pl.hits.length} 项</em>
                  </span>
                </GlassButton>
              ))}
              {p.playlists.length === 0 && <div className="xlv-hint">这个库还没有分类数据，先用搜索或分类。</div>}
            </div>
          </>
        ) : (
          <>
            <div className="xlv-resulthead">{p.resultsTitle} · {list.length} 条</div>
            {list.length === 0 && <div className="xlv-hint">没找到，换个词试试（可拼音）</div>}
            {visible.map((h, i) => (
              <ResultCard key={h.kind + ':' + h.index + ':' + i} index={ix} hit={h} onDownload={p.onDownload} notify={p.notify} />
            ))}
            {remaining > 0 && (
              <button ref={moreRef} className="xlv-btn xlv-more" onClick={loadMore}>
                显示更多（还有 {remaining} 条）
              </button>
            )}
          </>
        )}
      </main>
    </section>
  )
}

export const HomeScreen = memo(HomeScreenInner)
