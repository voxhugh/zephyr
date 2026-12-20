/** Steam public wishlist loading and enrichment service. */
function mapLimit(items, limit, worker) {
  const out = new Array(items.length)
  let cursor = 0
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++
      try { out[index] = await worker(items[index], index) } catch { out[index] = null }
    }
  })
  return Promise.all(runners).then(() => out)
}

function createWishlistService({
  endpoints, cacheConfig, networkConfig, getText, getAppDetails,
  parseSsrStoreItems, getFresh, setBounded, runInFlight,
}) {
  const wishlistCache = new Map()
  const wishlistInFlight = new Map()

  /** Prices come from appdetails with the same region as the detail view. Batch appdetails requests return HTTP 400. */
  async function getWishlist(steamid, cc = 'CN', lang = 'schinese', force = false) {
    if (!steamid) throw new Error('未设置 Steam ID')
    const key = `${steamid}|${cc}|${lang}`
    const cached = !force ? getFresh(wishlistCache, key, cacheConfig.CACHE_TTL.wishlist) : undefined
    if (cached) return cached

    return runInFlight(wishlistInFlight, key, async () => {
      const url = endpoints.urls.wishlist(steamid, lang, cc)
      const html = await getText(url, { retries: 1 })
      const unescaped = html.replace(/\\\"/g, '"')
      const match = unescaped.match(/"steamid"\s*:\s*"?([0-9]+)"?\s*,\s*"items"\s*:\s*\[/)
      if (!match) throw new Error('无法读取愿望单（可能设为私密）')
      const start = match.index + match[0].length - 1
      let depth = 0, end = -1
      for (let i = start; i < unescaped.length; i++) {
        const char = unescaped[i]
        if (char === '[') depth++
        else if (char === ']') { depth--; if (depth === 0) { end = i; break } }
      }
      if (end < 0) throw new Error('愿望单数据格式异常')
      const arr = JSON.parse(unescaped.slice(start, end + 1))
      const items = arr.map((item) => ({ appid: Number(item.appid), dateAdded: Number(item.date_added) || 0 }))
        .filter((item) => Number.isSafeInteger(item.appid) && item.appid > 0)

      // SSR entries carry names and images only; their best_purchase_option prices
      // are region-specific to the response, so cards must use appdetails instead.
      items.sort((a, b) => b.dateAdded - a.dateAdded)
      const ssrMap = parseSsrStoreItems(unescaped, endpoints.urls.headerImage)
      const result = await mapLimit(items, networkConfig.WISHLIST_DETAIL_CONCURRENCY, async (item) => {
        const appid = item.appid
        const ssr = ssrMap[String(appid)]
        try {
          const detail = await getAppDetails(appid, cc, lang, false)
          return {
            appid,
            name: detail.name || ssr?.name || `App ${appid}`,
            image: detail.headerImage || ssr?.image || endpoints.urls.headerImage(appid),
            price: detail.price || null,
            percent: null,
            platforms: detail.platforms || {},
          }
        } catch {
          return ssr || {
            appid,
            name: `未知游戏 #${appid}`,
            image: endpoints.urls.headerImage(appid),
            price: null,
            percent: null,
            platforms: {},
          }
        }
      })
      setBounded(wishlistCache, key, { ts: Date.now(), data: result }, cacheConfig.CACHE_MAX_ENTRIES)
      return result
    })
  }

  return { getWishlist }
}

module.exports = { createWishlistService, mapLimit }
