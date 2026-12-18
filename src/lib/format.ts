import { CURRENCY_META } from './config'

/** 价格整数（分）格式化为本地货币字符串 */
export function formatPrice(price: { currency: string; initial: number; final: number; discount: number } | null): string {
  if (!price) return '—'
  const meta = CURRENCY_META[price.currency]
  const symbol = meta?.symbol || price.currency + ' '
  const divisor = meta?.zeroDecimal ? 1 : 100
  const amount = (price.final / divisor).toFixed(price.final % divisor === 0 ? 0 : 2)
  return `${symbol}${amount}`
}

/** 把价格换算到目标货币。汇率以 CNY 为基准（1 CNY = rates[X] X）。AUTO 或缺失返回 null */
export function convertPrice(
  price: { currency: string; final: number } | null,
  target: string,
  rates: Record<string, number> | null
): { currency: string; amount: number } | null {
  if (!price || !rates || !target || target === 'AUTO') return null
  const from = price.currency
  if (!from || from === target || !rates[from] || !rates[target]) return null
  const divisor = CURRENCY_META[from]?.zeroDecimal ? 1 : 100
  const major = price.final / divisor
  const cny = major / rates[from]      // 先归一到人民币
  return { currency: target, amount: cny * rates[target] } // 再换成目标货币
}

/** 格式化换算结果，形如「≈ ¥42.6」 */
export function formatConverted(c: { currency: string; amount: number } | null): string {
  if (!c) return ''
  const meta = CURRENCY_META[c.currency]
  const symbol = meta?.symbol || c.currency + ' '
  const decimals = meta?.zeroDecimal ? 0 : (c.amount % 1 === 0 ? 0 : 1)
  return `${symbol}${c.amount.toFixed(decimals)}`
}

/** 好评率 → 卡片金色分档：分数越高金色越浓，低分中性 */
export function scoreGrade(percent: number | null): 'hot' | 'good' | 'fair' | 'low' {
  if (percent == null) return 'low'
  if (percent >= 90) return 'hot'
  if (percent >= 80) return 'good'
  if (percent >= 70) return 'fair'
  return 'low'
}

/** 好评率档位 → 中文描述与颜色 */
export function reviewTier(percent: number | null, desc?: string): { label: string; tone: 'positive' | 'mixed' | 'negative' | 'unknown' } {
  if (percent === null) {
    if (!desc) return { label: '暂无评价', tone: 'unknown' }
    if (/Overwhelming|Very Positive|Mostly Positive|Positive/i.test(desc)) return { label: desc, tone: 'positive' }
    if (/Mixed/i.test(desc)) return { label: '褒贬不一', tone: 'mixed' }
    if (/Negative/i.test(desc)) return { label: '多半差评', tone: 'negative' }
    return { label: desc, tone: 'unknown' }
  }
  if (percent >= 80) return { label: `好评如潮 · ${percent}%`, tone: 'positive' }
  if (percent >= 70) return { label: `特别好评 · ${percent}%`, tone: 'positive' }
  if (percent >= 60) return { label: `多半好评 · ${percent}%`, tone: 'positive' }
  if (percent >= 40) return { label: `褒贬不一 · ${percent}%`, tone: 'mixed' }
  return { label: `多半差评 · ${percent}%`, tone: 'negative' }
}
