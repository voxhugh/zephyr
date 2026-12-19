/**
 * Steam 业务服务入口。
 * 网络传输、代理和缓存基础能力位于 infrastructure/，此文件只编排 Steam 业务。
 */
const { app } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const endpoints = require('./config/endpoints.cjs')
const cacheConfig = require('./config/cache.cjs')
const appConfig = require('./config/app.cjs')
const networkConfig = require('./config/network.cjs')
const { applyProxy } = require('./infrastructure/proxy-manager.cjs')
const { getJSON, getText } = require('./infrastructure/http-client.cjs')
const { getFresh, setBounded, runInFlight } = require('./infrastructure/cache-manager.cjs')
const { parseSearchHtml } = require('./parsers/search.parser.cjs')
const { normalizeDetails } = require('./parsers/details.parser.cjs')
const { parseReviews, parseUserTags, parseSsrStoreItems } = require('./parsers/store.parser.cjs')
const { createSearchService } = require('./services/search.service.cjs')
const { createDetailsService } = require('./services/details.service.cjs')
const { createStoreMetaService } = require('./services/store-meta.service.cjs')
const { createWishlistService } = require('./services/wishlist.service.cjs')
const { createDiscoverService } = require('./services/discover.service.cjs')
const { createCurrencyService } = require('./services/currency.service.cjs')


/** 区域 → 币种码 / 无小数位币种：统一在 config 维护 */
const { CC_CURRENCY, ZERO_DECIMAL } = appConfig
const { searchStore } = createSearchService({
  endpoints,
  cacheConfig,
  currencyByRegion: CC_CURRENCY,
  zeroDecimalCurrencies: ZERO_DECIMAL,
  getJSON,
  getText,
  parseSearchHtml,
  getFresh,
  setBounded,
  runInFlight,
})
const { getAppDetails } = createDetailsService({
  endpoints,
  cacheConfig,
  detailFiltersConfig: appConfig.DETAIL_FILTERS,
  getJSON,
  normalizeDetails,
  getFresh,
  setBounded,
})
const { fetchStoreHtml, getStoreMeta } = createStoreMetaService({
  endpoints,
  appConfig,
  cacheConfig,
  getJSON,
  getText,
  parseReviews,
  parseUserTags,
  getFresh,
  setBounded,
})
const { getWishlist } = createWishlistService({
  endpoints,
  cacheConfig,
  networkConfig,
  getJSON,
  getText,
  parseSsrStoreItems,
  currencyByRegion: CC_CURRENCY,
  getFresh,
  setBounded,
  runInFlight,
})
const { getDiscover } = createDiscoverService({
  endpoints,
  cacheConfig,
  getJSON,
  parseSearchHtml,
  zeroDecimalCurrencies: ZERO_DECIMAL,
  getFresh,
  setBounded,
  runInFlight,
})
const { getExchangeRates } = createCurrencyService({
  endpoints,
  cacheConfig,
  fallbackRates: appConfig.FALLBACK_RATES,
  getJSON,
  getFresh,
  setBounded,
  runInFlight,
})

/* 用户库存/成就实现已归档到 archive/library-core/steam-api-with-library.cjs，默认构建不再包含。 */

/** 启动时清理旧模块遗留缓存：超过 30 天未更新的缓存文件删除 */
function cleanupCaches() {
  const maxAge = cacheConfig.CACHE_TTL.staleCleanup
  const now = Date.now()
  try {
    const dir = app.getPath('userData')
    for (const name of appConfig.LEGACY_CACHE_FILES) {
      try {
        const f = path.join(dir, name)
        if (!fs.existsSync(f)) continue
        if (now - fs.statSync(f).mtimeMs > maxAge) fs.unlinkSync(f)
      } catch (e) {}
    }
  } catch (e) {}
}

module.exports = {
  applyProxy,
  cleanupCaches,
  searchStore,
  getAppDetails,
  getStoreMeta,
  fetchStoreHtml,
  parseUserTags,
  parseReviews,
  getExchangeRates,
  getWishlist,
  getDiscover,
}
