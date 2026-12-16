/* 寻律 2.0 — 添加 139 分享为音源库（遍历目录树） */
import { accountOf, readAuth } from './auth'
import { buildIndex } from './data'
import { cloudApi } from './native'
import type { DirRec, FileRec, RawIndex } from './types'

export function parseShareLink(text: string): string {
  const t = (text || '').trim()
  const m = t.match(/[#/]w\/i\/([A-Za-z0-9_-]+)/) || t.match(/[?&]linkID=([A-Za-z0-9_-]+)/)
  if (m) return m[1]
  const m2 = t.match(/([A-Za-z0-9_-]{8,32})/)
  return m2 ? m2[1] : ''
}

interface DirData {
  caLst?: any[]
  coLst?: any[]
}

async function fetchDir(pCa: string, account: string, linkId: string, passwd: string): Promise<DirData> {
  const body = JSON.stringify({
    getOutLinkInfoReq: {
      account, linkID: linkId, passwd: passwd || '', caSrt: 0, coSrt: 0, srtDr: 1,
      bNum: 1, pCaID: pCa, eNum: 200,
    },
  })
  const text = await cloudApi('/richlifeApp/devapp/IOutLink/getOutLinkInfoV6', body)
  let j: any
  try {
    j = JSON.parse(text)
  } catch {
    throw new Error('接口返回不是 JSON')
  }
  if (String(j.resultCode) !== '0') throw new Error('接口错误 ' + j.resultCode + ' ' + (j.desc || ''))
  return j.data || {}
}

interface QueueItem {
  pca: string
  path: string
  parent: number
}

export async function crawlShare(linkId: string, pwd: string, onProgress?: (done: number, total: number) => void): Promise<RawIndex> {
  const account = accountOf(readAuth())
  if (!account) throw new Error('需要登录凭证才能爬取')
  const dirs: DirRec[] = []
  const files: FileRec[] = []
  const byPath = new Map<string, number>()
  let level: QueueItem[] = [{ pca: 'root', path: '', parent: -1 }]
  let processed = 0
  let total = 0
  while (level.length) {
    total += level.length
    const next: QueueItem[] = []
    for (const item of level) {
      const data = await fetchDir(item.pca, account, linkId, pwd)
      for (const ca of data.caLst || []) {
        const name = String(ca.caName || '')
        const path = item.path + '/' + name
        byPath.set(path, dirs.length)
        dirs.push([name, String(ca.caID || ''), item.parent])
        next.push({ pca: String(ca.caID || ''), path, parent: dirs.length - 1 })
      }
      if (item.path !== '') {
        const dirIdx = byPath.get(item.path)
        if (dirIdx !== undefined) {
          for (const co of data.coLst || []) {
            files.push([
              String(co.coName || ''), dirIdx, parseInt(co.coSize || 0, 10),
              String(co.coSuffix || '').toLowerCase(), String(co.coID || ''), 0,
            ])
          }
        }
      }
      processed++
      if (onProgress) onProgress(processed, total)
    }
    level = next
  }
  return { dirs, files, tracks: [], pinyin: {}, t2s: {} }
}

export function buildCrawledIndex(raw: RawIndex, base: { pinyin: Record<string, string>; t2s: Record<string, string> }) {
  const index = buildIndex(raw)
  index.pinyin = base.pinyin
  index.t2s = base.t2s
  return index
}
