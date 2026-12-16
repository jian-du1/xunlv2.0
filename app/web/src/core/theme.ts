/* 寻律 2.0 — 主题色：解析、应用、从图片取色 */
import type { Theme } from './types'

export const THEME_KEY = 'xunlv_theme'

export const DEFAULT_THEME: Theme = { acc: '#5aa9ff', bg: '#080b10', card: '#131a22', fg: '#e9eff6' }

export const THEME_PRESETS: { id: string; label: string; theme: Theme }[] = [
  { id: 'blue', label: '经典蓝', theme: { acc: '#5aa9ff', bg: '#080b10', card: '#131a22', fg: '#e9eff6' } },
  { id: 'gold', label: '暖金', theme: { acc: '#e6b566', bg: '#0b0905', card: '#1a150c', fg: '#f2e7d2' } },
  { id: 'green', label: '墨绿', theme: { acc: '#4ec9a0', bg: '#060d0a', card: '#11211a', fg: '#e4f2ea' } },
  { id: 'purple', label: '紫夜', theme: { acc: '#b18cff', bg: '#0a0812', card: '#171226', fg: '#ece5ff' } },
  { id: 'red', label: '朱砂', theme: { acc: '#ff6b6b', bg: '#0d0707', card: '#1d1113', fg: '#f5e6e6' } },
  { id: 'teal', label: '青瓷', theme: { acc: '#5fd4d0', bg: '#061012', card: '#0f1e22', fg: '#e2f4f4' } },
]

export function parseColor(v: string): string | null {
  v = String(v || '').trim()
  let m = v.match(/^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)
  if (m) {
    let h = m[1]
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]
    return '#' + h.toLowerCase()
  }
  m = v.match(/^rgba?\(\s*(\d{1,3})\s*[,，\s]\s*(\d{1,3})\s*[,，\s]\s*(\d{1,3})/i)
    || v.match(/^(\d{1,3})\s*[,，\s]\s*(\d{1,3})\s*[,，\s]\s*(\d{1,3})$/)
  if (m) {
    let out = '#'
    for (let i = 1; i <= 3; i++) {
      const n = Math.max(0, Math.min(255, parseInt(m[i], 10)))
      out += ('0' + n.toString(16)).slice(-2)
    }
    return out
  }
  return null
}

export function rgbOf(hex: string): [number, number, number] {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]
}

export function wash(a: string, b: string, t: number): string {
  const A = rgbOf(a), B = rgbOf(b)
  let out = '#'
  for (let i = 0; i < 3; i++) {
    const v = Math.max(0, Math.min(255, Math.round(A[i] + (B[i] - A[i]) * t)))
    out += ('0' + v.toString(16)).slice(-2)
  }
  return out
}

function toHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b)
  const l = (mx + mn) / 2
  if (mx === mn) return [0, 0, l]
  const d = mx - mn
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn)
  let h = 0
  if (mx === r) h = (g - b) / d + (g < b ? 6 : 0)
  else if (mx === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  return [h / 6, s, l]
}

function fromHsl(h: number, s: number, l: number): string {
  const k = (n: number) => (n + h * 12) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  const c = (x: number) => ('0' + Math.round(x * 255).toString(16)).slice(-2)
  return '#' + c(f(0)) + c(f(8)) + c(f(4))
}

export function themeFromImage(img: HTMLImageElement): Theme {
  const canvas = document.createElement('canvas')
  canvas.width = 48; canvas.height = 48
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(img, 0, 0, 48, 48)
  const data = ctx.getImageData(0, 0, 48, 48).data
  const buckets = new Map<string, { w: number; r: number; g: number; b: number; s: number }>()
  let counted = 0
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue
    const r = data[i], g = data[i + 1], b = data[i + 2]
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b)
    const light = (mx + mn) / 510
    if (light < 0.06 || light > 0.94) continue
    const sat = mx === 0 ? 0 : (mx - mn) / mx
    counted++
    const key = (r >> 4) + ',' + (g >> 4) + ',' + (b >> 4)
    const weight = 1 + sat * 3
    let bin = buckets.get(key)
    if (!bin) { bin = { w: 0, r: 0, g: 0, b: 0, s: 0 }; buckets.set(key, bin) }
    bin.w += weight; bin.r += r * weight; bin.g += g * weight; bin.b += b * weight; bin.s += sat * weight
  }
  if (!counted) return { ...DEFAULT_THEME }
  let best: { w: number; r: number; g: number; b: number; s: number } | null = null
  for (const bin of buckets.values()) if (!best || bin.w > best.w) best = bin
  const b0 = best!
  const rgb: [number, number, number] = [b0.r / b0.w, b0.g / b0.w, b0.b / b0.w]
  const hex = '#' + rgb.map(v => ('0' + Math.round(v).toString(16)).slice(-2)).join('')
  const [h, s, l] = toHsl(rgb[0], rgb[1], rgb[2])
  const bg = wash(hex, '#05070a', 0.86)
  const card = wash(bg, hex, 0.2)
  const fg = wash(hex, '#ffffff', 0.93)
  const acc = fromHsl(h, Math.min(0.85, Math.max(0.42, s)), Math.min(0.68, Math.max(0.55, l + 0.1)))
  return { acc, bg, card, fg }
}

export function loadTheme(): Theme {
  try {
    const j = JSON.parse(localStorage.getItem(THEME_KEY) || 'null')
    if (j && j.acc && j.bg && j.card && j.fg) return j
  } catch { /* ignore */ }
  return { ...DEFAULT_THEME }
}

export function saveTheme(t: Theme): void {
  localStorage.setItem(THEME_KEY, JSON.stringify(t))
}

export function applyTheme(t: Theme): void {
  const bg = parseColor(t.bg) || DEFAULT_THEME.bg
  const card = parseColor(t.card) || DEFAULT_THEME.card
  const fg = parseColor(t.fg) || DEFAULT_THEME.fg
  const acc = parseColor(t.acc) || DEFAULT_THEME.acc
  const dim = wash(fg, bg, 0.5)
  const line = wash(bg, fg, 0.14)
  const vars: Record<string, string> = {
    '--xlv-bg': bg, '--xlv-fg': fg, '--xlv-card': card, '--xlv-acc': acc,
    '--xlv-dim': dim, '--xlv-line': line, '--xlv-glow': wash(bg, acc, 0.18),
    '--xlv-chip-bg': wash(card, bg, 0.4), '--xlv-chip-on': wash(card, acc, 0.32),
    '--xlv-ink': wash(acc, '#ffffff', 0.72), '--xlv-input': wash(card, bg, 0.5),
    '--background': bg, '--foreground': fg, '--card': card, '--brand': acc, '--ring': acc,
    '--muted-foreground': dim, '--surface': card, '--stage': card, '--border': line,
    '--glass-surface': card, '--popover': card, '--card-foreground': fg,
  }
  const root = document.documentElement.style
  for (const k in vars) root.setProperty(k, vars[k])
  document.body.style.backgroundColor = bg
}
