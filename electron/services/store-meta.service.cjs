/** Steam store page and metadata service. */
function createStoreMetaService({
  endpoints, appConfig, cacheConfig, networkConfig, getJSON, getText,
  parseReviews, parseUserTags, getFresh, setBounded,
}) {
  const metaCache = new Map()
  const metaInFlight = new Map()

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
        if (html && html.length > 8000 && /<\/html>/i.test(html)) return { html, cc: region }
      } catch (error) { lastError = error }
    }
    throw lastError || new Error('商店页全部区域均不可用')
  }

  /** Prefer the review summary API; HTML parsing is a bounded fallback. */
  async function getStoreMeta(appid, cc = 'CN', lang = 'schinese') {
    const key = `${appid}|${cc}|${lang}`
    const existing = metaCache.get(key)
    const cached = existing ? getFresh(metaCache, key, existing.ttl || cacheConfig.CACHE_TTL.meta) : undefined
    if (cached) return cached
    if (metaInFlight.has(key)) return metaInFlight.get(key)

    const promise = (async () => {
      const reviewUrl = endpoints.urls.appreviews(appid, cc)
      const fallbackOptions = {
        maxRegions: 1,
        retries: 0,
        timeoutMs: networkConfig.STORE_META_TIMEOUT_MS,
      }
      const [reviewResult, htmlResult] = await Promise.allSettled([
        getJSON(reviewUrl, { retries: 0, timeoutMs: networkConfig.STORE_META_TIMEOUT_MS }),
        fetchStoreHtml(appid, cc, lang, fallbackOptions),
      ])

      let reviews = null
      if (reviewResult.status === 'fulfilled') {
        const summary = reviewResult.value && reviewResult.value.query_summary
        if (summary) {
          const positive = summary.total_positive || 0
          const negative = summary.total_negative || 0
          const total = positive + negative
          reviews = {
            reviewScoreDesc: summary.review_score_desc || '',
            totalPositive: positive,
            totalNegative: negative,
            totalReviews: total,
            percent: total > 0 ? Math.round((positive / total) * 100) : null,
          }
        }
      }

      let tags = []
      let html = ''
      if (htmlResult.status === 'fulfilled') {
        html = htmlResult.value.html
        tags = parseUserTags(html)
      }

      if ((!reviews || reviews.percent === null) && html) reviews = parseReviews(html)
      if ((!reviews || reviews.percent === null) && lang !== 'english') {
        try {
          const { html: englishHtml } = await fetchStoreHtml(appid, cc, 'english', fallbackOptions)
          const englishReviews = parseReviews(englishHtml)
          if (englishReviews && (englishReviews.totalReviews >= (reviews?.totalReviews || 0))) reviews = englishReviews
        } catch {}
      }

      const result = { reviews, tags }
      const hasReviewData = !!reviews && (reviews.percent !== null || reviews.totalReviews > 0)
      const ttl = hasReviewData ? cacheConfig.CACHE_TTL.meta : cacheConfig.CACHE_TTL.metaFailure
      setBounded(metaCache, key, { ts: Date.now(), data: result, ttl }, cacheConfig.CACHE_MAX_ENTRIES)
      return result
    })()

    metaInFlight.set(key, promise)
    try { return await promise } finally { metaInFlight.delete(key) }
  }

  return { fetchStoreHtml, getStoreMeta }
}

module.exports = { createStoreMetaService }
