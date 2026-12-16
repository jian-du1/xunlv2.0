/* 寻律 2.0 — AI 推荐：候选筛选、提示词、解析 */
import { decodeCat, fmtSize } from './data'
import { httpPost } from './native'
import { search } from './search'
import type { LibraryIndex } from './types'

export interface AiConfig { url: string; key: string; model: string }

const KS = { url: 'xunlv_ai_url', key: 'xunlv_ai_key', model: 'xunlv_ai_model' }
export const DEFAULT_AI_URL = 'https://api.deepseek.com/v1/chat/completions'

export function readAiConfig(): AiConfig {
  return {
    url: localStorage.getItem(KS.url) || DEFAULT_AI_URL,
    key: localStorage.getItem(KS.key) || '',
    model: localStorage.getItem(KS.model) || 'deepseek-chat',
  }
}

export function writeAiConfig(cfg: AiConfig): void {
  localStorage.setItem(KS.url, cfg.url.trim())
  localStorage.setItem(KS.key, cfg.key.trim())
  localStorage.setItem(KS.model, cfg.model.trim())
}

export function clearAiConfig(): void {
  localStorage.removeItem(KS.url)
  localStorage.removeItem(KS.key)
  localStorage.removeItem(KS.model)
}

function shuffled<T>(arr: T[]): T[] {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function candidateFiles(index: LibraryIndex, query: string, max = 80): number[] {
  const out: number[] = []
  const seen = new Set<number>()
  for (const hit of search(index, query)) {
    if (hit.kind !== 'file' || seen.has(hit.index)) continue
    seen.add(hit.index)
    out.push(hit.index)
    if (out.length >= 60) break
  }
  if (out.length < 40) {
    const pool: number[] = []
    for (let i = 0; i < index.files.length && pool.length < 3000; i++) {
      const d = decodeCat(index.files[i][5] || 0)
      if ((d.spec === 1 && d.fmt === 2) || d.fmt === 1) pool.push(i)
    }
    const usedDirs = new Set<number>()
    const albumPicks: number[] = []
    for (const i of shuffled(pool)) {
      const dir = index.files[i][1]
      if (usedDirs.has(dir)) continue
      usedDirs.add(dir)
      albumPicks.push(i)
      if (albumPicks.length >= 40) break
    }
    for (const i of albumPicks) {
      if (out.length >= max) break
      if (!seen.has(i)) { seen.add(i); out.push(i) }
    }
  }
  return out.slice(0, max)
}

export function buildPrompt(index: LibraryIndex, query: string, cands: number[]): string {
  const lines = cands.map((ci, n) => {
    const f = index.files[ci]
    const dir = (index.dirs[f[1]] || [''])[0] || ''
    return (n + 1) + '|' + f[0].slice(0, 60) + '|' + dir.slice(0, 40) + '|'
      + (f[3] || '').toUpperCase() + '|' + fmtSize(f[2])
  })
  return '你是音乐推荐助手。下面是从用户本地曲库筛出的候选（编号|文件名|歌手或专辑目录|格式|大小）：\n'
    + lines.join('\n') + '\n\n用户需求：' + query
    + '\n\n请从候选中选出最符合的 5~10 个，只输出 JSON 数组，不要解释，格式：'
    + '[{"id":编号,"why":"一句中文理由"}]。只能使用上面出现过的编号，宁缺毋滥。'
}

export interface AiPick { id: number; why: string }

export function parsePicks(text: string): AiPick[] {
  let content = text
  try {
    const j = JSON.parse(text)
    if (j && j.choices && j.choices[0] && j.choices[0].message) {
      const m = j.choices[0].message
      content = (m.content && m.content.length ? m.content : m.reasoning_content) || ''
    } else if (j && j.error) {
      throw new Error(j.error.message || JSON.stringify(j.error))
    }
  } catch (e) {
    if (e instanceof Error && /模型|\[/.test(e.message)) throw e
  }
  const a = content.indexOf('['), b = content.lastIndexOf(']')
  if (a < 0 || b < a) throw new Error('模型没有返回 JSON 数组')
  const arr = JSON.parse(content.slice(a, b + 1))
  if (!Array.isArray(arr)) throw new Error('模型返回格式不对')
  return arr
    .map((p: any) => ({ id: parseInt(p && p.id, 10), why: String((p && p.why) || '').slice(0, 80) }))
    .filter(p => Number.isFinite(p.id))
}

export async function requestAi(cfg: AiConfig, prompt: string, seed: number): Promise<string> {
  const body = JSON.stringify({
    model: cfg.model, stream: false, temperature: 0.9,
    messages: [
      { role: 'system', content: '你是音乐推荐助手，只输出 JSON。' },
      { role: 'user', content: prompt + '\n\n（随机种子 ' + seed + '：在符合需求的候选里换着挑，每次尽量给出不同组合。）' },
    ],
  })
  return httpPost(cfg.url, 'Authorization: Bearer ' + cfg.key, body)
}

export function resolvePicks(picks: AiPick[], cands: number[]): { file: number; why: string }[] {
  const out: { file: number; why: string }[] = []
  const seen = new Set<number>()
  for (const p of picks) {
    if (!(p.id >= 1 && p.id <= cands.length)) continue
    const file = cands[p.id - 1]
    if (seen.has(file)) continue
    seen.add(file)
    out.push({ file, why: p.why })
  }
  return out
}

export const QUICK_PROMPTS = [
  '晚上想听点安静的华语女声', '适合试低频的器乐', '人声发烧，女声为主',
  '适合散步听的轻松音乐', '下雨天的爵士乐', '适合深夜听的钢琴独奏',
]

export const RANDOM_PROMPTS = [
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

export function randomPrompt(): string {
  const last = localStorage.getItem('xunlv_ai_last') || ''
  const pool = RANDOM_PROMPTS.filter(x => x !== last)
  const q = pool[Math.floor(Math.random() * pool.length)]
  localStorage.setItem('xunlv_ai_last', q)
  return q
}
