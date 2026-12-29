/** Steam featured categories and sale discovery service. */
function createDiscoverService({
  endpoints, cacheConfig, networkConfig, getJSON, parseSearchHtml,
  getFresh, setBounded, runInFlight,
}) {
  const discoverCache = new Map()
  const discoverInFlight = new Map()
async function getDiscover(cc = 'CN', lang = 'schinese') {
  const key = `${cc}|${lang}`
  const cached = getFresh(discoverCache, key, cacheConfig.CACHE_TTL.discover)
  if (cached) return cached
  return runInFlight(discoverInFlight, key, async () => {
  const data = await getJSON(endpoints.urls.featuredCategories(cc, lang), {
    retries: 0, timeoutMs: networkConfig.DISCOVER_TIMEOUT_MS,
  })
  if (!data || data.status !== 1) throw new Error('发现数据不可用')
  const seen = new Set()
  const items = []
  const add = (appid, name, image, tag) => {
    appid = Number(appid)
    if (!appid || !name || seen.has(appid)) return
    seen.add(appid)
    items.push({ appid, name, image: image || '', tag })
  }
  // Official top sellers provide a quality baseline.
  for (const it of (data.top_sellers?.items || [])) {
    add(it.id, it.name, it.small_capsule_image || it.large_capsule_image, '热销')
  }
  // Add discounted titles to diversify the pool; failures do not affect top sellers.
  try {
    const saleUrl = endpoints.urls.specialsSearch(cc, lang)
    const saleData = await getJSON(saleUrl, {
      retries: 0, timeoutMs: networkConfig.DISCOVER_TIMEOUT_MS,
    })
    const currency = (data.curr && data.curr.toLowerCase && data.curr.toLowerCase()) || 'cn'
    const sales = parseSearchHtml(saleData.results_html || '', currency)
    for (const it of sales) {
      // Keep discounted titles only.
      if ((it.price?.discount || 0) > 0) add(it.appid, it.name, it.image, '特惠')
    }
  } catch (e) {}
  if (!items.length) throw new Error('发现列表为空')
  setBounded(discoverCache, key, { data: items, ts: Date.now() }, cacheConfig.CACHE_MAX_ENTRIES)
  return items
  })
}


  return { getDiscover }
}

module.exports = { createDiscoverService }
