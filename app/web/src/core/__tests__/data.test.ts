import { describe, expect, it } from 'vitest'
import { browse, decodeCat, emptyFilter, filterActive, filterHits, passesFilter, CAT_NAMES } from '../data'
import type { RawIndex } from '../types'

function raw(): RawIndex {
  const dirs: RawIndex['dirs'] = [['A', 'd1', -1], ['B', 'd2', -1]]
  // fmt<<10 | spec<<7 | region<<4 | kind
  const cat = (fmt: number, spec: number, region: number, kind: number) =>
    (fmt << 10) | (spec << 7) | (region << 4) | kind
  return {
    dirs,
    files: [
      ['a.flac', 0, 10, 'flac', 'f1', cat(2, 3, 1, 1)],
      ['cover.jpg', 0, 1, 'jpg', 'f2', cat(2, 3, 1, 1)],
      ['b.mp3', 1, 5, 'mp3', 'f3', cat(3, 3, 2, 2)],
      ['c.dsf', 1, 100, 'dsf', 'f4', cat(2, 1, 1, 1)],
    ],
    tracks: [],
    pinyin: {},
    t2s: {},
  }
}

describe('data/filter/browse', () => {
  it('decodes category bits', () => {
    expect(decodeCat((2 << 10) | (3 << 7) | (1 << 4) | 1)).toEqual({ fmt: 2, spec: 3, region: 1, kind: 1 })
  })

  it('filters by selected dimensions', () => {
    const f = { ...emptyFilter(), fmt: [2] }
    expect(filterActive(f)).toBe(true)
    expect(passesFilter((2 << 10) | (1 << 7) | (1 << 4) | 1, f)).toBe(true)
    expect(passesFilter((3 << 10), f)).toBe(false)
  })

  it('browse skips non-audio and applies filter', () => {
    const ix = { ...raw(), dirPath: ['/A', '/B'], dirCount: [2, 2], catCount: { fmt: {}, spec: {}, region: {}, kind: {} } }
    const hits = browse(ix, { ...emptyFilter(), fmt: [2] })
    expect(hits.map(h => h.index).sort()).toEqual([0, 3])
    expect(browse(ix, emptyFilter())).toEqual([])
  })

  it('filterHits only filters file hits', () => {
    const ix = { ...raw(), dirPath: ['/A', '/B'], dirCount: [2, 2], catCount: { fmt: {}, spec: {}, region: {}, kind: {} } }
    const hits = filterHits(ix, [{ kind: 'dir', index: 0 }, { kind: 'file', index: 0 }, { kind: 'file', index: 2 }], { ...emptyFilter(), fmt: [2] })
    expect(hits).toEqual([{ kind: 'dir', index: 0 }, { kind: 'file', index: 0 }])
  })

  it('exposes category labels', () => {
    expect(CAT_NAMES.fmt[1]).toBe('单轨无损')
  })
})
