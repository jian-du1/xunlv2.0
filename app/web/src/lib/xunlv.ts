/* 寻律 XunLv 2.0 — 数据与检索逻辑（从 1.x 的 template.html 移植） */
export type FileRec = [string, number, number, string, string, number]
export type DirRec = [string, string, number]
export type TrackRec = [string, number, number, number]
export type Item = { t: 'f' | 'd' | 'k'; i: number }
export type Dim = 'fmt' | 'spec' | 'region' | 'kind'
export type FilterMap = Record<Dim, Record<string, 1>>

export const EMPTY_FILTER = (): FilterMap => ({ fmt: {}, spec: {}, region: {}, kind: {} })

export const CAT: Record<Dim, Record<number, string>> = {
  fmt: { 1: '单轨无损', 2: '整轨镜像', 3: '压缩音频', 4: '视频', 6: '其他' },
  spec: { 1: 'DSD', 2: 'Hi-Res', 3: 'CD', 0: '未知音质' },
  region: { 1: '华语', 2: '欧美', 3: '日本', 4: '韩国', 5: 'ACG', 6: '古典', 7: '爵士', 0: '其他地区' },
  kind: { 1: '专辑', 2: '单曲', 3: '演唱会', 4: '试音碟', 5: '合集精选', 6: '原声', 7: '其他' },
}

export const S = {
  dirs: [] as DirRec[],
  files: [] as FileRec[],
  tracks: [] as TrackRec[],
  py: {} as Record<string, string>,
  t2s: {} as Record<string, string>,
  dirPathCache: [] as string[],
  dirCount: [] as number[],
  pyName: null as string[] | null,
  pyIni: null as string[] | null,
  hay: null as { n: number; name: string[]; path: string[] } | null,
  pyPath: null as { n: number; full: string[]; ini: string[] } | null,
  catCount: null as null | Record<Dim, Record<string, number>>,
  current: { id: 'builtin', name: '发烧音源分享' },
  filter: EMPTY_FILTER(),
}

const w: any = typeof window !== 'undefined' ? window : {}

export function toast(t: string, err?: boolean) {
  if (w.__xlvToast) w.__xlvToast(t, !!err)
}

export const fmt = (n: number) => {
  const u = ['B', 'KB', 'MB', 'GB', 'TB']
  let i = 0
  let v = +n || 0
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++ }
  return (i ? v.toFixed(1) : Math.round(v)) + u[i]
}

export function initData() {
  const g = (w.__XLV__ || {}) as any
  S.dirs = (g.data && g.data.d) || []
  S.files = (g.data && g.data.f) || []
  S.tracks = (g.data && g.data.t) || []
  S.py = g.py || {}
  S.t2s = g.t2s || {}
  rebuild()
}

export function rebuild() {
  S.dirPathCache = S.dirs.map((_, i) => dirPath(i))
  S.dirCount = new Array(S.dirs.length).fill(0)
  for (const f of S.files) S.dirCount[f[1]] = (S.dirCount[f[1]] || 0) + 1
  S.pyName = null; S.pyIni = null; S.hay = null; S.pyPath = null
  buildCounts()
}

export function dirPath(i: number): string {
  const parts: string[] = []
  let g = 0
  while (i >= 0 && g++ < 40) { parts.unshift(S.dirs[i][0]); i = S.dirs[i][2] }
  return '/' + parts.join('/')
}

export function buildPy() {
  if (S.pyName) return
  S.pyName = []; S.pyIni = []
  for (const f of S.files) {
    let full = '', ini = ''
    for (const c of f[0]) {
      const p = S.py[c]
      if (p) { full += p; ini += p[0] } else { full += c.toLowerCase(); ini += c.toLowerCase() }
    }
    S.pyName.push(full); S.pyIni.push(ini)
  }
}

export function toSimp(s: string): string {
  if (!s) return ''
  const n = s.normalize ? s.normalize('NFKC') : s
  let out = ''
  for (const c of n) out += S.t2s[c] || c
  return out.toLowerCase()
}

function buildHay() {
  if (S.hay && S.hay.n === S.files.length) return
  S.hay = { n: S.files.length, name: S.files.map(f => toSimp(f[0])), path: S.files.map(f => toSimp(S.dirPathCache[f[1]] || '')) }
}

function buildPyPath() {
  if (S.pyPath && S.pyPath.n === S.files.length) return
  const full: string[] = [], ini: string[] = []
  for (const f of S.files) {
    const p = S.dirPathCache[f[1]] || ''
    let a = '', b = ''
    for (const c of p) {
      const py = S.py[c]
      if (py) { a += py; b += py[0] } else { a += c.toLowerCase(); b += c.toLowerCase() }
    }
    full.push(a); ini.push(b)
  }
  S.pyPath = { n: S.files.length, full, ini }
}

