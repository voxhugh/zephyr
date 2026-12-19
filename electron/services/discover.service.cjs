/** Steam featured categories and sale discovery service. */
function createDiscoverService({
  endpoints, cacheConfig, getJSON, parseSearchHtml,
  zeroDecimalCurrencies, getFresh, setBounded, runInFlight,
}) {
  const discoverCache = new Map()
  const discoverInFlight = new Map()
async function getDiscover(cc = 'CN', lang = 'schinese') {
  const key = `${cc}|${lang}`
  const cached = getFresh(discoverCache, key, cacheConfig.CACHE_TTL.discover)
  if (cached) return cached
  return runInFlight(discoverInFlight, key, async () => {
  const data = await getJSON(endpoints.urls.featuredCategories(cc, lang), { retries: 1 })
  if (!data || data.status !== 1) throw new Error('发现数据不可用')
  const seen = new Set()
  const items = []
  const add = (appid, name, image, tag) => {
    appid = Number(appid)
    if (!appid || !name || seen.has(appid)) return
    seen.add(appid)
    items.push({ appid, name, image: image || '', tag })
  }
  // 池1：官方热销榜（10 款，质量有底）
  for (const it of (data.top_sellers?.items || [])) {
    add(it.id, it.name, it.small_capsule_image || it.large_capsule_image, '热销')
  }
  // 池2：特惠榜多抓一页（50 款真实折扣游戏），大幅扩充随机池、降低"换一批"重复率。
  // 复用搜索页解析器，独立失败不影响热销池。
  try {
    const saleUrl = endpoints.urls.specialsSearch(cc, lang)
    const saleData = await getJSON(saleUrl, { retries: 1 })
    const currency = (data.curr && data.curr.toLowerCase && data.curr.toLowerCase()) || 'cn'
    const sales = parseSearchHtml(saleData.results_html || '', currency, zeroDecimalCurrencies)
    for (const it of sales) {
      // 只收有折扣的，避免掺入原价游戏拉低质量一致性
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
