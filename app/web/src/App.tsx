import { useState } from 'react'
import { GlassButton, GlassCard, GlassTabs } from './components/liquid-glass'

type TabValue = 'settings' | 'home' | 'ai'

const TABS = [
  { value: 'settings', label: '设置' },
  { value: 'home', label: '首页' },
  { value: 'ai', label: 'AI' },
] as const

function readData() {
  const g = (window as unknown as { __XLV__?: { data?: { d?: unknown[]; f?: unknown[]; t?: unknown[] } } }).__XLV__
  return g && g.data ? g.data : { d: [], f: [], t: [] }
}

export default function App() {
  const [tab, setTab] = useState<TabValue>('home')
  const [count] = useState(() => (readData().f || []).length)

  return (
    <div className="xunlv-app">
      <header className="xunlv-top">
        <h1 className="xunlv-brand">寻律 <small>XunLv 2.0</small></h1>
        <span className="xunlv-dim">{count.toLocaleString()} 首 · React + WebGL2 液态玻璃</span>
      </header>

      <main className="xunlv-main">
        <GlassCard className="xunlv-hero">
          <h1>液态玻璃试验场</h1>
          <p>
            这是寻律 2.0 的重写试验：用 React 19 + Tailwind v4 + Liquid Glass 组件，
            真 WebGL2 折射玻璃来还原界面。
          </p>
          <div className="xunlv-actions">
            <GlassButton material="tinted" className="bg-sky-500 text-white">
              开始使用
            </GlassButton>
            <GlassButton>随机推荐</GlassButton>
          </div>
        </GlassCard>
      </main>

      <nav className="xunlv-dock">
        <GlassTabs
          aria-label="主导航"
          options={TABS}
          value={tab}
          onValueChange={(v) => setTab(v as TabValue)}
          size="lg"
        />
      </nav>
    </div>
  )
}