const isAscii = (t: string) => /^[a-zA-Z0-9]+$/.test(t)
const compact = (s: string) => (s || '').replace(/[\s_\-\.·,，、（）()\[\]【】《》「」『』:：!！?？'"“”‘’]/g, '')
function fieldScore(field: string, token: string) {
  if (!field || !token) return 0
  if (field === token) return 18
  if (field.indexOf(token) === 0) return 14
  const at = field.indexOf(token)
  if (at >= 0) return at < 4 ? 11 : 8
  return 0
}

export function search(q: string): Item[] {
  const raw = q.trim().split(/\s+/).filter(Boolean)
  if (!raw.length) return []
  if (raw.some(isAscii)) { buildPy(); buildPyPath() }
  buildHay()
  const toks = raw.map(t => compact(toSimp(t))).filter(Boolean)
  if (!toks.length) return []
  const phrase = compact(toSimp(q))
  const asciiToks = raw.map(t => (isAscii(t) ? t.toLowerCase() : ''))
  const out: [number, number][] = []
  const hay = S.hay!
  for (let i = 0; i < S.files.length; i++) {
    const name = compact(hay.name[i]), path = compact(hay.path[i])
    const pyN = S.pyName ? compact(S.pyName[i]) : '', pyI = S.pyIni ? compact(S.pyIni[i]) : ''
    const pyP = S.pyPath ? compact(S.pyPath.full[i]) : '', pyPI = S.pyPath ? compact(S.pyPath.ini[i]) : ''
    let score = 0, hit = true, nameHits = 0, pathHits = 0
    for (let a = 0; a < toks.length; a++) {
      const t = toks[a], ascii = asciiToks[a]
      let part = Math.max(fieldScore(name, t), fieldScore(path, t) * 0.55)
      if (ascii) part = Math.max(part, fieldScore(pyN, ascii), fieldScore(pyI, ascii) * 0.92, fieldScore(pyP, ascii) * 0.55, fieldScore(pyPI, ascii) * 0.5)
      if (!part) { hit = false; break }
      if (fieldScore(name, t) || (ascii && (fieldScore(pyN, ascii) || fieldScore(pyI, ascii)))) nameHits++
      else pathHits++
      score += part
    }
    if (!hit) continue
    if (phrase && name.indexOf(phrase) >= 0) score += 12
    else if (phrase && path.indexOf(phrase) >= 0) score += 4
    if (nameHits === toks.length) score += 5
    else if (nameHits) score += 2
    if (pathHits) score -= Math.min(3, pathHits * 0.8)
    score += Math.max(0, 5 - S.files[i][0].length / 18)
    const ext = S.files[i][3]
    if (ext === 'dsf' || ext === 'dff') score += 2
    else if (ext === 'flac' || ext === 'wav' || ext === 'ape' || ext === 'wv') score += 1
    out.push([score, i])
  }
  out.sort((x, y) => y[0] - x[0] || x[1] - y[1])
  let res: Item[] = out.slice(0, 60).map(x => ({ t: 'f', i: x[1] }))

  if (S.tracks.length) {
    const tk: [number, number][] = []
    for (let i = 0; i < S.tracks.length; i++) {
      const tn = compact(toSimp(S.tracks[i][0])), tp = compact(toSimp(S.hay!.path[S.tracks[i][1]] || ''))
      let ok2 = true, ts = 0
      for (const t2 of toks) {
        if (tn.indexOf(t2) >= 0) ts += 2
        else if (tp.indexOf(t2) >= 0) ts += 1
        else { ok2 = false; break }
      }
      if (ok2) tk.push([ts + (phrase && tn.indexOf(phrase) >= 0 ? 5 : 0), i])
    }
    tk.sort((x, y) => y[0] - x[0])
    for (let z = 0; z < Math.min(20, tk.length); z++) res.splice(Math.min(res.length, 6 + z), 0, { t: 'k', i: tk[z][1] })
  }

  if (!res.length) {
    const dirsHit: [number, number][] = []
    for (let i = 0; i < S.dirs.length; i++) {
      const dn = compact(toSimp(S.dirs[i][0])), dp = compact(toSimp(dirPath(i)))
      let ds = 0, ok = true
      for (const tk of toks) {
        if (dn.indexOf(tk) >= 0) ds += 10
        else if (dp.indexOf(tk) >= 0) ds += 4
        else { ok = false; break }
      }
      if (ok) dirsHit.push([ds, i])
    }
    dirsHit.sort((x, y) => y[0] - x[0])
    return dirsHit.slice(0, 60).map(x => ({ t: 'd', i: x[1] }))
  }

  const extra: Item[] = []
  for (let i = 0; i < S.dirs.length && extra.length < 12; i++) {
    const dn2 = compact(toSimp(S.dirs[i][0]))
    if (toks.every(t => dn2.indexOf(t) >= 0)) extra.push({ t: 'd', i })
  }
  return res.concat(extra)
}

export function dec(cat: number): Record<Dim, number> {
  return { fmt: (cat >> 10) & 15, spec: (cat >> 7) & 7, region: (cat >> 4) & 7, kind: cat & 15 }
}

export function catActive(f: FilterMap): boolean {
  for (const k of Object.keys(f) as Dim[]) if (Object.keys(f[k]).length) return true
  return false
}

export function matchCat(cat: number, f: FilterMap): boolean {
  const d = dec(cat)
  for (const k of Object.keys(f) as Dim[]) {
    const keys = Object.keys(f[k])
    if (!keys.length) continue
    if (!keys.some(v => String(d[k]) === v)) return false
  }
  return true
}

export function buildCounts() {
  const c: Record<Dim, Record<string, number>> = { fmt: {}, spec: {}, region: {}, kind: {} }
  for (const f of S.files) {
    if (['jpg', 'png', 'txt', 'xml', 'cue', 'pdf'].includes(f[3])) continue
    const d = dec(f[5] || 0)
    for (const k of Object.keys(c) as Dim[]) c[k][d[k]] = (c[k][d[k]] || 0) + 1
  }
  S.catCount = c
}

export const SKIP_EXT = new Set(['jpg', 'png', 'txt', 'xml', 'cue', 'log', 'pdf', 'url'])

export function browse(f: FilterMap): Item[] {
  if (!catActive(f)) return []
  const out: number[] = []
  for (let i = 0; i < S.files.length; i++) {
    const file = S.files[i]
    if (SKIP_EXT.has(file[3])) continue
    if (matchCat(file[5] || 0, f)) out.push(i)
  }
  out.sort((a, b) => S.files[a][1] - S.files[b][1] || S.files[a][0].localeCompare(S.files[b][0]))
  return out.slice(0, 300).map(i => ({ t: 'f', i }))
}

/* ---------- 首页 ---------- */
export const PLAYLISTS = [
  { t: '华语经典 SACD', s: '港台发烧人声', f: (f: FileRec, d: any) => d.region === 1 && d.fmt === 2 },
  { t: 'DSD512 极致规格', s: '8倍以上采样', f: (f: FileRec) => /512|1024/.test(f[0]) },
  { t: '现场 Live', s: '演唱会实况', f: (_f: FileRec, d: any) => d.kind === 3 },
  { t: 'ACG 二次元', s: '日系与同人', f: (_f: FileRec, d: any) => d.region === 5 },
  { t: '古典厂牌', s: '2L / Channel / 老虎鱼', f: (f: FileRec, d: any) => d.region === 6 || /2L|Channel|Stockfisch|老虎鱼|Naim|古典/i.test(S.dirPathCache[f[1]] || '') },
  { t: '试音天碟', s: '验机专用', f: (_f: FileRec, d: any) => d.kind === 4 },
]

export function byCat(fn: (f: FileRec, d: any, i: number) => boolean, cap = 400): number[] {
  const out: number[] = []
  for (let i = 0; i < S.files.length; i++) {
    const f = S.files[i]
    if (SKIP_EXT.has(f[3])) continue
    if (fn(f, dec(f[5] || 0), i)) { out.push(i); if (out.length >= cap) break }
  }
  return out
}

export function uniqAlbum(list: number[], cap = 200): number[] {
  const seen = new Set<string>(), out: number[] = []
  for (const i of list) {
    const f = S.files[i]
    const key = (S.dirPathCache[f[1]] || '') + '|' + (S.dirs[f[1]] ? S.dirs[f[1]][0] : f[0])
    if (seen.has(key)) continue
    seen.add(key); out.push(i)
    if (out.length >= cap) break
  }
  return out
}

export function pick<T>(arr: T[], n: number, seed: number): T[] {
  const a = arr.slice(), out: T[] = []
  let s = seed
  while (a.length && out.length < n) {
    s = (s * 1103515245 + 12345) & 0x7fffffff
    out.push(a.splice(s % a.length, 1)[0])
  }
  return out
}

export const hue = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h }
export const coverBg = (s: string) => {
  const h = hue(s)
  return `background:linear-gradient(135deg,hsl(${h},52%,40%),hsl(${(h + 45) % 360},58%,20%))`
}
export function shortName(s: string): string {
  let t = (s || '').replace(/\.[a-z0-9]{2,5}$/i, '')
  t = t.replace(/\[[^\]]*\]|【[^】]*】|\([^\)]*\)/g, ' ')
  t = t.replace(/^[\s\.\-–—_\d]+/, '').trim()
  t = t.replace(/^[^\w\u4e00-\u9fa5]+|[^\w\u4e00-\u9fa5\s]+$/g, '').trim()
  return (t.length > 26 ? t.slice(0, 26) : t) || '专辑'
}
export const albumOf = (fi: number) => { const f = S.files[fi]; return shortName((S.dirs[f[1]] || [''])[0] || f[0]) }
export function coverText(fi: number): string {
  const f = S.files[fi]
  let d = (S.dirs[f[1]] || [''])[0] || f[0]
  d = d.replace(/\.[a-z0-9]{2,5}$/i, '')
  const parts = d.split(/\s*[-–—]\s*/)
  const t = shortName(parts.length > 1 && parts[0].length >= 1 ? parts[0] : d)
  return t.length > 10 ? t.slice(0, 10) : t
}

