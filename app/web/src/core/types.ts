/* 寻律 2.0 — 核心类型 */
export type DirRec = [name: string, id: string, parent: number]
export type FileRec = [name: string, dir: number, size: number, ext: string, id: string, cat: number]
export type TrackRec = [name: string, iso: number, no: number, dur: number]

export type Dim = 'fmt' | 'spec' | 'region' | 'kind'
export type Filter = Record<Dim, number[]>

export interface RawIndex {
  dirs: DirRec[]
  files: FileRec[]
  tracks: TrackRec[]
  pinyin: Record<string, string>
  t2s: Record<string, string>
}

export interface LibraryIndex extends RawIndex {
  dirPath: string[]
  dirCount: number[]
  catCount: Record<Dim, Record<string, number>>
}

export type Hit = { kind: 'file' | 'dir' | 'track'; index: number }
/** 触发下载：true 表示已开始下载，false 表示失败（具体错误已通过 toast 提示）。 */
export type DownloadFn = (fileIdx: number) => Promise<boolean>

export interface LibraryMeta {
  id: string
  name: string
  files: number
  dirs: number
  ts: number
  linkId?: string
}

export interface Theme {
  acc: string
  bg: string
  card: string
  fg: string
}
