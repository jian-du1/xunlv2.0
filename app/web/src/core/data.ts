/* 寻律 2.0 — 索引数据与分类 */
import type { Dim, FileRec, Filter, Hit, LibraryIndex, RawIndex } from './types'

export const CAT_NAMES: Record<Dim, Record<number, string>> = {
  fmt: { 1: '单轨无损', 2: '整轨镜像', 3: '压缩音频', 4: '视频', 6: '其他' },
  spec: { 1: 'DSD', 2: 'Hi-Res', 3: 'CD', 0: '未知音质' },
  region: { 1: '华语', 2: '欧美', 3: '日本', 4: '韩国', 5: 'ACG', 6: '古典', 7: '爵士', 0: '其他地区' },
  kind: { 1: '专辑', 2: '单曲', 3: '演唱会', 4: '试音碟', 5: '合集精选', 6: '原声', 7: '其他' },
}
export const CAT_ORDER: Record<Dim, number[]> = {
  fmt: [1, 2, 4, 3, 6], spec: [1, 2, 3, 0],
  region: [1, 5, 2, 3, 4, 6, 7, 0], kind: [1, 5, 3, 6, 4, 2, 7],
}
export const CAT_LABELS: Record<Dim, string> = {
  fmt: '载体 / 格式', spec: '音质规格', region: '地区 / 语种', kind: '内容类型',
}
const DIMS: Dim[] = ['fmt', 'spec', 'region', 'kind']

export const SKIP_EXT = new Set(['jpg', 'png', 'txt', 'xml', 'cue', 'log', 'pdf', 'url'])

export const emptyFilter = (): Filter => ({ fmt: [], spec: [], region: [], kind: [] })
export const filterActive = (f: Filter): boolean =>
  (['fmt', 'spec', 'region', 'kind'] as Dim[]).some(k => f[k].length > 0)

export function decodeCat(cat: number): Record<Dim, number> {
  return { fmt: (cat >>> 10) & 15, spec: (cat >>> 7) & 7, region: (cat >>> 4) & 7, kind: cat & 15 }
}

export function passesFilter(cat: number, filter: Filter): boolean {
  const d = decodeCat(cat)
  return DIMS.every(k => filter[k].length === 0 || filter[k].includes(d[k]))
}

/* 同一份 raw 对象只重建一次派生数组（按对象身份缓存，避免不同库误命中） */
let indexCache = new WeakMap<RawIndex, LibraryIndex>()

export function clearIndexCache(): void {
  indexCache = new WeakMap<RawIndex, LibraryIndex>()
}

export function buildIndex(raw: RawIndex): LibraryIndex {
  const cached = indexCache.get(raw)
  if (cached) return cached
  const dirs = raw.dirs || []
  const files = raw.files || []
  const tracks = raw.tracks || []
  const dirPath: string[] = new Array(dirs.length)
  for (let i = 0; i < dirs.length; i++) {
    const parts: string[] = []
    let cur = i, guard = 0
    while (cur >= 0 && guard++ < 64) {
      parts.unshift(dirs[cur][0])
      cur = dirs[cur][2]
    }
    dirPath[i] = '/' + parts.join('/')
  }
  const dirCount: number[] = new Array(dirs.length).fill(0)
  for (const f of files) dirCount[f[1]] = (dirCount[f[1]] || 0) + 1
  const catCount: Record<Dim, Record<string, number>> = { fmt: {}, spec: {}, region: {}, kind: {} }
  for (const f of files) {
    if (SKIP_EXT.has(f[3])) continue
    const d = decodeCat(f[5] || 0)
    for (const k of DIMS) catCount[k][String(d[k])] = (catCount[k][String(d[k])] || 0) + 1
  }
  const built: LibraryIndex = {
    dirs, files, tracks,
    pinyin: raw.pinyin || {}, t2s: raw.t2s || {},
    dirPath, dirCount, catCount,
  }
  indexCache.set(raw, built)
  return built
}

/** 分类浏览：只按分类列文件，同专辑相邻，最多 limit 条 */
export function browse(index: LibraryIndex, filter: Filter, limit = 300): Hit[] {
  if (!filterActive(filter)) return []
  const out: number[] = []
  for (let i = 0; i < index.files.length; i++) {
    const f = index.files[i]
    if (SKIP_EXT.has(f[3])) continue
    if (passesFilter(f[5] || 0, filter)) out.push(i)
  }
  out.sort((a, b) => {
    const fa = index.files[a], fb = index.files[b]
    return fa[1] - fb[1] || fa[0].localeCompare(fb[0])
  })
  return out.slice(0, limit).map(i => ({ kind: 'file' as const, index: i }))
}

export function filterHits(index: LibraryIndex, hits: Hit[], filter: Filter): Hit[] {
  if (!filterActive(filter)) return hits
  return hits.filter(h => h.kind !== 'file' || passesFilter(index.files[h.index][5] || 0, filter))
}

/* ---------- 展示辅助 ---------- */
export function fmtSize(n: number): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let v = +n || 0, i = 0
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++ }
  return (i ? v.toFixed(1) : Math.round(v)) + units[i]
}

export function hue(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360
  return h
}

export function coverGradient(s: string): string {
  const h = hue(s)
  return `linear-gradient(135deg,hsl(${h},52%,40%),hsl(${(h + 45) % 360},58%,20%))`
}

export function shortName(s: string): string {
  let t = (s || '').replace(/\.[a-z0-9]{2,5}$/i, '')
  t = t.replace(/\[[^\]]*\]|【[^】]*】|\([^\)]*\)/g, ' ')
  t = t.replace(/^[\s.\-–—_\d]+/, '').trim()
  t = t.replace(/^[^\w\u4e00-\u9fa5]+|[^\w\u4e00-\u9fa5\s]+$/g, '').trim()
  return (t.length > 26 ? t.slice(0, 26) : t) || '专辑'
}

export function albumOf(index: LibraryIndex, fi: number): string {
  const f = index.files[fi]
  return shortName((index.dirs[f[1]] || [''])[0] || f[0])
}

export function coverTextOf(index: LibraryIndex, fi: number): string {
  const f = index.files[fi]
  let d = (index.dirs[f[1]] || [''])[0] || f[0]
  d = d.replace(/\.[a-z0-9]{2,5}$/i, '')
  const parts = d.split(/\s*[-–—]\s*/)
  const t = shortName(parts.length > 1 && parts[0].length >= 1 ? parts[0] : d)
  return t.length > 10 ? t.slice(0, 10) : t
}

/** 文件是否需要显示 */
export function isAudioLike(f: FileRec): boolean {
  return !SKIP_EXT.has(f[3])
}