function dailyState(): { day: string; n: number } {
  const d = new Date(), key = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate()
  let st: any = null
  try { st = JSON.parse(localStorage.getItem('zy_daily') || 'null') } catch { st = null }
  if (!st || st.day !== key) st = { day: key, n: 0 }
  return st
}
function dailySeed(): number {
  const d = new Date(), st = dailyState()
  return d.getFullYear() * 1000 + d.getMonth() * 31 + d.getDate() + st.n * 97
}
export function bumpDaily(): number {
  const st = dailyState(); st.n = (st.n || 0) + 1
  localStorage.setItem('zy_daily', JSON.stringify(st))
  return dailyState().n
}

export function homeData() {
  let pool = uniqAlbum(byCat((f, d) => d.spec === 1 && d.fmt === 2 && f[2] > 200 * 1048576, 1200), 400)
  if (!pool.length) pool = uniqAlbum(byCat(f => f[2] > 100 * 1048576, 800), 200)
  const cn: number[] = [], other: number[] = []
  pool.forEach(i => (dec(S.files[i][5] || 0).region === 1 ? cn : other).push(i))
  const sd = dailySeed()
  const day = pick(cn, 6, sd).concat(pick(other, 4, sd + 7))
  const playlists = PLAYLISTS.map((p, pi) => {
    const arr = byCat(p.f as any, 400)
    return { pi, t: p.t, s: p.s, arr, seed: arr[0] }
  }).filter(x => x.arr.length)
  return { day, playlists }
}

