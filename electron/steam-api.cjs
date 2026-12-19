/** Composition root for Steam services. */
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


/** Region-to-currency mappings and zero-decimal currencies. */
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



/** Remove legacy cache files older than the configured retention period. */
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
