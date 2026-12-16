/* 寻律 2.0 — 首页：每日推荐、精选歌单 */
import { decodeCat, SKIP_EXT } from './data'
import type { Dim, Hit, LibraryIndex } from './types'

export interface Playlist { id: string; title: string; sub: string; cover: string; hits: Hit[] }

interface PlaylistDef {
  id: string
  title: string
  sub: string
  test: (index: LibraryIndex, fi: number, d: Record<Dim, number>) => boolean
}

const DEFS: PlaylistDef[] = [
  {
    id: 'cn-classic', title: '华语经典 SACD', sub: '港台发烧人声',
    test: (_ix, _fi, d) => d.region === 1 && d.fmt === 2,
  },
  {
    id: 'dsd512', title: 'DSD512 极致规格', sub: '8 倍以上采样',
    test: (ix, fi) => /512|1024/.test(ix.files[fi][0]),
  },
  {
    id: 'live', title: '现场 Live', sub: '演唱会实况',
    test: (_ix, _fi, d) => d.kind === 3,
  },
  {
    id: 'acg', title: 'ACG 二次元', sub: '日系与同人',
    test: (_ix, _fi, d) => d.region === 5,
  },
  {
    id: 'classic-label', title: '古典厂牌', sub: '2L / Channel / 老虎鱼',
    test: (ix, fi, d) => d.region === 6
      || /2L|Channel|Stockfisch|老虎鱼|Naim|古典/i.test(ix.dirPath[ix.files[fi][1]] || ''),
  },
  {
    id: 'test-disc', title: '试音天碟', sub: '验机专用',
    test: (_ix, _fi, d) => d.kind === 4,
  },
]

function uniquelyByAlbum(index: LibraryIndex, ids: number[], cap: number): number[] {
  const seen = new Set<number>()
  const out: number[] = []
  for (const i of ids) {
    const dir = index.files[i][1]
    if (seen.has(dir)) continue
    seen.add(dir)
    out.push(i)
    if (out.length >= cap) break
  }
  return out
}

export function playlists(index: LibraryIndex, cap = 300): Playlist[] {
  const out: Playlist[] = []
  for (const def of DEFS) {
    const hits: Hit[] = []
    const dirs = new Set<number>()
    for (let i = 0; i < index.files.length && hits.length < cap; i++) {
      const f = index.files[i]
      if (SKIP_EXT.has(f[3])) continue
      if (!def.test(index, i, decodeCat(f[5] || 0))) continue
      if (dirs.has(f[1])) continue
      dirs.add(f[1])
      hits.push({ kind: 'file', index: i })
    }
    if (!hits.length) continue
    const first = hits[0].kind === 'file' ? hits[0].index : 0
    const dirName = (index.dirs[index.files[first][1]] || [''])[0] || ''
    out.push({ id: def.id, title: def.title, sub: def.sub, cover: dirName || def.title, hits })
  }
  return out
}

function dailyKey(): string {
  const d = new Date()
  return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate()
}

interface DailyState { day: string; n: number }

function readDaily(): DailyState {
  try {
    const st = JSON.parse(localStorage.getItem('xunlv_daily') || 'null')
    if (st && st.day === dailyKey()) return { day: st.day, n: Number(st.n) || 0 }
  } catch { /* ignore */ }
  return { day: dailyKey(), n: 0 }
}

export function dailyCounter(): number {
  return readDaily().n
}

export function bumpDaily(): number {
  const st = readDaily()
  st.n += 1
  localStorage.setItem('xunlv_daily', JSON.stringify(st))
  return st.n
}

function seeded<T>(arr: T[], n: number, seed: number): T[] {
  const a = arr.slice()
  const out: T[] = []
  let s = seed >>> 0
  while (a.length && out.length < n) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    out.push(a.splice(s % a.length, 1)[0])
  }
  return out
}

/** 每日推荐：优先 DSD 整轨大文件，华语与其他地区各抽一部分 */
export function dailyPicks(index: LibraryIndex, counter: number): Hit[] {
  let pool: number[] = []
  for (let i = 0; i < index.files.length && pool.length < 4000; i++) {
    const f = index.files[i]
    if (SKIP_EXT.has(f[3])) continue
    const d = decodeCat(f[5] || 0)
    if (d.spec === 1 && d.fmt === 2 && f[2] > 200 * 1048576) pool.push(i)
  }
  if (!pool.length) {
    for (let i = 0; i < index.files.length && pool.length < 2000; i++) {
      const f = index.files[i]
      if (f[2] > 100 * 1048576) pool.push(i)
    }
  }
  if (!pool.length) return []
  const albums = newlyByAlbum(index, pool)
  const cn: number[] = [], other: number[] = []
  for (const i of albums) {
    if (decodeCat(index.files[i][5] || 0).region === 1) cn.push(i)
    else other.push(i)
  }
  const now = new Date()
  const seed = now.getFullYear() * 1000 + now.getMonth() * 31 + now.getDate() + counter * 97
  return seeded(cn, 6, seed).concat(seeded(other, 4, seed + 7))
    .map(i => ({ kind: 'file' as const, index: i }))
}

function newlyByAlbum(index: LibraryIndex, ids: number[]): number[] {
  const seen = new Set<number>()
  const out: number[] = []
  for (const i of ids) {
    const dir = index.files[i][1]
    if (seen.has(dir)) continue
    seen.add(dir)
    out.push(i)
  }
  return out
}
