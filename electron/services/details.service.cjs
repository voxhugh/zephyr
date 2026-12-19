/** Steam app details service. Converts endpoint responses through a pure parser. */
function createDetailsService({
  endpoints, cacheConfig, detailFiltersConfig, getJSON, normalizeDetails,
  getFresh, setBounded,
}) {
  const detailCache = new Map()
  const detailInFlight = new Map()

function detailFilters(includeMedia) {
  const fields = [...detailFiltersConfig.base]
  if (includeMedia) fields.push(...detailFiltersConfig.media)
  return fields.join(',')
}

async function getAppDetails(appid, cc = 'CN', lang = 'schinese', includeMedia = false) {
  const key = `${appid}|${cc}|${lang}|${includeMedia ? 'media' : 'lite'}`
  const cached = getFresh(detailCache, key, cacheConfig.CACHE_TTL.detail)
  if (cached) return cached
  if (detailInFlight.has(key)) return detailInFlight.get(key)

  const promise = (async () => {
    const filters = detailFilters(includeMedia)
    const url = endpoints.urls.appDetails(appid, cc, lang, filters)
    const data = await getJSON(url)
    let entry = data[String(appid)]
    if (!entry || !entry.success) {
      // Retry once in English with the same lightweight filters.
      const fallbackUrl = endpoints.urls.appDetails(appid, cc, 'english', filters)
      const fb = await getJSON(fallbackUrl)
      entry = fb[String(appid)]
      if (!entry || !entry.success) throw new Error('游戏详情不可用')
    }
    const result = normalizeDetails(appid, entry.data)
    setBounded(detailCache, key, { ts: Date.now(), data: result }, cacheConfig.CACHE_MAX_ENTRIES)
    return result
  })()

  detailInFlight.set(key, promise)
  try { return await promise } finally { detailInFlight.delete(key) }
}


  return { getAppDetails }
}

module.exports = { createDetailsService }
