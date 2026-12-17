import { memo, useState } from 'react'
import {
  buildPrompt, candidateFiles, parsePicks, QUICK_PROMPTS, randomPrompt, readAiConfig,
  requestAi, resolvePicks,
} from '../core/ai'
import type { LibraryIndex } from '../core/types'
import { ResultCard } from '../ui/ResultCard'
import { GlassButton, GlassDiv } from '../ui/Glass'

function AiScreenInner({ index, onDownload, notify }: {
  index: LibraryIndex | null
  onDownload: (fileIdx: number) => void
  notify: (msg: string, err?: boolean) => void
}) {
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [stat, setStat] = useState('')
  const [items, setItems] = useState<{ file: number; why: string }[]>([])

  const run = async (override?: string) => {
    const query = (override !== undefined ? override : q).trim()
    if (!query) { notify('先写一句想听什么', true); return }
    if (!index) return
    const cfg = readAiConfig()
    if (!cfg.key) { setStat('还没填 API Key，去「设置 → AI 配置」里填'); return }
    const cands = candidateFiles(index, query)
    if (!cands.length) { notify('候选为空', true); return }
    setBusy(true)
    setStat(`已筛出 ${cands.length} 条候选，模型挑选中…`)
    try {
      const text = await requestAi(cfg, buildPrompt(index, query, cands), Math.floor(Math.random() * 1000000))
      const picks = parsePicks(text)
      const out = resolvePicks(picks, cands)
      if (!out.length) throw new Error('模型没给出有效编号')
      setItems(out)
      setQ('')
      setStat(`挑出 ${out.length} 条`)
      notify(`AI 挑了 ${out.length} 条`)
    } catch (e) {
      setStat('失败：' + (e instanceof Error ? e.message : String(e)))
    } finally {
      setBusy(false)
    }
  }

  const pickRandom = () => {
    const text = randomPrompt()
    setQ(text)
    void run(text)
  }

  return (
    <section className="xlv-view">
      <div className="xlv-pagehead">
        <h2>AI 推荐</h2><span>描述此刻想听什么</span>
      </div>
      <div className="xlv-scroll">
        <div className="xlv-hero">
          <div className="xlv-hero-title">今天想听点什么？</div>
          <div className="xlv-hero-sub">一句话描述心情、场景或风格，AI 从你库里挑出真实存在的唱片，点一下就能下载。首次使用请到「设置 → AI 配置」填好 API Key。</div>
        </div>
        <GlassDiv className="xlv-ta">
          <textarea
            className="xlv-textarea" value={q} onChange={e => setQ(e.target.value)}
            placeholder="例如：晚上想听点安静的，华语女声，最好人声发烧的"
          />
        </GlassDiv>
        <div className="xlv-row2">
          <GlassButton real className="xlv-btn primary wide" disabled={busy} onClick={() => run()}>✨ 开始推荐</GlassButton>
          <GlassButton real className="xlv-btn wide" disabled={busy} onClick={pickRandom}>🎲 随机推荐</GlassButton>
        </div>
        {stat && <div className="xlv-aimsg">{stat}</div>}
        <div className="xlv-section">试试这些<span>点一下填入输入框</span></div>
        <div className="xlv-chiprow wrap">
          {QUICK_PROMPTS.map(text => (
            <GlassButton key={text} className="xlv-chip" onClick={() => setQ(text)}>{text}</GlassButton>
          ))}
        </div>
        <div className="xlv-ailist">
          {items.map((it, i) => (
            <ResultCard key={it.file + ':' + i} index={index!} hit={{ kind: 'file', index: it.file }} why={it.why} onDownload={onDownload} notify={notify} />
          ))}
        </div>
      </div>
    </section>
  )
}

export const AiScreen = memo(AiScreenInner)
