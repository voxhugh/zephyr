const test = require('node:test')
const assert = require('node:assert/strict')
const { createStoreMetaService } = require('../services/store-meta.service.cjs')
const { getFresh, setBounded } = require('../infrastructure/cache-manager.cjs')

test('bounds review fallback requests and retries unavailable metadata after a short cache window', async () => {
  const originalNow = Date.now
  let now = 1000
  let reviewCalls = 0
  let htmlCalls = 0
  let reviewOptions
  let htmlOptions
  Date.now = () => now

  const service = createStoreMetaService({
    endpoints: { urls: { appreviews: () => 'reviews', appPage: (_id, region, lang) => `${region}-${lang}` } },
    appConfig: { STORE_REGION_FALLBACK: ['HK', 'US', 'JP'] },
    networkConfig: { STORE_META_TIMEOUT_MS: 12000 },
    cacheConfig: { CACHE_TTL: { meta: 600000, metaFailure: 60000 }, CACHE_MAX_ENTRIES: 10 },
    getJSON: async (_url, options) => { reviewCalls++; reviewOptions = options; throw new Error('review endpoint unavailable') },
    getText: async (_url, options) => { htmlCalls++; htmlOptions = options; throw new Error('store page unavailable') },
    parseReviews: () => null,
    parseUserTags: () => [],
    getFresh,
    setBounded,
  })

  try {
    const first = await service.getStoreMeta(123, 'CN', 'schinese')
    assert.equal(first.reviews, null)
    assert.deepEqual(reviewOptions, { retries: 0, timeoutMs: 12000 })
    assert.equal(htmlOptions.retries, 0)
    assert.equal(htmlOptions.timeoutMs, 12000)

    const callsAfterFirst = { reviewCalls, htmlCalls }
    await service.getStoreMeta(123, 'CN', 'schinese')
    assert.deepEqual({ reviewCalls, htmlCalls }, callsAfterFirst)

    now += 60001
    await service.getStoreMeta(123, 'CN', 'schinese')
    assert.equal(reviewCalls, callsAfterFirst.reviewCalls + 1)
    assert.equal(htmlCalls, callsAfterFirst.htmlCalls + 2)
  } finally {
    Date.now = originalNow
  }
})