export function dailyN() { return dailyState().n }

/* ---------- 桥接 ---------- */
let apiSeq = 0, aiSeq = 0, dlSeq = 0
const apiWait: Record<string, { res: (t: string) => void; rej: (e: any) => void }> = {}
const aiWait: Record<string, { res: (t: string) => void; rej: (e: any) => void }> = {}
const dlWait: Record<string, (url: string | null, err: string | null) => void> = {}

export function installBridge() {
  w.__apiDone = (rid: string, text: string) => {
    const wk = apiWait[rid]; if (!wk) return; delete apiWait[rid]
    if (text && text.indexOf('__ERR__') === 0) wk.rej(new Error(text.slice(7))); else wk.res(text)
  }
  w.__aiDone = (rid: string, text: string) => {
    const wk = aiWait[rid]; if (!wk) return; delete aiWait[rid]
    if (text && text.indexOf('__ERR__') === 0) wk.rej(new Error(text.slice(7))); else wk.res(text)
  }
  w.__dlDone = (id: string, url: string | null, err: string | null) => {
    const cb = dlWait[id]; delete dlWait[id]
    if (cb) cb(url, err)
    if (url) toast('已开始下载')
    else {
      toast(err || '解析失败', true)
      if ((err || '').indexOf('登录') >= 0) toast('需要登录凭证才能下载', true)
    }
  }
  w.__xlvToast = (t: string, err: boolean) => { if (w.__xlvSetToast) w.__xlvSetToast(t, err) }
}

export function apiCall(path: string, body: string): Promise<string> {
  return new Promise((res, rej) => {
    if (!w.Zhao || !w.Zhao.apiPost) { rej(new Error('无原生接口')); return }
    const rid = 'q' + (++apiSeq)
    apiWait[rid] = { res, rej }
    try { w.Zhao.apiPost(rid, path, body) } catch (e) { delete apiWait[rid]; rej(e) }
  })
}

