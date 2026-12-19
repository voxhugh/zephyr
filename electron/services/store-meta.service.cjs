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
      // 锁区页可能返回 200 但是极小/跳转壳，要求内容体量足够
      if (html && html.length > 8000 && /<\/html>/i.test(html)) return { html, cc: region }
    } catch (e) { lastErr = e }
  }
  throw lastErr || new Error('商店页全部区域均不可用')
}

/**
 * 评价 + 玩家标签：并行拉取，缓存 10 分钟，合并并发请求。
 * 评价优先 appreviews JSON；标签走商店页。只有 JSON 不可用时才补抓英文页，
 * 避免过去「JSON → 中文页 → 英文页」串行三轮等待。
 */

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

    // JSON 不可用时先用同页 HTML 兜底；仍无结果才额外抓英文页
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
