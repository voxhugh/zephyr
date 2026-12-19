import type { DiscoverItem } from '../../../types'

export function pickBatch(pool: DiscoverItem[], n: number, seed: number): DiscoverItem[] {
  let s = seed >>> 0
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
  const shuffle = <T,>(a: T[]): T[] => {
    const arr = [...a]
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1))
      ;[arr[i], arr[j]] = [arr[j], arr[i]]
    }
    return arr
  }
  // 兜底热词无来源标签，直接洗牌
  if (!pool.some((d) => d.tag)) return shuffle(pool).slice(0, n)
  const groups = new Map<string, DiscoverItem[]>()
  for (const d of pool) {
    const g = groups.get(d.tag) || []
    g.push(d)
    groups.set(d.tag, g)
  }
  const lanes = [...groups.values()].map(shuffle)
  const out: DiscoverItem[] = []
  for (let i = 0; out.length < n; i++) {
    let added = false
    for (const lane of lanes) {
      if (i < lane.length && out.length < n) { out.push(lane[i]); added = true }
    }
    if (!added) break
  }
  return out
}
