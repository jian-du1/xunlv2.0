/* 寻律 2.0 — 索引加载、外部音源库 */
import { buildIndex } from './data'
import { bridge } from './native'
import type { LibraryIndex, LibraryMeta, RawIndex } from './types'

export const BUILTIN_ID = 'builtin'
export const BUILTIN_NAME = '内置库'

let builtinIndex: LibraryIndex | null = null
let builtinLoading: Promise<LibraryIndex> | null = null

/** 内置索引只加载/解析一次，之后切回内置库直接复用（失败时允许重试） */
export function loadBuiltinIndex(): Promise<LibraryIndex> {
  if (builtinIndex) return Promise.resolve(builtinIndex)
  if (!builtinLoading) {
    builtinLoading = (async () => {
      const res = await fetch('data.json', { cache: 'no-store' })
      if (!res.ok) throw new Error('索引加载失败（HTTP ' + res.status + '）')
      const ix = buildIndex(await res.json() as RawIndex)
      builtinIndex = ix
      return ix
    })().catch(e => {
      builtinLoading = null
      throw e
    })
  }
  return builtinLoading
}

export function listLibraries(): LibraryMeta[] {
  const b = bridge()
  if (!b) return []
  try {
    const arr = JSON.parse(b.libs())
    if (!Array.isArray(arr)) return []
    return arr
      .filter(x => x && x.id)
      .map(x => ({
        id: String(x.id), name: String(x.name || x.id),
        files: Number(x.files || 0), dirs: Number(x.dirs || 0), ts: Number(x.ts || 0),
        linkId: String(x.linkId || ''),
      }))
  } catch {
    return []
  }
}

export function unpackLibrary(text: string): { meta: any; raw: RawIndex } | null {
  try {
    const j = JSON.parse(text)
    if (j && j.idx) {
      return {
        meta: j.meta || {},
        raw: { dirs: j.idx.dirs || [], files: j.idx.files || [], tracks: j.idx.tracks || [], pinyin: {}, t2s: {} },
      }
    }
    if (j && (j.d || j.f)) {
      return {
        meta: j.meta || {},
        raw: { dirs: j.d || [], files: j.f || [], tracks: j.t || [], pinyin: j.py || {}, t2s: j.t2s || {} },
      }
    }
    return null
  } catch {
    return null
  }
}

/** 载入外部库；拼音/繁简表沿用内置库的。 */
export function loadExternalLibrary(id: string, base: LibraryIndex): { index: LibraryIndex; meta: any } | null {
  const b = bridge()
  if (!b) return null
  const text = b.lib(id)
  if (!text) return null
  const unpacked = unpackLibrary(text)
  if (!unpacked) return null
  const index: LibraryIndex = {
    ...buildIndex(unpacked.raw),
    pinyin: base.pinyin,
    t2s: base.t2s,
  }
  return { index, meta: unpacked.meta }
}

export function saveExternalLibrary(id: string, name: string, linkId: string, index: LibraryIndex): boolean {
  const b = bridge()
  if (!b) return false
  const payload = {
    meta: { id, name, linkId, files: index.files.length, dirs: index.dirs.length, ts: Date.now() },
    idx: { dirs: index.dirs, files: index.files, tracks: index.tracks },
  }
  return !!b.saveLib(id, name, index.files.length, index.dirs.length, linkId, JSON.stringify(payload))
}

export function deleteExternalLibrary(id: string): boolean {
  const b = bridge()
  return b ? !!b.delLib(id) : false
}
