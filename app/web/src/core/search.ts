/* 寻律 2.0 — 检索引擎：繁简归一、拼音全拼/首字母、路径匹配、目录与曲目 */
import { filterActive, passesFilter } from './data'
import type { Filter, Hit, LibraryIndex } from './types'

interface Cache {
  name: string[]
  path: string[]
  tracks: string[]
  baseBuilt: number
  pyName: string[] | null
  pyIni: string[] | null
  pyPath: string[] | null
  pyPathIni: string[] | null
  pyBuilt: number
}

const caches = new WeakMap<LibraryIndex, Cache>()

function fold(index: LibraryIndex, s: string): string {
  if (!s) return ''
  const n = s.normalize ? s.normalize('NFKC') : s
  let out = ''
  for (const ch of n) out += index.t2s[ch] || ch
  return out.toLowerCase()
}

const SEP = /[\s_\-.,，、（）()\[\]【】《》「」『』:：!！?？'"“”‘’]+/g
function compact(s: string): string {
  return s.replace(SEP, '')
}

function cacheOf(index: LibraryIndex): Cache {
  let c = caches.get(index)
  if (!c) {
    c = {
      name: [], path: [], tracks: [], baseBuilt: 0,
      pyName: null, pyIni: null, pyPath: null, pyPathIni: null, pyBuilt: 0,
    }
    caches.set(index, c)
  }
  return c
}

function resetIfStale(index: LibraryIndex, c: Cache): void {
  if (c.name.length !== index.files.length || c.baseBuilt > index.files.length) {
    c.name = new Array(index.files.length)
    c.path = []
    c.baseBuilt = 0
  }
  if (!c.pyName || c.pyName.length !== index.files.length || c.pyBuilt > index.files.length) {
    c.pyName = new Array(index.files.length)
    c.pyIni = new Array(index.files.length)
    c.pyPath = []
    c.pyPathIni = []
    c.pyBuilt = 0
  }
}

function buildBase(index: LibraryIndex, c: Cache, end: number): void {
  resetIfStale(index, c)
  for (let i = c.baseBuilt; i < end; i++) {
    c.name[i] = compact(fold(index, index.files[i][0]))
    const dir = index.files[i][1]
    c.path[dir] ??= compact(fold(index, index.dirPath[dir] || ''))
  }
  c.baseBuilt = end
}

function toPinyin(index: LibraryIndex, text: string, initialsOnly: boolean): string {
  let out = ''
  for (const ch of text) {
    const p = index.pinyin[ch]
    if (p) out += initialsOnly ? p[0] : p
    else out += ch
  }
  return out
}

function buildPinyin(index: LibraryIndex, c: Cache, end: number): void {
  // 同一目录中的文件共享路径及其拼音。调用前已构建对应的基础缓存。
  for (let i = c.pyBuilt; i < end; i++) {
    const dir = index.files[i][1]
    c.pyName![i] = toPinyin(index, c.name[i], false)
    c.pyIni![i] = toPinyin(index, c.name[i], true)
    c.pyPath![dir] ??= toPinyin(index, c.path[dir], false)
    c.pyPathIni![dir] ??= toPinyin(index, c.path[dir], true)
  }
  c.pyBuilt = end
}

const WARM_CHUNK = 3000

function scheduleIdle(cb: () => void): void {
  const w: any = typeof window !== 'undefined' ? window : null
  if (w && typeof w.requestIdleCallback === 'function') w.requestIdleCallback(cb, { timeout: 400 })
  else setTimeout(cb, 16)
}

/**
 * 空闲时分片预构建名字/路径与拼音缓存，避免第一次输入拼音搜索时在主线程
 * 一次性同步处理全部文件造成卡顿。返回取消函数。
 */
export function warmSearch(index: LibraryIndex): () => void {
  let cancelled = false
  const c = cacheOf(index)
  const total = index.files.length
  const tick = () => {
    if (cancelled) return
    resetIfStale(index, c)
    if (c.baseBuilt < total) {
      const end = Math.min(total, c.baseBuilt + WARM_CHUNK)
      buildBase(index, c, end)
      if (end < total) { scheduleIdle(tick); return }
    }
    if (c.pyBuilt < total) {
      const end = Math.min(total, c.pyBuilt + WARM_CHUNK)
      buildPinyin(index, c, end)
      if (end < total) scheduleIdle(tick)
    }
  }
  scheduleIdle(tick)
  return () => { cancelled = true }
}

function fieldScore(field: string, token: string): number {
  if (!field || !token) return 0
  if (field === token) return 40
  if (field.startsWith(token)) return 28
  return field.includes(token) ? 9 : 0
}

export function search(index: LibraryIndex, query: string, filter?: Filter): Hit[] {
  const tokens = query.trim().split(/\s+/).map(t => compact(fold(index, t))).filter(Boolean)
  if (!tokens.length) return []
  const c = cacheOf(index)
  const active = filter && filterActive(filter) ? filter : null
  buildBase(index, c, index.files.length)
  const ascii = tokens.some(t => /^[a-z0-9]+$/.test(t))
  if (ascii) buildPinyin(index, c, index.files.length)
  const phrase = compact(fold(index, query))

  const scored: [number, number][] = []
  for (let i = 0; i < index.files.length; i++) {
    const file = index.files[i]
    if (active && !passesFilter(file[5], active)) continue
    const dir = file[1]
    const name = c.name[i], path = c.path[dir]
    const pn = ascii ? c.pyName![i] : ''
    const pi = ascii ? c.pyIni![i] : ''
    const pp = ascii ? c.pyPath![dir] : ''
    const ppi = ascii ? c.pyPathIni![dir] : ''
    let total = 0, nameHits = 0
    let ok = true
    for (const t of tokens) {
      const sName = fieldScore(name, t)
      const sPy = Math.max(fieldScore(pn, t), fieldScore(pi, t) * 0.85)
      const s = Math.max(sName, fieldScore(path, t) * 0.55,
        sPy * 0.9, Math.max(fieldScore(pp, t), fieldScore(ppi, t) * 0.85) * 0.5)
      if (!s) { ok = false; break }
      if (sName || sPy) nameHits++
      total += s
    }
    if (!ok) continue
    if (nameHits === tokens.length) total += 8
    if (phrase && name.includes(phrase)) total += 14
    else if (phrase && path.includes(phrase)) total += 5
    scored.push([total, i])
  }
  scored.sort((a, b) => b[0] - a[0] || a[1] - b[1])
  const hits: Hit[] = scored.slice(0, 80).map(x => ({ kind: 'file', index: x[1] }))

  const tracks: Hit[] = []
  for (let i = 0; i < index.tracks.length && tracks.length < 12; i++) {
    const [title, source] = index.tracks[i]
    const file = index.files[source]
    if (!file || (active && !passesFilter(file[5], active))) continue
    const name = c.tracks[i] ??= compact(fold(index, title))
    if (tokens.every(t => name.includes(t))) tracks.push({ kind: 'track', index: i })
  }
  if (tracks.length) hits.splice(Math.min(6, hits.length), 0, ...tracks)

  if (!scored.length) {
    const dirs: [number, number][] = []
    for (let i = 0; i < index.dirs.length; i++) {
      const dn = compact(fold(index, index.dirs[i][0]))
      const dp = c.path[i] ??= compact(fold(index, index.dirPath[i]))
      let score = 0
      for (const t of tokens) {
        if (dn.includes(t)) score += 2
        else if (dp.includes(t)) score += 1
        else { score = 0; break }
      }
      if (score) dirs.push([score, i])
    }
    dirs.sort((a, b) => b[0] - a[0])
    return hits.concat(dirs.slice(0, 60).map(x => ({ kind: 'dir' as const, index: x[1] })))
  }

  let added = 0
  for (let i = 0; i < index.dirs.length && added < 8; i++) {
    const dn = compact(fold(index, index.dirs[i][0]))
    if (tokens.every(t => dn.includes(t))) {
      hits.push({ kind: 'dir', index: i })
      added++
    }
  }
  return hits
}
