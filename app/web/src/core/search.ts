/* 寻律 2.0 — 检索引擎：繁简归一、拼音全拼/首字母、路径匹配、目录与曲目 */
import type { Hit, LibraryIndex } from './types'

interface Cache {
  name: string[]
  path: string[]
  pyName: string[] | null
  pyIni: string[] | null
  pyPath: string[] | null
  pyPathIni: string[] | null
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
    c = { name: [], path: [], pyName: null, pyIni: null, pyPath: null, pyPathIni: null }
    caches.set(index, c)
  }
  return c
}

function buildBase(index: LibraryIndex, c: Cache): void {
  if (c.name.length === index.files.length) return
  c.name = new Array(index.files.length)
  c.path = new Array(index.files.length)
  for (let i = 0; i < index.files.length; i++) {
    c.name[i] = compact(fold(index, index.files[i][0]))
    c.path[i] = compact(fold(index, index.dirPath[index.files[i][1]] || ''))
  }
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

function buildPinyin(index: LibraryIndex, c: Cache): void {
  if (c.pyName) return
  c.pyName = new Array(index.files.length)
  c.pyIni = new Array(index.files.length)
  c.pyPath = new Array(index.files.length)
  c.pyPathIni = new Array(index.files.length)
  for (let i = 0; i < index.files.length; i++) {
    const name = compact(fold(index, index.files[i][0]))
    const path = compact(fold(index, index.dirPath[index.files[i][1]] || ''))
    c.pyName[i] = toPinyin(index, name, false)
    c.pyIni[i] = toPinyin(index, name, true)
    c.pyPath[i] = toPinyin(index, path, false)
    c.pyPathIni[i] = toPinyin(index, path, true)
  }
}

function fieldScore(field: string, token: string): number {
  if (!field || !token) return 0
  if (field === token) return 40
  if (field.startsWith(token)) return 28
  return field.includes(token) ? 9 : 0
}

export function search(index: LibraryIndex, query: string): Hit[] {
  const tokens = query.trim().split(/\s+/).map(t => compact(fold(index, t))).filter(Boolean)
  if (!tokens.length) return []
  const c = cacheOf(index)
  buildBase(index, c)
  const ascii = tokens.some(t => /^[a-z0-9]+$/.test(t))
  if (ascii) buildPinyin(index, c)
  const phrase = compact(fold(index, query))

  const scored: [number, number][] = []
  for (let i = 0; i < index.files.length; i++) {
    const name = c.name[i], path = c.path[i]
    const pn = ascii ? c.pyName![i] : ''
    const pi = ascii ? c.pyIni![i] : ''
    const pp = ascii ? c.pyPath![i] : ''
    const ppi = ascii ? c.pyPathIni![i] : ''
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

  if (!hits.length) {
    const dirs: [number, number][] = []
    for (let i = 0; i < index.dirs.length; i++) {
      const dn = compact(fold(index, index.dirs[i][0]))
      const dp = compact(fold(index, index.dirPath[i]))
      let score = 0
      for (const t of tokens) {
        if (dn.includes(t)) score += 2
        else if (dp.includes(t)) score += 1
        else { score = 0; break }
      }
      if (score) dirs.push([score, i])
    }
    dirs.sort((a, b) => b[0] - a[0])
    return dirs.slice(0, 60).map(x => ({ kind: 'dir' as const, index: x[1] }))
  }

  const tracks: Hit[] = []
  for (let i = 0; i < index.tracks.length && tracks.length < 12; i++) {
    const name = compact(fold(index, index.tracks[i][0]))
    if (tokens.every(t => name.includes(t))) tracks.push({ kind: 'track', index: i })
  }
  if (tracks.length) hits.splice(Math.min(6, hits.length), 0, ...tracks)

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
