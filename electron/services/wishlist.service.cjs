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

/**
 * Steam 愿望单详情补全。
 * 关键：appdetails 的「批量 appids=a,b,c」已被 Steam 改为返回 HTTP 400，
 * 因此必须改为「逐个请求 + 并发池」。filters=basic,price_overview 单请求约 12KB，
 * 10 并发下 129 款约数秒即可完成，且名称随 l 参数本地化。
 * 另外 SSR 页首屏会内嵌约 20 条 StoreItem 缓存（含名称/价格），先解析复用，减少请求。
 */
async function getWishlist(steamid, cc = 'CN', lang = 'schinese', force = false) {
  if (!steamid) throw new Error('未设置 Steam ID')
  const key = `${steamid}|${cc}|${lang}`
  const cached = !force ? getFresh(wishlistCache, key, cacheConfig.CACHE_TTL.wishlist) : undefined
  if (cached) return cached
  // 不同账号、区域和语言分别合并；刷新请求也复用同一份进行中的请求。
  return runInFlight(wishlistInFlight, key, async () => {
    const url = endpoints.urls.wishlist(steamid, lang, cc)
    const html = await getText(url, { retries: 1 })
    // SSR 数据在页面里被转义过（\"），先反转义再匹配
    const unescaped = html.replace(/\\"/g, '"')
    const m = unescaped.match(/"steamid":"?(\d+)"?,"items":\[/)
    if (!m) throw new Error('无法读取愿望单（可能设为私密）')
    // 从 '[' 起用括号配对找到数组结尾，再 JSON.parse（category_ids 含嵌套 []，不能靠正则截断）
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

    // 优先复用 SSR 首屏内嵌的 StoreItem 数据（名称/价格），减少请求量
    const detailMap = parseSsrStoreItems(unescaped, cc, currencyByRegion, endpoints.urls.headerImage)

    // 只对尚未拿到名称的游戏逐个补全（并发池，避免 400 与限流）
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
      } catch (e) { /* 单款失败不影响其余 */ }
    })

    // 按加入时间倒序（最近加入的在前）
    items.sort((a, b) => b.dateAdded - a.dateAdded)
    const result = items
      .map((it) => detailMap[String(it.appid)] || {
        appid: it.appid, name: `App ${it.appid}`, image: '', price: null, percent: null, platforms: {},
      })
      // 真正拿不到名称的（个别下架/锁区）才丢弃，避免整页被 App ID 淹没
      .filter((x) => x.name && x.name !== `App ${x.appid}`)
    setBounded(wishlistCache, key, { ts: Date.now(), data: result }, cacheConfig.CACHE_MAX_ENTRIES)
    return result
  })
}


  return { getWishlist }
}

module.exports = { createWishlistService, mapLimit }
