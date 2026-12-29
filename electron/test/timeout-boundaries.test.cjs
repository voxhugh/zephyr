const test = require('node:test')
const assert = require('node:assert/strict')
const { getFresh, setBounded, runInFlight } = require('../infrastructure/cache-manager.cjs')
const { createDiscoverService } = require('../services/discover.service.cjs')
const { createSearchService } = require('../services/search.service.cjs')

const cacheConfig = { CACHE_TTL: { discover: 1000, search: 1000 }, CACHE_MAX_ENTRIES: 10 }

test('discover uses the configured timeout and surfaces network failure without fake data', async () => {
  const calls = []
  const service = createDiscoverService({
    endpoints: { urls: { featuredCategories: () => 'featured-url', specialsSearch: () => 'sale-url' } },
    cacheConfig,
    networkConfig: { DISCOVER_TIMEOUT_MS: 8000 },
    getJSON: async (url, options) => {
      calls.push({ url, options })
      throw new Error('请求超时')
    },
    parseSearchHtml: () => [],
    getFresh, setBounded, runInFlight,
  })

  await assert.rejects(() => service.getDiscover('CN', 'schinese'), /请求超时/)
  assert.equal(calls.length, 1)
  assert.deepEqual(calls[0].options, { retries: 0, timeoutMs: 8000 })
})

test('search uses the configured timeout on both transports and distinguishes failure from empty results', async () => {
  const calls = []
  const service = createSearchService({
    endpoints: { urls: { searchPage: () => 'html-url', storeSearch: () => 'api-url' } },
    cacheConfig,
    currencyByRegion: { CN: 'CNY' },
    networkConfig: { SEARCH_TIMEOUT_MS: 8000 },
    getText: async (url, options) => {
      calls.push({ url, options })
      throw new Error('请求超时')
    },
    getJSON: async (url, options) => {
      calls.push({ url, options })
      throw new Error('请求超时')
    },
    parseSearchHtml: () => [],
    getFresh, setBounded, runInFlight,
  })

  await assert.rejects(() => service.searchStore('zelda', 'CN', 'schinese'), /请求超时/)
  assert.equal(calls.length, 2)
  assert.deepEqual(calls[0].options, { retries: 0, timeoutMs: 8000 })
  assert.deepEqual(calls[1].options, { retries: 0, timeoutMs: 8000 })
})

test('search returns an empty result when both transports succeed with no matches', async () => {
  const service = createSearchService({
    endpoints: { urls: { searchPage: () => 'html-url', storeSearch: () => 'api-url' } },
    cacheConfig,
    currencyByRegion: { CN: 'CNY' },
    networkConfig: { SEARCH_TIMEOUT_MS: 8000 },
    getText: async () => '<html>none</html>',
    getJSON: async () => ({ total: 0, items: [] }),
    parseSearchHtml: () => [],
    getFresh, setBounded, runInFlight,
  })

  assert.deepEqual(await service.searchStore('zzzznonexistent', 'CN', 'schinese'), { total: 0, items: [] })
})
