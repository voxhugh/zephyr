/** HTTP transport defaults. Proxy selection is implemented by infrastructure/proxy-manager.cjs. */
const HTTP_HEADERS = {
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
  acceptLanguage: 'en-US,en;q=0.9',
  ageGateCookie: 'birthtime=283993201; lastagecheckage=1-January-1979; wants_mature_content=1; mature_content=1',
}
const NETWORK = { timeoutMs: 20000, retryBaseDelayMs: 500, retryCount: 1 }
const STORE_META_TIMEOUT_MS = 12000
const DISCOVER_TIMEOUT_MS = 8000
const SEARCH_TIMEOUT_MS = 8000
const WISHLIST_DETAIL_CONCURRENCY = 8
module.exports = {
  HTTP_HEADERS, NETWORK, STORE_META_TIMEOUT_MS,
  DISCOVER_TIMEOUT_MS, SEARCH_TIMEOUT_MS, WISHLIST_DETAIL_CONCURRENCY,
}
