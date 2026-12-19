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
  endpoints, cacheConfig, networkConfig, getJSON, getText,
  parseSsrStoreItems, currencyByRegion, getFresh, setBounded, runInFlight,
}) {
  const wishlistCache = new Map()
  const wishlistInFlight = new Map()

  /** Enrich wishlist entries individually with bounded concurrency; batch appdetails requests return HTTP 400. */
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

      const detailMap = parseSsrStoreItems(unescaped, cc, currencyByRegion, endpoints.urls.headerImage)
      const missing = items.filter((item) => !detailMap[String(item.appid)])
      await mapLimit(missing, networkConfig.WISHLIST_DETAIL_CONCURRENCY, async (item) => {
        const appid = item.appid
        try {
          const data = await getJSON(endpoints.urls.appDetails(appid, cc, lang, 'basic,price_overview'))
          const entry = data && data[String(appid)]
          if (!entry || !entry.success || !entry.data) return
          const details = entry.data
          const priceOverview = details.price_overview
          detailMap[String(appid)] = {
            appid,
            name: details.name || `App ${appid}`,
            image: details.header_image || endpoints.urls.headerImage(appid),
            price: priceOverview
              ? {
                  currency: priceOverview.currency,
                  initial: priceOverview.initial,
                  final: priceOverview.final,
                  discount: priceOverview.discount_percent,
                  initialFormatted: priceOverview.initial_formatted,
                  finalFormatted: priceOverview.final_formatted,
                }
              : details.is_free
                ? { currency: '', initial: 0, final: 0, discount: 0, initialFormatted: '免费', finalFormatted: '免费' }
                : null,
            percent: null,
            platforms: details.platforms || {},
          }
        } catch {}
      })

      items.sort((a, b) => b.dateAdded - a.dateAdded)
      const result = items.map((item) => detailMap[String(item.appid)] || {
        appid: item.appid,
        name: `未知游戏 #${item.appid}`,
        image: endpoints.urls.headerImage(item.appid),
        price: null,
        percent: null,
        platforms: {},
      })
      setBounded(wishlistCache, key, { ts: Date.now(), data: result }, cacheConfig.CACHE_MAX_ENTRIES)
      return result
    })
  }

  return { getWishlist }
}

module.exports = { createWishlistService, mapLimit }
