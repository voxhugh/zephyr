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
const { parseReviews, parseUserTags, parseSsrStoreItems, reviewMatchFromTooltip } = require('./parsers/store.parser.cjs')
const { createSearchService } = require('./services/search.service.cjs')
const { createDetailsService } = require('./services/details.service.cjs')
const { createStoreMetaService } = require('./services/store-meta.service.cjs')
const { createWishlistService } = require('./services/wishlist.service.cjs')
const { createDiscoverService } = require('./services/discover.service.cjs')
const { createCurrencyService } = require('./services/currency.service.cjs')

const { CC_CURRENCY, ZERO_DECIMAL } = appConfig
const { searchStore } = createSearchService({
  endpoints, cacheConfig, currencyByRegion: CC_CURRENCY, zeroDecimalCurrencies: ZERO_DECIMAL,
  getJSON, getText,
  parseSearchHtml: (html, currency, zeroDecimal) => parseSearchHtml(html, currency, zeroDecimal, reviewMatchFromTooltip),
  getFresh, setBounded, runInFlight,
})
const { getAppDetails } = createDetailsService({
  endpoints, cacheConfig, detailFiltersConfig: appConfig.DETAIL_FILTERS,
  getJSON, normalizeDetails, getFresh, setBounded,
})
const { fetchStoreHtml, getStoreMeta, getStoreReviews, getUserTags } = createStoreMetaService({
  endpoints, appConfig, cacheConfig, networkConfig,
  getJSON, getText, parseReviews, parseUserTags, getFresh, setBounded,
})
const { getWishlist } = createWishlistService({
  endpoints, cacheConfig, networkConfig, getJSON, getText, parseSsrStoreItems,
  currencyByRegion: CC_CURRENCY, getFresh, setBounded, runInFlight,
})
const { getDiscover } = createDiscoverService({
  endpoints, cacheConfig, getJSON, parseSearchHtml,
  zeroDecimalCurrencies: ZERO_DECIMAL, getFresh, setBounded, runInFlight,
})
const { getExchangeRates } = createCurrencyService({
  endpoints, cacheConfig, fallbackRates: appConfig.FALLBACK_RATES,
  getJSON, getFresh, setBounded, runInFlight,
})

function cleanupCaches() {
  const maxAge = cacheConfig.CACHE_TTL.staleCleanup
  const now = Date.now()
  try {
    const dir = app.getPath('userData')
    for (const name of appConfig.LEGACY_CACHE_FILES) {
      try {
        const file = path.join(dir, name)
        if (!fs.existsSync(file)) continue
        if (now - fs.statSync(file).mtimeMs > maxAge) fs.unlinkSync(file)
      } catch {}
    }
  } catch {}
}

module.exports = {
  applyProxy, cleanupCaches, searchStore, getAppDetails, getStoreMeta, getStoreReviews, getUserTags,
  fetchStoreHtml, parseUserTags, parseReviews, getExchangeRates, getWishlist, getDiscover,
}
