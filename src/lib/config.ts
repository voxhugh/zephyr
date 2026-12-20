/** Shared renderer configuration and external URL builders. */
import type { DiscoverItem, Settings } from '../types'
import steamResources from '../../shared/steam-resources.json'
import projectResources from '../../shared/project-resources.json'


const { steamStoreOrigin: STEAM_STORE_ORIGIN, steamCdnOrigin: STEAM_CDN_ORIGIN, steamCapsulePath: STEAM_CAPSULE_PATH } = steamResources
const { projectHomeUrl: PROJECT_HOME_URL } = projectResources


export const urls = {
  storePage: (appid: number | string) => `${STEAM_STORE_ORIGIN}/app/${appid}/`,
  officialWishlist: () => `${STEAM_STORE_ORIGIN}/wishlist/`,
  headerImage: (appid: number | string) => `${STEAM_CDN_ORIGIN}${STEAM_CAPSULE_PATH}/${appid}/header.jpg`,
  projectHome: () => PROJECT_HOME_URL,
}

/** Currency display metadata and minor-unit rules. */
export const CURRENCY_META: Record<string, { symbol: string; label: string; zeroDecimal?: boolean }> = {
  CNY: { symbol: '¥', label: '人民币 CNY' },
  USD: { symbol: '$', label: '美元 USD' },
  HKD: { symbol: 'HK$', label: '港币 HKD' },
  TWD: { symbol: 'NT$', label: '新台币 TWD', zeroDecimal: true },
  JPY: { symbol: 'JP¥', label: '日元 JPY', zeroDecimal: true },
  GBP: { symbol: '£', label: '英镑 GBP' },
  EUR: { symbol: '€', label: '欧元 EUR' },
  KRW: { symbol: '₩', label: '韩元 KRW', zeroDecimal: true },
}

/** Fallback suggestions used when Steam discovery is unavailable. */
export const FALLBACK_DISCOVER: DiscoverItem[] = [
  'Elden Ring', 'Baldur\'s Gate 3', 'Hades II', 'Cyberpunk 2077', 'Stardew Valley', 'Black Myth',
].map((name) => ({ appid: 0, name, image: '', tag: '' }))


export const DEFAULT_SETTINGS: Settings = {
  steamId: '', cc: 'CN', lang: 'schinese', targetCurrency: 'AUTO',
  proxy: 'system', customProxy: '',
  showMedia: false, autoCheckUpdates: true, theme: 'geek',
}
