// 从当前屏幕位置接手未结束的过渡，只有越过首尾页的部分才施加阻尼。
export function pagerPosition(left: number, dx: number, width: number, count: number) {
  const x = left + dx
  const min = -(count - 1) * width
  if (x > 0) return x * 0.25
  if (x < min) return min + (x - min) * 0.25
  return x
}

export function swipeTarget(index: number, dx: number, width: number, elapsed: number, count: number) {
  const distance = Math.abs(dx)
  // 快划仍需足够的水平位移，避免轻触抖动触发翻页。
  const flick = distance >= Math.max(32, width * 0.08) && elapsed > 0 && distance / elapsed >= 0.55
  if (!flick && distance <= width * 0.2) return index
  return Math.max(0, Math.min(count - 1, index - Math.sign(dx)))
}
