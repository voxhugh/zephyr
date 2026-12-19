/** Exchange-rate provider with request coalescing and bounded fallback staleness. */
function createCurrencyService({ endpoints, cacheConfig, fallbackRates, getJSON, getFresh, setBounded, runInFlight }) {
const ratesCache = new Map()
const ratesInFlight = new Map()
async function getExchangeRates() {
  const entry = ratesCache.get('CNY')
  const cached = entry
    ? getFresh(ratesCache, 'CNY', entry.fallback ? cacheConfig.CACHE_TTL.ratesFallback : cacheConfig.CACHE_TTL.rates)
    : undefined
  if (cached) return cached
  return runInFlight(ratesInFlight, 'CNY', async () => {
    try {
      const data = await getJSON(endpoints.EXCHANGE_RATE_ENDPOINT, { retries: 1 })
      if (data && data.result === 'success' && data.rates) {
        setBounded(ratesCache, 'CNY', { data: data.rates, ts: Date.now() }, 2)
        return data.rates
      }
    } catch (e) {}
    // Briefly cache fallback rates to avoid repeated requests while offline.
    setBounded(ratesCache, 'CNY', { data: fallbackRates, ts: Date.now(), fallback: true }, 2)
    return fallbackRates
  })
}

  return { getExchangeRates }
}

module.exports = { createCurrencyService }
