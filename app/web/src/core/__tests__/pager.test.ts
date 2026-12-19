import { expect, it } from 'vitest'
import { pagerPosition, swipeTarget } from '../pager'

it('连续横滑从过渡中的位置接手', () => {
  expect(pagerPosition(-256, -12, 400, 3)).toBe(-268)
  expect(pagerPosition(-550, 20, 400, 3)).toBe(-530)
})

it('只有超出首尾边界的距离才衰减', () => {
  expect(pagerPosition(-20, 60, 400, 3)).toBe(10)
  expect(pagerPosition(-780, -60, 400, 3)).toBe(-810)
})

it('短距离快划切页，慢拖和轻微抖动回位', () => {
  expect(swipeTarget(1, -48, 400, 70, 3)).toBe(2)
  expect(swipeTarget(1, 48, 400, 70, 3)).toBe(0)
  expect(swipeTarget(1, 48, 400, 250, 3)).toBe(1)
  expect(swipeTarget(1, 20, 400, 18, 3)).toBe(1)
})

it('慢拖超过五分之一屏切一页，首尾不越界', () => {
  expect(swipeTarget(1, 81, 400, 500, 3)).toBe(0)
  expect(swipeTarget(0, 200, 400, 300, 3)).toBe(0)
  expect(swipeTarget(2, -200, 400, 300, 3)).toBe(2)
})
