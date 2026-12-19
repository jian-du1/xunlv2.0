import { describe, expect, it } from 'vitest'
import { buildIndex, clearIndexCache, emptyFilter } from '../data'
import { search, warmSearch } from '../search'
import type { RawIndex } from '../types'

function sample(): RawIndex {
  return {
    dirs: [
      ['周杰伦 - 范特西', 'd1', -1],
      ['林俊杰 - 江南', 'd2', -1],
    ],
    files: [
      ['晴天.mp3', 0, 5_000_000, 'mp3', 'f1', 0],
      ['七里香-周杰伦.flac', 0, 30_000_000, 'flac', 'f2', 0],
      ['江南.mp3', 1, 4_000_000, 'mp3', 'f3', 0],
    ],
    tracks: [['晴天', 0, 3, 269]],
    pinyin: {
      周: 'zhou', 杰: 'jie', 伦: 'lun', 晴: 'qing', 天: 'tian',
      范: 'fan', 特: 'te', 西: 'xi', 林: 'lin', 俊: 'jun',
      七: 'qi', 里: 'li', 香: 'xiang', 江: 'jiang', 南: 'nan',
    },
    t2s: { 倫: '伦', 傑: '杰', 範: '范' },
  }
}

describe('search', () => {
  it('finds tracks even when no filename matches and respects the source category', () => {
    const raw = sample()
    raw.tracks = [['獨奏', 0, 1, 120]]
    raw.files[0][5] = 2 << 10
    const ix = buildIndex(raw)
    expect(search(ix, '獨奏')).toEqual([{ kind: 'track', index: 0 }])
    expect(search(ix, '獨奏', { ...emptyFilter(), fmt: [1] })).toEqual([])
  })

  it('filters before limiting ranked files', () => {
    const raw = sample()
    raw.files = Array.from({ length: 81 }, (_, i) =>
      ['Live.flac', 0, 100, 'flac', String(i), (i === 80 ? 1 : 3) << 10])
    const ix = buildIndex(raw)
    expect(search(ix, 'Live')).toHaveLength(80)
    expect(search(ix, 'Live', { ...emptyFilter(), fmt: [1] })).toEqual([{ kind: 'file', index: 80 }])
  })

  it('matches Chinese by pinyin full and initials', () => {
    const ix = buildIndex(sample())
    expect(search(ix, 'qingtian').some(h => h.kind === 'file' && h.index === 0)).toBe(true)
    expect(search(ix, 'qt').some(h => h.kind === 'file' && h.index === 0)).toBe(true)
    expect(search(ix, 'zhoujielun').some(h => h.kind === 'file' && h.index === 1)).toBe(true)
  })

  it('folds traditional Chinese', () => {
    const ix = buildIndex(sample())
    expect(search(ix, '周傑倫').length).toBeGreaterThan(0)
  })

  it('matches by directory path and multi-token', () => {
    const ix = buildIndex(sample())
    expect(search(ix, 'qilixiang').some(h => h.kind === 'file' && h.index === 1)).toBe(true)
    expect(search(ix, '周杰伦 晴天').some(h => h.kind === 'file' && h.index === 0)).toBe(true)
  })

  it('returns nothing for empty query', () => {
    const ix = buildIndex(sample())
    expect(search(ix, '   ')).toEqual([])
  })

  it('warms caches asynchronously and still searches correctly', async () => {
    const ix = buildIndex(sample())
    const stop = warmSearch(ix)
    await new Promise(r => setTimeout(r, 50))
    stop()
    expect(search(ix, 'jiangnan').some(h => h.kind === 'file' && h.index === 2)).toBe(true)
  })

  it('buildIndex caches per raw object without cross-hitting different raws', () => {
    clearIndexCache()
    const rawA = sample()
    const a = buildIndex(rawA)
    expect(buildIndex(rawA)).toBe(a)
    expect(a.dirPath[0]).toBe('/周杰伦 - 范特西')
    expect(a.dirCount[0]).toBe(2)

    // 首尾与长度相同、仅中间项不同：不能命中同一个缓存
    const rawB = sample()
    rawB.files[1] = ['七里香-周杰伦2.flac', 0, 30_000_000, 'flac', 'f2', 0]
    const b = buildIndex(rawB)
    expect(b).not.toBe(a)
    expect(b.files[1][0]).toBe('七里香-周杰伦2.flac')
    expect(a.files[1][0]).toBe('七里香-周杰伦.flac')
    clearIndexCache()
  })
})
