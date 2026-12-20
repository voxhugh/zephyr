/** Steam store page and metadata service. */
function createStoreMetaService({
  endpoints, appConfig, cacheConfig, networkConfig, getJSON, getText,
  parseReviews, parseUserTags, getFresh, setBounded,
}) {
  const reviewsCache = new Map()
  const reviewsInFlight = new Map()
  const tagsCache = new Map()
  const tagsInFlight = new Map()
  const htmlCache = new Map()
  const htmlInFlight = new Map()
  let apiDisabledUntil = 0

  /** Guard against age-gate/region redirects that return a valid-looking storefront page. */
  function mentionsApp(html, appid) {
    return new RegExp(`(?:app/${appid}(?:[/?#"]|$)|["']appid["']\\s*:\\s*${appid}\\b|data-appid=["']${appid}["']|app_${appid}\\b)`, 'i').test(html)
  }

  async function fetchStoreHtml(appid, cc = 'CN', lang = 'english', options = {}) {
    const ccs = [cc, ...appConfig.STORE_REGION_FALLBACK].filter((value, index, all) => value && all.indexOf(value) === index)
      .slice(0, options.maxRegions ?? Number.MAX_SAFE_INTEGER)
    let lastError = null
    for (const region of ccs) {
      try {
        const url = endpoints.urls.appPage(appid, region, lang)
        const html = await getText(url, {
          retries: options.retries ?? 1,
          timeoutMs: options.timeoutMs,
        })
        // Age gates and region blocks can redirect to the storefront/homepage with a
        // valid-looking HTML body. Require the requested app to actually be present,
        // otherwise parser tools may pick up recommendation-carousel data for other games.
        if (html && html.length > 8000 && /<\/html>/i.test(html) && mentionsApp(html, appid)) return { html, cc: region }
      } catch (error) { lastError = error }
    }
    throw lastError || new Error('商店页全部区域均不可用')
  }

  function cachedValue(cache, key, fallbackTtl) {
    const existing = cache.get(key)
    return existing ? getFresh(cache, key, existing.ttl || fallbackTtl) : undefined
  }

  /** Fetch the store page once per app/region/language and share it across consumers. */
  async function loadPage(appid, cc, lang, options = {}) {
    const key = `${appid}|${cc}|${lang}`
    const cached = cachedValue(htmlCache, key, cacheConfig.CACHE_TTL.meta)
    if (cached !== undefined) return Promise.resolve(cached)
    if (htmlInFlight.has(key)) return htmlInFlight.get(key)
    const promise = (async () => {
      const page = await fetchStoreHtml(appid, cc, lang, options)
      setBounded(htmlCache, key, { ts: Date.now(), data: page, ttl: cacheConfig.CACHE_TTL.meta }, cacheConfig.CACHE_MAX_ENTRIES)
      return page
    })()
    htmlInFlight.set(key, promise)
    try { return await promise } finally { htmlInFlight.delete(key) }
  }

  /** Review summary only. Uses the lightweight API; HTML parsing is a bounded fallback. */
  async function getStoreReviews(appid, cc = 'CN', lang = 'schinese') {
    const key = `reviews|${appid}|${cc}|${lang}`
    const cached = cachedValue(reviewsCache, key, cacheConfig.CACHE_TTL.meta)
    if (cached !== undefined) return cached
    if (reviewsInFlight.has(key)) return reviewsInFlight.get(key)

    const promise = (async () => {
      const fallbackOptions = { maxRegions: 1, retries: 0, timeoutMs: networkConfig.STORE_META_TIMEOUT_MS }

      // Start both channels at once. A failing API must never add latency to the HTML path.
      const apiTask = (async () => {
        if (Date.now() >= apiDisabledUntil) {
          try {
            const result = await getJSON(endpoints.urls.appreviews(appid, cc), {
              retries: 0, timeoutMs: networkConfig.STORE_META_TIMEOUT_MS,
            })
            const summary = result && result.query_summary
            if (summary) {
              const positive = summary.total_positive || 0
              const negative = summary.total_negative || 0
              const total = positive + negative
              return {
                reviewScoreDesc: summary.review_score_desc || '',
                totalPositive: positive,
                totalNegative: negative,
                totalReviews: total,
                percent: total > 0 ? Math.round((positive / total) * 100) : null,
              }
            }
          } catch {
            // The endpoint redirects to the storefront in some regions; stop retrying it briefly.
            apiDisabledUntil = Date.now() + cacheConfig.CACHE_TTL.metaFailure
          }
        }
        return null
      })()

      const htmlTask = (async () => {
        try {
          const { html } = await loadPage(appid, cc, lang, fallbackOptions)
          return html ? parseReviews(html) : null
        } catch {
          return null
        }
      })()

      const [apiReviews, htmlReviews] = await Promise.all([apiTask, htmlTask])
      let reviews = apiReviews || htmlReviews

      if ((!reviews || reviews.percent === null) && lang !== 'english') {
        try {
          const { html } = await loadPage(appid, cc, 'english', fallbackOptions)
          const englishReviews = parseReviews(html)
          if (englishReviews && (englishReviews.totalReviews >= (reviews?.totalReviews || 0))) reviews = englishReviews
        } catch {}
      }

      const hasData = !!reviews && (reviews.percent !== null || reviews.totalReviews > 0)
      const ttl = hasData ? cacheConfig.CACHE_TTL.meta : cacheConfig.CACHE_TTL.metaFailure
      setBounded(reviewsCache, key, { ts: Date.now(), data: reviews, ttl }, cacheConfig.CACHE_MAX_ENTRIES)
      return reviews
    })()

    reviewsInFlight.set(key, promise)
    try { return await promise } finally { reviewsInFlight.delete(key) }
  }

  /** User tags from the store page. Independent from reviews so it never blocks them. */
  async function getUserTags(appid, cc = 'CN', lang = 'schinese') {
    const key = `tags|${appid}|${cc}|${lang}`
    const cached = cachedValue(tagsCache, key, cacheConfig.CACHE_TTL.meta)
    if (cached !== undefined) return cached
    if (tagsInFlight.has(key)) return tagsInFlight.get(key)

    const promise = (async () => {
      let tags = []
      try {
        const { html } = await loadPage(appid, cc, lang, {
          maxRegions: 1, retries: 0, timeoutMs: networkConfig.STORE_META_TIMEOUT_MS,
        })
        if (html) tags = parseUserTags(html)
      } catch {}
      const ttl = tags.length > 0 ? cacheConfig.CACHE_TTL.meta : cacheConfig.CACHE_TTL.metaFailure
      setBounded(tagsCache, key, { ts: Date.now(), data: tags, ttl }, cacheConfig.CACHE_MAX_ENTRIES)
      return tags
    })()

    tagsInFlight.set(key, promise)
    try { return await promise } finally { tagsInFlight.delete(key) }
  }

  return { fetchStoreHtml, getStoreReviews, getUserTags }
}

module.exports = { createStoreMetaService }
