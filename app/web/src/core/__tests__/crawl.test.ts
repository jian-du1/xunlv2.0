import { describe, expect, it } from 'vitest'
import { parseShareLink } from '../crawl'

describe('parseShareLink', () => {
  it('parses share link path, linkID param and bare id', () => {
    expect(parseShareLink('https://yun.139.com/shareweb/#/w/i/2uETPeEvKcMpi')).toBe('2uETPeEvKcMpi')
    expect(parseShareLink('https://x/y?linkID=AbCd1234')).toBe('AbCd1234')
    expect(parseShareLink('AbCd1234EfGh')).toBe('AbCd1234EfGh')
    expect(parseShareLink('')).toBe('')
  })
})
