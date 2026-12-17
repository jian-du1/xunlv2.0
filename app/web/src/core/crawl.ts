/* 寻律 2.0 — 添加 139 分享为音源库（遍历目录树） */
import { accountOf, readAuth } from './auth'
import { buildIndex } from './data'
import { cloudApi } from './native'
import type { DirRec, FileRec, RawIndex } from './types'

export function parseShareLink(text: string): string {
  const t = (text || '').trim()
  if (/^[A-Za-z0-9_-]{8,64}$/.test(t)) return t
  const m = t.match(/(?:#|\/)w\/i\/([A-Za-z0-9_-]{8,64})(?:[/?&#]|$)/i)
    || t.match(/[?&]linkID=([A-Za-z0-9_-]{8,64})(?:[&#]|$)/i)
  return m ? m[1] : ''
}

interface DirData {
  caLst?: any[]
  coLst?: any[]
}

async function fetchDir(pCa: string, account: string, linkId: string, passwd: string, page = 1): Promise<DirData> {
  const body = JSON.stringify({
    getOutLinkInfoReq: {
      account, linkID: linkId, passwd: passwd || '', caSrt: 0, coSrt: 0, srtDr: 1,
      bNum: 1 + (page - 1) * 200, pCaID: pCa, eNum: page * 200,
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

async function fetchAllDir(pCa: string, account: string, linkId: string, passwd: string): Promise<DirData> {
  const all: DirData = { caLst: [], coLst: [] }
  for (let page = 1; ; page++) {
    const data = await fetchDir(pCa, account, linkId, passwd, page)
    const dirs = data.caLst || []
    const files = data.coLst || []
    all.caLst!.push(...dirs)
    all.coLst!.push(...files)
    if (dirs.length < 200 && files.length < 200) return all
  }
}

interface QueueItem {
  pca: string
  path: string
  parent: number
}

export async function crawlShare(linkId: string, pwd: string, onProgress?: (done: number, total: number) => void): Promise<RawIndex> {
  const account = accountOf(readAuth())
  if (!account) throw new Error('需要登录凭证才能爬取')
  const dirs: DirRec[] = [['根目录', 'root', -1]]
  const files: FileRec[] = []
  let level: QueueItem[] = [{ pca: 'root', path: '', parent: 0 }]
  let processed = 0
  let total = 0
  while (level.length) {
    total += level.length
    const next: QueueItem[] = []
    const results: Array<{ item: QueueItem; data: DirData }> = new Array(level.length)
    let cursor = 0
    await Promise.all(Array.from({ length: Math.min(4, level.length) }, async () => {
      while (cursor < level.length) {
        const i = cursor++
        results[i] = { item: level[i], data: await fetchAllDir(level[i].pca, account, linkId, pwd) }
      }
    }))
    for (const { item, data } of results) {
      for (const ca of data.caLst || []) {
        const name = String(ca.caName || '')
        const path = item.path + '/' + name
        dirs.push([name, String(ca.caID || ''), item.parent])
        next.push({ pca: String(ca.caID || ''), path, parent: dirs.length - 1 })
      }
      for (const co of data.coLst || []) {
        files.push([
          String(co.coName || ''), item.parent, parseInt(co.coSize || 0, 10),
          String(co.coSuffix || '').toLowerCase(), String(co.coID || ''), 0,
        ])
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
