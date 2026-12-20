const test = require('node:test')
const assert = require('node:assert/strict')
const { createWishlistService } = require('../services/wishlist.service.cjs')
const { getFresh, setBounded, runInFlight } = require('../infrastructure/cache-manager.cjs')

function makeService({ getAppDetails, parseSsrStoreItems = () => ({}) }) {
  return createWishlistService({
    endpoints: {
      urls: {
        wishlist: () => 'wishlist-url',
        headerImage: (appid) => `https://cdn.example.test/${appid}/header.jpg`,
      },
    },
    cacheConfig: { CACHE_TTL: { wishlist: 1000 }, CACHE_MAX_ENTRIES: 10 },
    networkConfig: { WISHLIST_DETAIL_CONCURRENCY: 2 },
    getAppDetails,
    getText: async () => '{"steamid":"76561198000000000","items":[{"appid":12345,"date_added":10}]}',
    parseSsrStoreItems,
    getFresh,
    setBounded,
    runInFlight,
  })
}

test('uses appdetails prices for every wishlist card', async () => {
  const service = makeService({
    getAppDetails: async (appid, cc, lang) => ({
      appid,
      name: 'Game 12345',
      headerImage: 'detail-image',
      price: { currency: 'HKD', initial: 15600, final: 10920, discount: 30 },
      platforms: { windows: true },
    }),
    parseSsrStoreItems: () => ({
      '12345': { appid: 12345, name: 'SSR name', image: 'ssr-image', price: null, platforms: {} },
    }),
  })

  const items = await service.getWishlist('76561198000000000', 'HK', 'schinese')
  assert.equal(items.length, 1)
  assert.equal(items[0].name, 'Game 12345')
  assert.equal(items[0].image, 'detail-image')
  assert.equal(items[0].price.currency, 'HKD')
  assert.equal(items[0].price.final, 10920)
  assert.deepEqual(items[0].platforms, { windows: true })
})

test('falls back to SSR identity when appdetails cannot be enriched', async () => {
  const service = makeService({
    getAppDetails: async () => { throw new Error('details unavailable') },
    parseSsrStoreItems: () => ({
      '12345': { appid: 12345, name: 'SSR name', image: 'ssr-image', price: null, platforms: {} },
    }),
  })

  const items = await service.getWishlist('76561198000000000')
  assert.equal(items.length, 1)
  assert.equal(items[0].appid, 12345)
  assert.equal(items[0].name, 'SSR name')
  assert.equal(items[0].image, 'ssr-image')
  assert.equal(items[0].price, null)
})

test('keeps wishlist app IDs visible when no SSR entry exists', async () => {
  const service = makeService({
    getAppDetails: async () => { throw new Error('details unavailable') },
  })

  const items = await service.getWishlist('76561198000000000')
  assert.equal(items.length, 1)
  assert.equal(items[0].appid, 12345)
  assert.equal(items[0].name, '未知游戏 #12345')
  assert.equal(items[0].image, 'https://cdn.example.test/12345/header.jpg')
})
