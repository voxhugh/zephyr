const test = require('node:test')
const assert = require('node:assert/strict')
const { createWishlistService } = require('../services/wishlist.service.cjs')
const { getFresh, setBounded, runInFlight } = require('../infrastructure/cache-manager.cjs')

test('keeps wishlist app IDs visible when restricted app details cannot be enriched', async () => {
  const service = createWishlistService({
    endpoints: {
      urls: {
        wishlist: () => 'wishlist-url',
        appDetails: () => 'details-url',
        headerImage: (appid) => `https://cdn.example.test/${appid}/header.jpg`,
      },
    },
    cacheConfig: { CACHE_TTL: { wishlist: 1000 }, CACHE_MAX_ENTRIES: 10 },
    networkConfig: { WISHLIST_DETAIL_CONCURRENCY: 2 },
    getJSON: async () => { throw new Error('details unavailable') },
    getText: async () => '{"steamid":"76561198000000000","items":[{"appid":12345,"date_added":10}]}',
    parseSsrStoreItems: () => ({}),
    currencyByRegion: {},
    getFresh,
    setBounded,
    runInFlight,
  })

  const items = await service.getWishlist('76561198000000000')
  assert.equal(items.length, 1)
  assert.equal(items[0].appid, 12345)
  assert.equal(items[0].name, '未知游戏 #12345')
  assert.equal(items[0].image, 'https://cdn.example.test/12345/header.jpg')
})
