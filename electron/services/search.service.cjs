/** Steam store search orchestration. Network and parsing are injected dependencies. */
function createSearchService({
  endpoints, cacheConfig, currencyByRegion, networkConfig,
  getJSON, getText, parseSearchHtml, getFresh, setBounded, runInFlight,
}) {
  const searchCache = new Map()
  const searchInFlight = new Map()
async function searchStore(term, cc = 'CN', lang = 'schinese') {
  const normalizedTerm = String(term || '').trim()
  if (!normalizedTerm) return { total: 0, items: [] }
  const cacheKey = `${normalizedTerm.toLocaleLowerCase()}|${cc}|${lang}`
  const cached = getFresh(searchCache, cacheKey, cacheConfig.CACHE_TTL.search)
  if (cached) return cached
  return runInFlight(searchInFlight, cacheKey, async () => {
  const currency = currencyByRegion[cc] || 'USD'
  try {
    const url = endpoints.urls.searchPage(normalizedTerm, cc, lang)
    const html = await getText(url, { retries: 0, timeoutMs: networkConfig.SEARCH_TIMEOUT_MS })
    const items = parseSearchHtml(html, currency)
    if (items.length > 0) {
      const data = { total: items.length, items }
      setBounded(searchCache, cacheKey, { ts: Date.now(), data }, cacheConfig.CACHE_MAX_ENTRIES)
      return data
    }
  } catch (e) { /* Fall back to the store search API. */ }

  // The store search API is less localized but more reliable.
  const url = endpoints.urls.storeSearch(normalizedTerm, lang, cc)
  const data = await getJSON(url, { retries: 0, timeoutMs: networkConfig.SEARCH_TIMEOUT_MS })
  const items = (data.items || [])
    .filter((it) => it.type === 'app' || it.id)
    .map((it) => ({
      appid: it.id,
      name: it.name,
      price: it.price
        ? {
            currency: it.price.currency,
            initial: it.price.initial,
            final: it.price.final,
            discount: it.price.discount_percent || 0,
          }
        : null,
      image: it.tiny_image || '',
      percent: null,
      platforms: it.platforms || {},
    }))
  const result = { total: data.total || 0, items }
  if (result.total > 0) setBounded(searchCache, cacheKey, { ts: Date.now(), data: result }, cacheConfig.CACHE_MAX_ENTRIES)
  return result
  })
}


  return { searchStore }
}

module.exports = { createSearchService }
