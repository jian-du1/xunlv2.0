import { fmtSize, albumOf, coverTextOf, coverGradient, shortName } from '../core/data'
import type { Playlist } from '../core/home'
import type { Hit, LibraryIndex } from '../core/types'
import { GlassButton, GlassDiv } from '../ui/Glass'
import { ResultCard } from '../ui/ResultCard'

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
  onDownload: (fileIdx: number) => void
  onOpenList: (title: string, hits: Hit[]) => void
  daily: Hit[]
  onBumpDaily: () => void
  playlists: Playlist[]
  loggedIn: boolean
  notify: (msg: string, err?: boolean) => void
}

export function HomeScreen(p: HomeProps) {
  const ix = p.index
  return (
    <section className="xlv-view">
      <header className="xlv-top">
        <h1 className="xlv-brand">寻律 <small>{ix.files.length.toLocaleString()} 首 · {ix.dirs.length.toLocaleString()} 专辑</small></h1>
        <div className="xlv-searchrow">
          {p.results !== null && <GlassButton real className="xlv-round" onClick={p.onBack} aria-label="返回">‹</GlassButton>}
          <GlassDiv real className="xlv-search">
            <input
              type="search" value={p.query} placeholder="歌名 / 歌手 / 专辑（可拼音）" autoComplete="off" enterKeyHint="search"
              onChange={e => p.onQuery(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') p.onSearchNow() }}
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

      <main className="xlv-scroll">
        {p.results === null ? (
          <>
            <div className="xlv-section">每日推荐<span>每天换一批 · DSD 专辑</span>
              <GlassButton className="xlv-btn small" onClick={p.onBumpDaily}>↻ 换一批</GlassButton>
            </div>
            <div className="xlv-tiles">
              {p.daily.map(h => {
                const f = ix.files[h.index]
                const ct = coverTextOf(ix, h.index)
                return (
                  <GlassButton className="xlv-tile" key={h.index} onClick={() => p.onOpenList(albumOf(ix, h.index), [h])}>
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
                <GlassButton className="xlv-listtile" key={pl.id} onClick={() => p.onOpenList(pl.title, pl.hits)}>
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
            <div className="xlv-resulthead">{p.resultsTitle} · {p.results.length} 条</div>
            {p.results.length === 0 && <div className="xlv-hint">没找到，换个词试试（可拼音）</div>}
            {p.results.map((h, i) => (
              <ResultCard key={h.kind + ':' + h.index + ':' + i} index={ix} hit={h} onDownload={p.onDownload} notify={p.notify} />
            ))}
          </>
        )}
      </main>
    </section>
  )
}
