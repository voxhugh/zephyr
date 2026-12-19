/** Application and Steam-domain data that is not a URL or transport policy. */
const CC_CURRENCY = {
  CN: 'CNY', US: 'USD', HK: 'HKD', TW: 'TWD', JP: 'JPY',
  GB: 'GBP', DE: 'EUR', FR: 'EUR', KR: 'KRW', CA: 'CAD', AU: 'AUD', BR: 'BRL', RU: 'RUB',
}
const ZERO_DECIMAL = new Set(['JPY', 'KRW', 'TWD'])
const FALLBACK_RATES = {
  CNY: 1, USD: 0.149, HKD: 1.167, TWD: 4.941,
  JPY: 24.15, GBP: 0.1166, EUR: 0.1392, KRW: 200.6,
}
const DETAIL_FILTERS = {
  base: ['basic', 'price_overview', 'genres', 'release_date', 'developers', 'metacritic', 'achievements', 'platforms'],
  media: ['screenshots', 'movies'],
}
const STORE_REGION_FALLBACK = ['HK', 'US', 'CN', 'JP']
const STEAM_ID64_BASE = '76561197960265728'
const LEGACY_CACHE_FILES = ['library-cache.json', 'localized-names.json']
const STEAM_INSTALL_ROOTS = ['D:\\Steam', 'C:\\Program Files (x86)\\Steam', 'C:\\Program Files\\Steam']
const LEGACY_USERDATA_DIR = 'steam-vault'
module.exports = {
  CC_CURRENCY, ZERO_DECIMAL, FALLBACK_RATES, DETAIL_FILTERS,
  STORE_REGION_FALLBACK, STEAM_ID64_BASE, LEGACY_CACHE_FILES,
  STEAM_INSTALL_ROOTS, LEGACY_USERDATA_DIR,
}
