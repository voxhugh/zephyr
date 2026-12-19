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
  // Deduplicate requests by account, region, and language, including forced refreshes.
  return runInFlight(wishlistInFlight, key, async () => {
    const url = endpoints.urls.wishlist(steamid, lang, cc)
    const html = await getText(url, { retries: 1 })
    // Unescape the embedded SSR payload before parsing.
    const unescaped = html.replace(/\\"/g, '"')
    const m = unescaped.match(/"steamid":"?(\d+)"?,"items":\[/)
    if (!m) throw new Error('无法读取愿望单（可能设为私密）')
    // Match nested arrays safely; category_ids may contain brackets.
    const start = m.index + m[0].length - 1
    let depth = 0, end = -1
    for (let i = start; i < unescaped.length; i++) {
      const c = unescaped[i]
      if (c === '[') depth++
      else if (c === ']') { depth--; if (depth === 0) { end = i; break } }
    }
    if (end < 0) throw new Error('愿望单数据格式异常')
    const arr = JSON.parse(unescaped.slice(start, end + 1))
    const items = arr.map((x) => ({ appid: Number(x.appid), dateAdded: Number(x.date_added) || 0 }))

    // Reuse embedded StoreItem data to avoid redundant requests.
    const detailMap = parseSsrStoreItems(unescaped, cc, currencyByRegion, endpoints.urls.headerImage)

    // Fetch only missing entries with bounded concurrency.
    const missing = items.filter((it) => !detailMap[String(it.appid)])
    await mapLimit(missing, networkConfig.WISHLIST_DETAIL_CONCURRENCY, async (it) => {
      const appid = it.appid
      try {
        const data = await getJSON(endpoints.urls.appDetails(appid, cc, lang, 'basic,price_overview'))
        const v = data && data[String(appid)]
        if (!v || !v.success || !v.data) return
        const d = v.data
        const po = d.price_overview
        detailMap[String(appid)] = {
          appid,
          name: d.name || `App ${appid}`,
          image: d.header_image || '',
          price: po
            ? {
                currency: po.currency,
                initial: po.initial,
                final: po.final,
                discount: po.discount_percent,
                initialFormatted: po.initial_formatted,
                finalFormatted: po.final_formatted,
              }
            : d.is_free
              ? { currency: '', initial: 0, final: 0, discount: 0, initialFormatted: '免费', finalFormatted: '免费' }
              : null,
          percent: null,
          platforms: d.platforms || {},
        }
      } catch (e) { /* Keep processing when an individual item fails. */ }
    })

    // Show recently added games first.
    items.sort((a, b) => b.dateAdded - a.dateAdded)
    const result = items
      .map((it) => detailMap[String(it.appid)] || {
        appid: it.appid, name: `App ${it.appid}`, image: '', price: null, percent: null, platforms: {},
      })
      // Omit entries whose names remain unavailable.
      .filter((x) => x.name && x.name !== `App ${x.appid}`)
    setBounded(wishlistCache, key, { ts: Date.now(), data: result }, cacheConfig.CACHE_MAX_ENTRIES)
    return result
  })
}


  return { getWishlist }
}

module.exports = { createWishlistService, mapLimit }
