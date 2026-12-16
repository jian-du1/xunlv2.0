import { CAT_LABELS, CAT_NAMES, CAT_ORDER, emptyFilter } from '../core/data'
import type { Dim, Filter, LibraryIndex } from '../core/types'
import { FlatGlass, GlassDiv } from './Glass'

const DIMS: Dim[] = ['fmt', 'spec', 'region', 'kind']

export function CategorySheet({ index, filter, onChange, onApply, onClose }: {
  index: LibraryIndex
  filter: Filter
  onChange: (f: Filter) => void
  onApply: () => void
  onClose: () => void
}) {
  const counts = index.catCount

  const toggle = (dim: Dim, value: number) => {
    const cur = filter[dim]
    const next = cur.includes(value) ? cur.filter(v => v !== value) : cur.concat(value)
    onChange({ ...filter, [dim]: next })
  }

  return (
    <div className="xlv-sheetwrap" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <GlassDiv className="xlv-sheet" glass={{ tint: 0.28, blur: 14 }}>
        <FlatGlass.Provider value={true}>
          <div className="xlv-sheettitle">分类浏览</div>
          <div className="xlv-hint">多选叠加，例如「DSD + 华语 + 演唱会」。选完点应用。</div>
          <div className="xlv-catgrid">
            {DIMS.map(dim => (
              <div key={dim}>
                <div className="xlv-catlabel">{CAT_LABELS[dim]}</div>
                <div className="xlv-chiprow wrap">
                  {CAT_ORDER[dim].map(v => {
                    const n = counts[dim][String(v)] || 0
                    if (!n) return null
                    const on = filter[dim].includes(v)
                    return (
                      <button key={v} className={'xlv-chip' + (on ? ' on' : '')} onClick={() => toggle(dim, v)}>
                        {CAT_NAMES[dim][v] || v} {n}
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
          <div className="xlv-row2">
            <button className="xlv-btn primary" style={{ flex: 2 }} onClick={onApply}>应用</button>
            <button className="xlv-btn" onClick={() => onChange(emptyFilter())}>重置</button>
            <button className="xlv-btn" onClick={onClose}>关闭</button>
          </div>
        </FlatGlass.Provider>
      </GlassDiv>
    </div>
  )
}
