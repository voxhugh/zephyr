/** Steam store page and metadata service. */
function createStoreMetaService({
  endpoints, appConfig, cacheConfig, getJSON, getText,
  parseReviews, parseUserTags, getFresh, setBounded,
}) {
  const metaCache = new Map()
  const metaInFlight = new Map()
async function fetchStoreHtml(appid, cc = 'CN', lang = 'english') {
  const ccs = [cc, ...appConfig.STORE_REGION_FALLBACK].filter((v, i, a) => v && a.indexOf(v) === i)
  let lastErr = null
  for (const region of ccs) {
    try {
      const url = endpoints.urls.appPage(appid, region, lang)
      const html = await getText(url, { retries: 1 })
      // Reject region-blocked shells that return HTTP 200 with minimal content.
      if (html && html.length > 8000 && /<\/html>/i.test(html)) return { html, cc: region }
    } catch (e) { lastErr = e }
  }
  throw lastErr || new Error('商店页全部区域均不可用')
}

/** Fetch reviews and tags concurrently; use the English page only as a review fallback. */

async function getStoreMeta(appid, cc = 'CN', lang = 'schinese') {
  const key = `${appid}|${cc}|${lang}`
  const cached = getFresh(metaCache, key, cacheConfig.CACHE_TTL.meta)
  if (cached) return cached
  if (metaInFlight.has(key)) return metaInFlight.get(key)

  const promise = (async () => {
    const reviewUrl = endpoints.urls.appreviews(appid, cc)
    const [reviewResult, htmlResult] = await Promise.allSettled([
      getJSON(reviewUrl, { retries: 1 }),
      fetchStoreHtml(appid, cc, lang),
    ])

    let reviews = null
    if (reviewResult.status === 'fulfilled') {
      const s = reviewResult.value && reviewResult.value.query_summary
      if (s) {
        const pos = s.total_positive || 0
        const neg = s.total_negative || 0
        const total = pos + neg
        reviews = {
          reviewScoreDesc: s.review_score_desc || '',
          totalPositive: pos, totalNegative: neg, totalReviews: total,
          percent: total > 0 ? Math.round((pos / total) * 100) : null,
        }
      }
    }

    let tags = []
    let html = ''
    if (htmlResult.status === 'fulfilled') {
      html = htmlResult.value.html
      tags = parseUserTags(html)
    }

    // Fall back to page HTML, then English HTML if reviews remain unavailable.
    if ((!reviews || reviews.percent === null) && html) {
      reviews = parseReviews(html)
    }
    if ((!reviews || reviews.percent === null) && lang !== 'english') {
      try {
        const { html: enHtml } = await fetchStoreHtml(appid, cc, 'english')
        const enReviews = parseReviews(enHtml)
        if (enReviews && (enReviews.totalReviews >= (reviews?.totalReviews || 0))) reviews = enReviews
      } catch (e) {}
    }

    const result = { reviews, tags }
    setBounded(metaCache, key, { ts: Date.now(), data: result }, cacheConfig.CACHE_MAX_ENTRIES)
    return result
  })()

  metaInFlight.set(key, promise)
  try { return await promise } finally { metaInFlight.delete(key) }
}


  return { fetchStoreHtml, getStoreMeta }
}

module.exports = { createStoreMetaService }