export function aiCall(url: string, key: string, body: string): Promise<string> {
  return new Promise((res, rej) => {
    if (!w.Zhao || !w.Zhao.httpPost) { rej(new Error('无原生接口')); return }
    const rid = 'a' + (++aiSeq)
    aiWait[rid] = { res, rej }
    try { w.Zhao.httpPost(rid, url, 'Authorization: Bearer ' + key, body) } catch (e) { delete aiWait[rid]; rej(e) }
  })
}

export function authText(): string {
  let a = localStorage.getItem('zy_auth') || ''
  try { if (w.Zhao && w.Zhao.auth) { const b = w.Zhao.auth(); if (b && b.length > 8) a = b } } catch { /* */ }
  return a
}
export function myAccount(): string {
  const a = authText()
  for (const line of a.split('\n')) {
    if (!/^authorization\s*:/i.test(line)) continue
    try {
      const b64 = line.split(':').slice(1).join(':').trim().split(' ').pop() || ''
      const raw = atob(b64), p = raw.split(':')
      if (p.length > 1 && /^\d{5,15}$/.test(p[1])) return p[1]
    } catch { /* */ }
  }
  return ''
}
export function parseLink(txt: string): string {
  txt = (txt || '').trim()
  let m = txt.match(/[#\/]w\/i\/([A-Za-z0-9_\-]+)/)
  if (m) return m[1]
  m = txt.match(/([A-Za-z0-9_\-]{8,32})/)
  return m ? m[1] : ''
}

export interface CrawlResult { dirs: DirRec[]; files: FileRec[] }
export function crawlLib(linkId: string, pwd: string, onTick?: (done: number, total: number) => void): Promise<CrawlResult> {
  const CONC = 5
  const dirs: DirRec[] = [], files: FileRec[] = []
  const dmap: Record<string, number> = {}
  const queue: { pca: string; path: string }[] = [{ pca: 'root', path: '' }]
  let qi = 0, active = 0, done = 0, total = 1, err: any = null
  const acct = myAccount()

  const fetchDir = (item: { pca: string; path: string }) => {
    const body = JSON.stringify({ getOutLinkInfoReq: {
      account: acct, linkID: linkId, passwd: pwd || '', caSrt: 0, coSrt: 0, srtDr: 1, bNum: 1, pCaID: item.pca, eNum: 200,
    } })
    return apiCall('/richlifeApp/devapp/IOutLink/getOutLinkInfoV6', body).then(text => {
      let j: any
      try { j = JSON.parse(text) } catch { throw new Error('返回不是 JSON') }
      if (j.resultCode !== '0') throw new Error(j.resultCode + ' ' + (j.desc || ''))
      const d = j.data || {}, ca = d.caLst || [], co = d.coLst || []
      for (const c of ca) {
        const p = item.path + '/' + c.caName
        if (dmap[p] !== undefined) continue
        dmap[p] = dirs.length
        dirs.push([c.caName, c.caID, item.path === '' ? -1 : (dmap[item.path] !== undefined ? dmap[item.path] : -1)])
        queue.push({ pca: c.caID, path: p })
      }
      for (const f of co) {
        const di = dmap[item.path]
        if (di === undefined) continue
        files.push([f.coName || '', di, parseInt(f.coSize || 0, 10), (f.coSuffix || '').toLowerCase(), f.coID, 0])
      }
    })
  }

  return new Promise((resolve, reject) => {
    const pump = () => {
      if (err) { reject(err); return }
      while (active < CONC && qi < queue.length) {
        const item = queue[qi]
        active++; qi++
        fetchDir(item).catch((e: any) => { if (!err) err = e }).then(() => {
          active--; done++
          total = Math.max(total, queue.length)
          if (onTick) onTick(done, total)
          if (qi >= queue.length && active === 0) {
            if (err) reject(err); else resolve({ dirs, files })
          } else pump()
        })
      }
      if (qi >= queue.length && active === 0 && !active) {
        // queue 空且没有进行中的任务时由上面的 then 收尾
      }
    }
    pump()
  })
}

export function applyLib(id: string, name?: string): boolean {
  if (id === 'builtin') {
    const g = (w.__XLV__ || {}) as any
    S.dirs = (g.data && g.data.d) || []; S.files = (g.data && g.data.f) || []; S.tracks = (g.data && g.data.t) || []
    S.current = { id: 'builtin', name: '发烧音源分享' }
  } else {
    let raw = ''
    try { raw = w.Zhao ? w.Zhao.loadLib(id) : '' } catch { raw = '' }
    if (!raw) { toast('库数据读取失败', true); return false }
    let j: any
    try { j = JSON.parse(raw) } catch { toast('库数据损坏', true); return false }
    S.dirs = j.d || []; S.files = j.f || []; S.tracks = j.t || []
    S.current = { id, name: name || (j.meta && j.meta.name) || id }
  }
  S.filter = EMPTY_FILTER()
  rebuild()
  localStorage.setItem('zy_lib', id)
  return true
}

export function listLibs(): { id: string; name?: string; files?: number; ts?: number }[] {
  try { return JSON.parse(w.Zhao && w.Zhao.listLibs ? w.Zhao.listLibs() : '[]') } catch { return [] }
}

export function downloadFile(fi: number): boolean {
  try {
    const f = S.files[fi]
    if (!f) return false
    const pid = S.dirs[f[1]] ? S.dirs[f[1]][1] : ''
    const path = pid ? pid + '/' + f[4] : f[4]
    const auth = authText()
    if (w.Zhao && w.Zhao.dl) {
      const id = 'd' + Date.now() + Math.floor(Math.random() * 1000)
      w.Zhao.dl(id, path, f[0], auth)
      return true
    }
    toast('浏览器版不支持直链，请在 App 内使用', true)
    return false
  } catch (e: any) { toast('出错：' + e.message, true); return false }
}

/* ---------- AI ---------- */
export function aiCfg() {
  return {
    url: localStorage.getItem('zy_ai_url') || 'https://api.deepseek.com/v1/chat/completions',
    key: localStorage.getItem('zy_ai_key') || '',
    model: localStorage.getItem('zy_ai_model') || 'deepseek-chat',
  }
}
export function aiCandidates(q: string): number[] {
  const r = search(q), out: number[] = [], seen: Record<number, 1> = {}
  for (let i = 0; i < r.length && out.length < 60; i++) {
    if (r[i].t !== 'f') continue
    const fi = r[i].i
    if (seen[fi]) continue
    seen[fi] = 1; out.push(fi)
  }
  if (out.length < 40) {
    const pool = uniqAlbum(byCat((f, d) => (d.spec === 1 && d.fmt === 2) || d.fmt === 1, 1500), 400)
    const extra = pick(pool, 50, Date.now() % 1000000)
    extra.forEach(p => { if (out.length < 80 && !seen[p]) { seen[p] = 1; out.push(p) } })
  }
  return out.slice(0, 80)
}
export function aiPrompt(q: string, cands: number[]): string {
  const lines = cands.map((c, n) => {
    const f = S.files[c], d = (S.dirs[f[1]] || [''])[0] || ''
    return (n + 1) + '|' + f[0].slice(0, 60) + '|' + d.slice(0, 40) + '|' + (f[3] || '').toUpperCase() + '|' + fmt(f[2])
  })
  return '你是音乐推荐助手。下面是从用户本地曲库筛出的候选（编号|文件名|歌手或专辑目录|格式|大小）：\n'
    + lines.join('\n') + '\n\n用户需求：' + q
    + '\n\n请从候选中选出最符合的 5~10 个，只输出 JSON 数组，不要解释，格式：'
    + '[{"id":编号,"why":"一句中文理由"}]。只能使用上面出现过的编号，宁缺毋滥。'
}
export function aiExtract(text: string): any[] {
  let content = text
  try {
    const j = JSON.parse(text)
    if (j.choices && j.choices[0] && j.choices[0].message) {
      const m = j.choices[0].message
      content = (m.content && m.content.length ? m.content : m.reasoning_content) || ''
    } else if (j.error) {
      throw new Error(j.error.message || JSON.stringify(j.error))
    }
  } catch (e: any) {
    if (e && /模型|\[/.test(String(e.message || ''))) throw e
  }
  const a = content.indexOf('['), b = content.lastIndexOf(']')
  if (a < 0 || b < a) throw new Error('模型没有返回 JSON 数组')
  return JSON.parse(content.slice(a, b + 1))
}

export const AI_RAND = [
  '晚上安静的时候听，华语女声，人声要通透', '下雨天，适合一个人听的爵士', '开车路上，节奏感强的电子或摇滚',
  '周末下午，轻松的法语香颂或 Bossa Nova', '深夜加班，不吵的钢琴独奏', '想试音箱低频，鼓点扎实的器乐',
  '怀旧一下，90 年代港台男声经典', '古典入门，旋律好听的弦乐或钢琴', '山间清晨，清新自然的民谣原声',
  '运动时听，节奏欢快的流行歌', '想听现场感，演唱会实况', '安静读书时，氛围感强的 ambient',
  '冬日暖阳，温暖的民谣或乡村', '夏日傍晚，清爽的 City Pop', '想听大编制，交响乐或电影原声',
  '来点复古，七八十年代的欧美金曲', '深夜公路，迷幻或后摇', '轻松午后，木吉他或指弹',
  '想听人声细节，小音量也要清楚', '试试器材，动态大的录音', '一个人散步，悠闲的轻音乐',
  '厨房做饭时，轻快的拉丁或雷鬼', '睡前放松，慢节奏的民谣', '想看录音质量，找一张 DSD 名盘',
  '雨天咖啡馆，Lo-fi 或 Chillout', '旅行途中，世界音乐', '想听低音提琴，爵士三重奏',
  '工作专注，极简钢琴或白噪音', '节日氛围，轻松的圣诞专辑', '想听录音室气息，人声与吉他的小编制',
  '深夜电台，慢摇灵魂乐', '怀旧校园，青春时代的流行', '想听东方韵味，民乐或古风',
  '试试高音，女声清亮的专辑', '午后阳光，轻快的爵士人声', '想听黑胶味，老录音的爵士或蓝调',
  '早晨醒来，轻快的原声吉他', '长途大巴，舒缓的独立民谣', '想听合唱，人声层次丰富的专辑', '随便来点你挑的，别太吵',
]
export function aiRandomPrompt(): string {
  const last = localStorage.getItem('zy_ai_rand') || ''
  const pool = AI_RAND.filter(x => x !== last)
  const q = pool[Math.floor(Math.random() * pool.length)]
  localStorage.setItem('zy_ai_rand', q)
  return q
}

/* ---------- 主题 ---------- */
export type Theme = { acc: string; bg: string; card: string; fg: string }
export const THEME_DEF: Theme = { acc: '#5aa9ff', bg: '#080b10', card: '#131a22', fg: '#e9eff6' }
export const THEME_PRESETS: Record<string, Theme> = {
  blue: { acc: '#5aa9ff', bg: '#080b10', card: '#131a22', fg: '#e9eff6' },
  gold: { acc: '#e6b566', bg: '#0b0905', card: '#1a150c', fg: '#f2e7d2' },
  green: { acc: '#4ec9a0', bg: '#060d0a', card: '#11211a', fg: '#e4f2ea' },
  purple: { acc: '#b18cff', bg: '#0a0812', card: '#171226', fg: '#ece5ff' },
  red: { acc: '#ff6b6b', bg: '#0d0707', card: '#1d1113', fg: '#f5e6e6' },
  teal: { acc: '#5fd4d0', bg: '#061012', card: '#0f1e22', fg: '#e2f4f4' },
}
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
export function hex2rgb(h: string) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)] }
export function mixColor(a: string, b: string, t: number) {
  const A = hex2rgb(a), B = hex2rgb(b); let o = '#'
  for (let i = 0; i < 3; i++) {
    const v = Math.round(A[i] + (B[i] - A[i]) * t)
    o += ('0' + Math.max(0, Math.min(255, v)).toString(16)).slice(-2)
  }
  return o
}
export function themeLoad(): Theme {
  try {
    const j = JSON.parse(localStorage.getItem('zy_theme') || 'null')
    if (j && j.acc && j.bg && j.card && j.fg) return j
  } catch { /* */ }
  return { ...THEME_DEF }
}
export function applyTheme(t: Theme) {
  const r = document.documentElement.style
  const bg = parseColor(t && t.bg) || THEME_DEF.bg
  const card = parseColor(t && t.card) || THEME_DEF.card
  const fg = parseColor(t && t.fg) || THEME_DEF.fg
  const acc = parseColor(t && t.acc) || THEME_DEF.acc
  const dim = mixColor(fg, bg, 0.5)
  const line = mixColor(bg, fg, 0.14)
  const sets: Record<string, string> = {
    '--bg': bg, '--fg': fg, '--acc': acc, '--card': card, '--line': line, '--dim': dim,
    '--glow': mixColor(bg, acc, 0.18), '--chip-bg': mixColor(card, bg, 0.4),
    '--chip-on-1': mixColor(card, acc, 0.32), '--chip-on-2': mixColor(card, acc, 0.16),
    '--acc-ink': mixColor(acc, '#ffffff', 0.72), '--tab-dim': dim,
    '--background': bg, '--foreground': fg, '--surface': card, '--stage': card,
    '--muted-foreground': dim, '--faint': mixColor(fg, bg, 0.6),
    '--border': line, '--border-strong': mixColor(bg, fg, 0.24),
    '--brand': acc, '--ring': acc, '--glass-surface': card, '--muted': mixColor(card, bg, 0.35),
    '--popover': card, '--input': mixColor(bg, fg, 0.24), '--card-foreground': fg,
  }
  for (const k in sets) r.setProperty(k, sets[k])
}

