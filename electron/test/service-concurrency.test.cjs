const test = require('node:test')
const assert = require('node:assert/strict')
const { shouldRetry } = require('../infrastructure/http-client.cjs')
const { mapLimit } = require('../services/wishlist.service.cjs')
const { createSearchService } = require('../services/search.service.cjs')

test('retries transient HTTP statuses and network errors, but not rate limits', () => {
  assert.equal(shouldRetry(408), true)
  assert.equal(shouldRetry(429), false)
  assert.equal(shouldRetry(403), false)
  assert.equal(shouldRetry(503), true)
  assert.equal(shouldRetry(undefined, new Error('network')), true)
  assert.equal(shouldRetry(undefined, null), false)
})

test('wishlist concurrency pool respects its limit and preserves item order', async () => {
  let active = 0
  let peak = 0
  const result = await mapLimit([30, 10, 20, 5], 2, async (delay) => {
    active++
    peak = Math.max(peak, active)
    await new Promise((resolve) => setTimeout(resolve, delay))
    active--
    return delay * 2
  })
  assert.equal(peak, 2)
  assert.deepEqual(result, [60, 20, 40, 10])
})

test('wishlist concurrency pool isolates individual item failures', async () => {
  const result = await mapLimit([1, 2, 3], 2, async (value) => {
    if (value === 2) throw new Error('one item failed')
    return value
  })
  assert.deepEqual(result, [1, null, 3])
})

test('search requests with the same term and locale share one in-flight request', async () => {
  let release
  let textCalls = 0
  const service = createSearchService({
    endpoints: { urls: { searchPage: () => 'search-url', storeSearch: () => 'fallback-url' } },
    cacheConfig: { CACHE_TTL: { search: 1000 }, CACHE_MAX_ENTRIES: 10 },
    currencyByRegion: { US: 'USD' },
    networkConfig: { SEARCH_TIMEOUT_MS: 8000 },
    getJSON: async () => { throw new Error('fallback should not run') },
    getText: async () => {
      textCalls++
      return new Promise((resolve) => { release = resolve })
    },
    parseSearchHtml: () => [{ appid: 10, name: 'Game' }],
    getFresh: require('../infrastructure/cache-manager.cjs').getFresh,
    setBounded: require('../infrastructure/cache-manager.cjs').setBounded,
    runInFlight: require('../infrastructure/cache-manager.cjs').runInFlight,
  })

  const first = service.searchStore('  game ', 'US', 'english')
  const second = service.searchStore('game', 'US', 'english')
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(textCalls, 1)
  release('<html>result</html>')
  const [a, b] = await Promise.all([first, second])
  assert.deepEqual(a, b)
  assert.equal(a.total, 1)
})
