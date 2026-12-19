/**
 * 前端外部依赖配置（单一数据源）
 * ------------------------------------------------------------------
 * 前端渲染进程用到的外部 URL 模板、币种显示元信息、兜底探索词、
 * 默认设置集中在此。业务组件只引用这里的常量/构造函数，
 * 不散落域名、符号表或写死的热词。
 */
import type { DiscoverItem, Settings } from '../types'
import steamResources from '../../shared/steam-resources.json'

/** Steam 服务域名（与 electron/config.cjs 保持一致） */
const { steamStoreOrigin: STEAM_STORE_ORIGIN, steamCdnOrigin: STEAM_CDN_ORIGIN, steamCapsulePath: STEAM_CAPSULE_PATH } = steamResources

/** 前端用到的 URL 构造函数 */
export const urls = {
  storePage: (appid: number | string) => `${STEAM_STORE_ORIGIN}/app/${appid}/`,
  officialWishlist: () => `${STEAM_STORE_ORIGIN}/wishlist/`,
  headerImage: (appid: number | string) => `${STEAM_CDN_ORIGIN}${STEAM_CAPSULE_PATH}/${appid}/header.jpg`,
}

/** 币种显示元信息：符号、是否无小数位、中文名 */
export const CURRENCY_META: Record<string, { symbol: string; label: string; zeroDecimal?: boolean }> = {
  CNY: { symbol: '¥', label: '人民币 CNY' },
  USD: { symbol: '$', label: '美元 USD' },
  HKD: { symbol: 'HK$', label: '港币 HKD' },
  TWD: { symbol: 'NT$', label: '新台币 TWD' },
  JPY: { symbol: '¥', label: '日元 JPY', zeroDecimal: true },
  GBP: { symbol: '£', label: '英镑 GBP' },
  EUR: { symbol: '€', label: '欧元 EUR' },
  KRW: { symbol: '₩', label: '韩元 KRW', zeroDecimal: true },
}

/** 探索区兜底：Steam 发现接口失败时的固定热词 */
export const FALLBACK_DISCOVER: DiscoverItem[] = [
  'Elden Ring', 'Baldur\'s Gate 3', 'Hades II', 'Cyberpunk 2077', 'Stardew Valley', 'Black Myth',
].map((name) => ({ appid: 0, name, image: '', tag: '' }))

/** 默认设置 */
export const DEFAULT_SETTINGS: Settings = {
  steamId: '', cc: 'CN', lang: 'schinese', targetCurrency: 'AUTO',
  proxy: 'system', customProxy: '',
  showMedia: false, theme: 'geek',
}
