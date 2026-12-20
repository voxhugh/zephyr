const test = require('node:test')
const assert = require('node:assert/strict')
const { createStoreMetaService } = require('../services/store-meta.service.cjs')
const { getFresh, setBounded } = require('../infrastructure/cache-manager.cjs')

function makeService({ getJSON, getText, parseReviews = () => null, parseUserTags = () => [] }) {
  return createStoreMetaService({
    endpoints: { urls: { appreviews: () => 'reviews', appPage: (_id, region, lang) => `${region}-${lang}` } },
    appConfig: { STORE_REGION_FALLBACK: ['HK', 'US', 'JP'] },
    networkConfig: { STORE_META_TIMEOUT_MS: 12000 },
    cacheConfig: { CACHE_TTL: { meta: 600000, metaFailure: 60000 }, CACHE_MAX_ENTRIES: 10 },
    getJSON, getText, parseReviews, parseUserTags, getFresh, setBounded,
  })
}

const appLinks = [123, 456, 789].map((id) => `<a href="/app/${id}/">game</a>`).join('')
const html = `<html>${'x'.repeat(9000)}${appLinks}</html>`
const otherAppHtml = `<html>${'x'.repeat(9000)}<a href="/app/999/">other game</a></html>`

test('reviews prefer the API result when it succeeds', async () => {
  let htmlCalls = 0
  const service = makeService({
    getJSON: async () => ({ query_summary: { total_positive: 90, total_negative: 10, review_score_desc: '特别好评' } }),
    getText: async () => { htmlCalls++; return html },
    parseReviews: () => ({ percent: 42, totalReviews: 999 }),
  })
  const reviews = await service.getStoreReviews(123, 'CN', 'schinese')
  assert.equal(reviews.percent, 90)
  assert.equal(reviews.totalReviews, 100)
  // Both channels start together so a dead API never blocks the HTML path.
  assert.equal(htmlCalls, 1)
})

test('precise review counts are cached and reused', async () => {
  let apiCalls = 0
  const service = makeService({
    getJSON: async () => {
      apiCalls++
      return { query_summary: { total_positive: 205855, total_negative: 51364, review_score_desc: 'Very Positive' } }
    },
    getText: async () => html,
  })
  const first = await service.getStoreReviews(123, 'CN', 'schinese')
  assert.equal(first.percent, 80)
  assert.equal(first.totalReviews, 257219)
  const second = await service.getStoreReviews(123, 'CN', 'schinese')
  assert.deepEqual(second, first)
  assert.equal(apiCalls, 1)
})

test('a failing API is short-circuited and parsed from the store page', async () => {
  let reviewCalls = 0
  let htmlCalls = 0
  const service = makeService({
    getJSON: async () => { reviewCalls++; throw new Error('review endpoint unavailable') },
    getText: async () => { htmlCalls++; return html },
    parseReviews: () => ({ percent: 80, totalReviews: 205855, reviewScoreDesc: '特别好评' }),
  })

  const first = await service.getStoreReviews(123, 'CN', 'schinese')
  assert.equal(first.percent, 80)
  assert.equal(reviewCalls, 1)
  assert.equal(htmlCalls, 1)

  const second = await service.getStoreReviews(456, 'CN', 'schinese')
  assert.equal(second.percent, 80)
  assert.equal(reviewCalls, 1)
  assert.equal(htmlCalls, 2)
})

test('storefront redirects without the target app are rejected', async () => {
  // Age-gate/region blocks return a valid-looking homepage full of other games'
  // review data. Those pages must not be parsed as this game's review summary.
  let parsed = 0
  const service = makeService({
    getJSON: async () => { throw new Error('unavailable') },
    getText: async () => otherAppHtml,
    parseReviews: () => { parsed++; return { percent: 60, totalReviews: 2840743 } },
  })
  const reviews = await service.getStoreReviews(123, 'CN', 'schinese')
  assert.equal(reviews, null)
  assert.equal(parsed, 0)
})

test('reviews and tags share one store page request', async () => {
  let htmlCalls = 0
  const service = makeService({
    getJSON: async () => { throw new Error('unavailable') },
    getText: async () => { htmlCalls++; return html },
    parseReviews: () => ({ percent: 95, totalReviews: 1000 }),
    parseUserTags: () => ['独立游戏'],
  })
  const [reviews, tags] = await Promise.all([
    service.getStoreReviews(123, 'CN', 'schinese'),
    service.getUserTags(123, 'CN', 'schinese'),
  ])
  assert.equal(reviews.percent, 95)
  assert.deepEqual(tags, ['独立游戏'])
  assert.equal(htmlCalls, 1)
})

test('a failing API is retried after the short disable window', async () => {
  const originalNow = Date.now
  let now = 1000
  let reviewCalls = 0
  Date.now = () => now
  const service = makeService({
    getJSON: async () => { reviewCalls++; throw new Error('unavailable') },
    getText: async () => html,
  })
  try {
    await service.getStoreReviews(123, 'CN', 'schinese')
    assert.equal(reviewCalls, 1)
    now += 60001
    await service.getStoreReviews(789, 'CN', 'schinese')
    assert.equal(reviewCalls, 2)
  } finally {
    Date.now = originalNow
  }
})
