import { CURRENCY_META } from './config'

/** Format a minor-unit price using its currency metadata. */
export function formatPrice(price: { currency: string; initial: number; final: number; discount: number } | null): string {
  if (!price) return '—'
  const meta = CURRENCY_META[price.currency]
  const symbol = meta?.symbol || price.currency + ' '
  const divisor = meta?.zeroDecimal ? 1 : 100
  const amount = (price.final / divisor).toFixed(price.final % divisor === 0 ? 0 : 2)
  return `${symbol}${amount}`
}

/** Convert a price using rates normalized against CNY; return null when unavailable. */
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
  const cny = major / rates[from]      // Normalize to CNY.
  return { currency: target, amount: cny * rates[target] } // Convert to the target currency.
}

/** Format a converted amount for display. */
export function formatConverted(c: { currency: string; amount: number } | null): string {
  if (!c) return ''
  const meta = CURRENCY_META[c.currency]
  const symbol = meta?.symbol || c.currency + ' '
  const decimals = meta?.zeroDecimal ? 0 : (c.amount % 1 === 0 ? 0 : 1)
  return `${symbol}${c.amount.toFixed(decimals)}`
}

/** Map a review percentage to its visual grade. */
export function scoreGrade(percent: number | null): 'hot' | 'good' | 'fair' | 'low' {
  if (percent == null) return 'low'
  if (percent >= 90) return 'hot'
  if (percent >= 80) return 'good'
  if (percent >= 70) return 'fair'
  return 'low'
}

/** Map a review percentage to its localized label and tone. */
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
