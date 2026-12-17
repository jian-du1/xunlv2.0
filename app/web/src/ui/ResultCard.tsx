import { memo, useMemo, useState } from 'react'
import { fmtSize } from '../core/data'
import { GlassButton, GlassDiv } from './Glass'
import { GlassActionButton } from '../components/liquid-glass'
import type { DownloadFn, Hit, LibraryIndex } from '../core/types'

function DownloadArrow() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 4v15" />
      <path d="m5 12 7 7 7-7" />
    </svg>
  )
}

async function performDownload(onDownload: DownloadFn, fileIdx: number) {
  if (!(await onDownload(fileIdx))) throw new Error('下载未能启动')
}

function copy(text: string, notify: (msg: string, err?: boolean) => void) {
  navigator.clipboard.writeText(text).then(
    () => notify('已复制'),
    () => notify('复制失败', true),
  )
}

const DIR_PAGE = 60

function ResultCardInner({ index, hit, why, onDownload, notify }: {
  index: LibraryIndex
  hit: Hit
  why?: string
  onDownload: DownloadFn
  notify: (msg: string, err?: boolean) => void
}) {
  const [dirOpen, setDirOpen] = useState(false)
  const [dirShown, setDirShown] = useState(DIR_PAGE)

  const dirFiles = useMemo(() => {
    if (!dirOpen || hit.kind !== 'dir') return []
    const out: number[] = []
    for (let i = 0; i < index.files.length && out.length < 300; i++) {
      if (index.files[i][1] === hit.index) out.push(i)
    }
    return out
  }, [dirOpen, hit, index])

  if (hit.kind === 'track') {
    const t = index.tracks[hit.index]
    const iso = index.files[t[1]]
    const dur = t[3] ? ` · ${Math.floor(t[3] / 60)}:${String(t[3] % 60).padStart(2, '0')}` : ''
    return (
      <GlassDiv className="xlv-card">
        <div className="xlv-name">{t[0]}</div>
        <div className="xlv-meta">
          <span className="xlv-tag">第 {t[2]} 轨{dur}</span>
          <span>在整轨镜像里</span>
        </div>
        <div className="xlv-actions">
          <GlassActionButton
            size="lg" material="tinted" className="xlv-download-button" icon={<DownloadArrow />}
            pendingLabel="正在下载" successLabel="已开始" errorLabel="重试"
            resetAfter={1800}
            onAction={() => performDownload(onDownload, t[1])}
          >下载整轨</GlassActionButton>
          <GlassButton className="xlv-btn" onClick={() => copy(t[0] + ' ｜ 第 ' + t[2] + ' 轨 ｜ ' + (iso ? iso[0] : ''), notify)}>复制曲目信息</GlassButton>
        </div>
        <div className="xlv-folder">{iso ? iso[0] : ''} · {iso ? index.dirPath[iso[1]] : ''}</div>
      </GlassDiv>
    )
  }

  if (hit.kind === 'file') {
    const f = index.files[hit.index]
    const isIso = (f[3] || '') === 'iso'
    return (
      <GlassDiv className="xlv-card">
        <div className="xlv-name">{f[0]}</div>
        <div className="xlv-meta">
          <span className="xlv-tag">{(f[3] || '?').toUpperCase()}</span>
          {isIso && <span className="xlv-tag warn">整轨镜像</span>}
          <span>{fmtSize(f[2])}</span>
        </div>
        {why !== undefined && <div className="xlv-why">{why}</div>}
        <div className="xlv-actions">
          <GlassActionButton
            size="lg" material="tinted" className="xlv-download-button" icon={<DownloadArrow />}
            pendingLabel="正在下载" successLabel="已开始" errorLabel="重试"
            resetAfter={1800}
            onAction={() => performDownload(onDownload, hit.index)}
          >下载</GlassActionButton>
        </div>
        <div className="xlv-folder">{index.dirPath[f[1]]}</div>
      </GlassDiv>
    )
  }

  const dir = index.dirs[hit.index]
  return (
    <GlassDiv className="xlv-card">
      <div className="xlv-name">{dir[0]}</div>
      <div className="xlv-meta">
        <span className="xlv-tag warn">目录</span>
        <span>{index.dirCount[hit.index]} 个文件</span>
      </div>
      <div className="xlv-actions">
        <GlassButton className="xlv-btn primary" onClick={() => setDirOpen(v => !v)}>{dirOpen ? '收起曲目' : '看曲目'}</GlassButton>
      </div>
      <div className="xlv-folder">{index.dirPath[hit.index]}</div>
      {dirOpen && (
        <div className="xlv-sub">
          {dirFiles.length === 0 && <div className="xlv-hint">目录为空</div>}
          {dirFiles.slice(0, dirShown).map(i => {
            const f = index.files[i]
            return (
              <div className="xlv-subrow" key={i}>
                <span className="xlv-subname">{f[0]}</span>
                <span className="xlv-submeta">{(f[3] || '').toUpperCase()} {fmtSize(f[2])}</span>
                <GlassActionButton
                  size="sm" material="tinted" className="xlv-download-button xlv-dl-sm" icon={<DownloadArrow />}
                  pendingLabel="正在下载" successLabel="已开始" errorLabel="重试"
                  resetAfter={1800}
                  onAction={() => performDownload(onDownload, i)}
                >下载</GlassActionButton>
              </div>
            )
          })}
          {dirFiles.length > dirShown && (
            <button className="xlv-btn xlv-more" onClick={() => setDirShown(n => n + DIR_PAGE)}>
              显示更多（还有 {dirFiles.length - dirShown} 条）
            </button>
          )}
        </div>
      )}
    </GlassDiv>
  )
}

export const ResultCard = memo(ResultCardInner)