/* ---------- 背景图片取色 ---------- */
function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map(v => ('0' + Math.max(0, Math.min(255, Math.round(v))).toString(16)).slice(-2)).join('')
}
function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2
  let h = 0, s = 0
  if (mx !== mn) {
    const d = mx - mn
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn)
    if (mx === r) h = (g - b) / d + (g < b ? 6 : 0)
    else if (mx === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h /= 6
  }
  return [h, s, l]
}
function hslToHex(h: number, s: number, l: number): string {
  const hue = (p: number, q: number, t: number) => {
    if (t < 0) t += 1
    if (t > 1) t -= 1
    if (t < 1 / 6) return p + (q - p) * 6 * t
    if (t < 1 / 2) return q
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
    return p
  }
  let r: number, g: number, b: number
  if (s === 0) { r = g = b = l } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s
    const p = 2 * l - q
    r = hue(p, q, h + 1 / 3); g = hue(p, q, h); b = hue(p, q, h - 1 / 3)
  }
  return rgbToHex(r * 255, g * 255, b * 255)
}
export function paletteOfImage(img: HTMLImageElement) {
  const c = document.createElement('canvas')
  c.width = 48; c.height = 48
  const x = c.getContext('2d')!
  x.drawImage(img, 0, 0, 48, 48)
  const d = x.getImageData(0, 0, 48, 48).data
  const bins: Record<string, { w: number; r: number; g: number; b: number; sat: number }> = {}
  let total = 0
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue
    const r = d[i], g = d[i + 1], b = d[i + 2]
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b)
    const lightness = (mx + mn) / 510
    if (lightness < 0.06 || lightness > 0.94) continue
    const sat = mx === 0 ? 0 : (mx - mn) / mx
    total++
    const key = (r >> 4) + ',' + (g >> 4) + ',' + (b >> 4)
    const wt = 1 + sat * 3 + (lightness > 0.2 && lightness < 0.8 ? 0.5 : 0)
    if (!bins[key]) bins[key] = { w: 0, r: 0, g: 0, b: 0, sat: 0 }
    const bin = bins[key]
    bin.w += wt; bin.r += r * wt; bin.g += g * wt; bin.b += b * wt; bin.sat += sat * wt
  }
  if (!total) return { dom: [120, 120, 120] as [number, number, number], sat: 0, hue: 0, light: 0.5 }
  let best: { w: number; r: number; g: number; b: number; sat: number } | null = null
  for (const k in bins) if (!best || bins[k].w > best.w) best = bins[k]
  const b0 = best!
  const dr = b0.r / b0.w, dg = b0.g / b0.w, db = b0.b / b0.w
  const hsl = rgbToHsl(dr, dg, db)
  return { dom: [dr, dg, db] as [number, number, number], sat: b0.sat / b0.w, hue: hsl[0], light: hsl[2] }
}
export function themeFromImage(img: HTMLImageElement): Theme {
  const p = paletteOfImage(img)
  const dom = rgbToHex(p.dom[0], p.dom[1], p.dom[2])
  const bg = mixColor(dom, '#05070a', 0.86)
  const card = mixColor(bg, dom, 0.2)
  const fg = mixColor(dom, '#ffffff', 0.93)
  const s = Math.min(0.85, Math.max(0.42, p.sat))
  const l = Math.min(0.68, Math.max(0.55, p.light + 0.1))
  const acc = hslToHex(p.hue, s, l)
  const t: Theme = { acc, bg, card, fg }
  localStorage.setItem('zy_theme', JSON.stringify(t))
  applyTheme(t)
  return t
}

/* 原生背景：按块读回 JPEG base64 */
export function readNativeBg(): string {
  try {
    if (!w.Zhao || !w.Zhao.bgChunk) return ''
    const parts: string[] = []
    for (let i = 0; i < 300; i++) {
      const s = w.Zhao.bgChunk(i)
      if (!s) break
      parts.push(s)
    }
    return parts.length ? 'data:image/jpeg;base64,' + parts.join('') : ''
  } catch { return '' }
}

/* 把图片缩到最长边 max，返回 JPEG dataURL */
export function shrinkImage(src: string, max = 720, quality = 0.78): Promise<{ data: string; img: HTMLImageElement }> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      try {
        const k = Math.min(1, max / Math.max(img.width, img.height))
        const c = document.createElement('canvas')
        c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k))
        const ctx = c.getContext('2d')!
        ctx.drawImage(img, 0, 0, c.width, c.height)
        resolve({ data: c.toDataURL('image/jpeg', quality), img })
      } catch (e) { reject(e) }
    }
    img.onerror = () => reject(new Error('图片读不出来'))
    img.src = src
  })
}
