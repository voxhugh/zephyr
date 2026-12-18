/**
 * Steam API 请求层（Electron 主进程）
 * 全部通过 Electron net 模块发出，net 默认遵循系统代理；
 * 也支持用户在设置里指定自定义代理（地址由用户填写，不预置任何端口）。
 */
const { net, session, app } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const cfg = require('./config.cjs')

let customProxy = '' // 自定义代理地址，或空字符串（跟随系统）
let requestTimeout = cfg.NETWORK.timeoutMs

/**
 * 双通道网络模型：
 *   主通道 = 用户设置的代理（跟随系统 / 自定义），即 defaultSession
 *   备用通道 = 直连，主通道失败时自动切换
 * Steam 商店国内可直连，代理异常时仍可用；代理被限流时也能切直连兜底。
 */
let altSession = null // 备用直连 session

function applyProxy(proxyUrl) {
  // proxyUrl: '' = 跟随系统 | 'http://...' = 自定义
  customProxy = proxyUrl || ''
  if (customProxy) session.defaultSession.setProxy({ proxyRules: customProxy })
  else session.defaultSession.setProxy({ mode: 'system' })
  if (!altSession) altSession = session.fromPartition('zephyr-alternate', { cache: false })
  altSession.setProxy({ mode: 'direct' })
}
// 初始化备用通道（applyProxy 通常在 app ready 后调用，这里兜底）
function getAltSession() {
  if (!altSession) {
    altSession = session.fromPartition('zephyr-alternate', { cache: false })
    altSession.setProxy({ mode: 'direct' })
  }
  return altSession
}

/** 把 HTTP 状态码转成对用户友好的提示 */
function httpError(status, viaAlt) {
  const via = viaAlt ? '（已切换备用网络仍失败）' : ''
  if (status === 403 || status === 429) {
    return new Error(`Steam 拒绝访问 ${status}${via}，可能是网络受限，请稍后重试或更换网络`)
  }
  return new Error(`HTTP ${status}${via}`)
}

/**
 * 单次 GET（带同通道内重试），不切换通道。
 * 返回 { ok, data, status, err }，永不 reject。
 */
function httpOnce(url, opts = {}) {
  const { retries = 1, headers = {}, useAlt = false, htmlMode = false } = opts
  return new Promise((resolve) => {
    const settle = (val) => resolve(val)
    const doRequest = (attempt) => {
      const reqOpts = {
        method: 'GET',
        url,
        headers: {
          'User-Agent': cfg.HTTP_HEADERS.userAgent,
          'Accept-Language': cfg.HTTP_HEADERS.acceptLanguage,
          'Cookie': cfg.HTTP_HEADERS.ageGateCookie,
          ...headers,
        },
      }
      if (useAlt) reqOpts.session = getAltSession()
      const req = net.request(reqOpts)
      const chunks = []
      req.on('response', (response) => {
        const status = response.statusCode
        // 收 Buffer 分片、末尾一次性 join：避免逐块 toString 产生大量临时字符串与跨块 UTF-8 截断
        response.on('data', (c) => { chunks.push(c) })
        response.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8')
          const good = status >= 200 && status < 300 && raw.trim() && (!htmlMode || /<html|<!doctype/i.test(raw))
          if (good) return settle({ ok: true, data: raw, status })
          const err = status >= 200 && status < 300
            ? new Error('响应内容异常')
            : httpError(status, useAlt)
          if (attempt < retries) return setTimeout(() => doRequest(attempt + 1), cfg.NETWORK.retryBaseDelayMs * (attempt + 1))
          settle({ ok: false, status, err })
        })
        response.on('error', (e) => {
          if (attempt < retries) return setTimeout(() => doRequest(attempt + 1), cfg.NETWORK.retryBaseDelayMs * (attempt + 1))
          settle({ ok: false, err: e })
        })
      })
      req.on('error', (e) => {
        if (attempt < retries) return setTimeout(() => doRequest(attempt + 1), cfg.NETWORK.retryBaseDelayMs * (attempt + 1))
        settle({ ok: false, err: e })
      })
      const timer = setTimeout(() => {
        req.abort()
        if (attempt < retries) return doRequest(attempt + 1)
        settle({ ok: false, err: new Error('请求超时') })
      }, requestTimeout)
      req.on('response', () => clearTimeout(timer))
      req.end()
    }
    doRequest(0)
  })
}

/**
 * 双通道 GET：主通道失败（任意原因）→ 自动切备用通道重试一次。
 * 返回解析后的 JSON。
 */
async function getJSON(url, opts = {}) {
  const { retries = 1, headers = {} } = opts
  let mainFail = null
  const main = await httpOnce(url, { headers, retries })
  if (main.ok) {
    try { return JSON.parse(main.data) }
    catch (e) { throw new Error(`JSON 解析失败: ${url} - ${e.message}`) }
  }
  mainFail = main
  // 主通道失败 → 切备用通道（快速重试一次，不再叠加 retries）
  const alt = await httpOnce(url, { headers, retries: 0, useAlt: true })
  if (alt.ok) {
    try { return JSON.parse(alt.data) }
    catch (e) { throw new Error(`JSON 解析失败: ${url} - ${e.message}`) }
  }
  throw (alt.err || mainFail.err || new Error('网络请求失败'))
}

/** 双通道 GET 纯文本 HTML（供搜索页/商店页使用） */
async function getText(url, opts = {}) {
  const { retries = 1, headers = {} } = opts
  const main = await httpOnce(url, { headers, retries, htmlMode: true })
  if (main.ok) return main.data
  const alt = await httpOnce(url, { headers, retries: 0, useAlt: true, htmlMode: true })
  if (alt.ok) return alt.data
  throw (alt.err || main.err || new Error('网络请求失败'))
}

/** 并发池：按 limit 并发执行任务，全部完成后按输入顺序返回结果 */
async function mapLimit(items, limit, worker) {
  const out = new Array(items.length)
  let cursor = 0
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const i = cursor++
      try { out[i] = await worker(items[i], i) } catch (e) { out[i] = null }
    }
  })
  await Promise.all(runners)
  return out
}

/** 区域 → 币种码 / 无小数位币种：统一在 config 维护 */
const { CC_CURRENCY, ZERO_DECIMAL } = cfg

/**
 * 带容量上限的缓存写入：超过上限时淘汰最早的 1/4 条目（Map 保持插入顺序）。
 * 避免搜索/详情/meta 缓存只增不减，长期运行吃掉内存。
 */
function cacheSet(map, key, value) {
  map.set(key, value)
  const max = cfg.CACHE_MAX_ENTRIES
  if (map.size > max) {
    let drop = Math.max(1, Math.floor(max / 4))
    for (const k of map.keys()) {
      map.delete(k)
      if (--drop <= 0) break
    }
  }
}
/** 从「¥45.00 / $6.99 / NT$ 1,180 / ₩22,000」里提取数字（分） */
function formattedToCents(text, currency) {
  if (!text) return 0
  const m = text.replace(/,/g, '').match(/[\d.]+/)
  if (!m) return 0
  const num = parseFloat(m[0])
  if (isNaN(num)) return 0
  return ZERO_DECIMAL.has(currency) ? Math.round(num) : Math.round(num * 100)
}

/**
 * 解析 Steam 搜索页 HTML。相比 storesearch API 的优势：
 *  - 名称随 l 参数本地化（简体中文能搜到中文名）
 *  - 带折扣百分比、原价、折扣价
 * 每条 .search_result_row：data-ds-appid、.title、capsule img、discount_block、好评率 tooltip
 */
function parseSearchHtml(html, currency) {
  const items = []
  if (!html) return items
  // 按 <a 标签切块，保留整段属性（appid 在 class 之前，不能只从 class 处切）
  const anchors = html.split(/<a\s/).slice(1)
  for (const row of anchors) {
    if (!/class="search_result_row/.test(row)) continue
    const appidM = row.match(/data-ds-appid="(\d+)"/)
    if (!appidM) continue
    const appid = parseInt(appidM[1], 10)

    const nameM = row.match(/class="title[^"]*"[^>]*>([\s\S]*?)<\/span>/)
    const name = nameM ? decodeEntities(nameM[1].replace(/<[^>]+>/g, '').trim()) : ''
    if (!name) continue

    const imgM = row.match(/<div class="search_capsule">\s*<img[^>]*src="([^"]+)"/)
    const image = imgM ? imgM[1].replace(/&amp;/g, '&') : ''

    // 折扣块：no_discount 类表示无折扣；否则 data-discount="70"
    const dbM = row.match(/<div class="discount_block[^"]*"[^>]*data-discount="(\d+)"/)
    const discount = dbM ? parseInt(dbM[1], 10) || 0 : 0
    const origM = row.match(/class="discount_original_price">([^<]+)</)
    const finalM = row.match(/class="discount_final_price">([^<]+)</)
    // 无折扣时 final price 也在 final_price 里
    const finalTxt = finalM ? finalM[1].trim() : ''
    const origTxt = origM ? origM[1].trim() : ''
    let initial = 0, final = 0
    if (finalTxt && !/free|免费/i.test(finalTxt)) {
      final = formattedToCents(finalTxt, currency)
      initial = origTxt ? formattedToCents(origTxt, currency) : final
    }
    const isFree = /free|免费/i.test(finalTxt)
    const price = (final || initial || isFree)
      ? { currency, initial, final, discount, initialFormatted: origTxt, finalFormatted: finalTxt }
      : null

    // 平台
    const platforms = {
      windows: /platform_img win/.test(row),
      mac: /platform_img mac/.test(row),
      linux: /platform_img linux/.test(row),
    }
    // 好评率：从 tooltip 的 data-tooltip-html 里取「82%」
    let percent = null
    const tipM = row.match(/data-tooltip-html="([^"]*)"/)
    if (tipM) {
      const pct = decodeEntities(tipM[1]).match(/(\d+)%/)
      if (pct) percent = parseInt(pct[1], 10)
    }

    items.push({ appid, name, price, image, percent, platforms })
  }
  return items
}

/** 解码常见 HTML 实体 */
function decodeEntities(s) {
  return String(s)
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)))
}

/**
 * 商店搜索：主用搜索页 HTML（支持中文名 + 折扣），失败回退 storesearch API。
 * lang 跟随用户语言设置；cc 决定币种与价格区域。
 * 内存缓存：同一 term+cc+lang 在 TTL 内直接命中，减少重复请求、降低触发 Steam 限流的概率。
 */
const searchCache = new Map()
const SEARCH_TTL = cfg.CACHE_TTL.search
async function searchStore(term, cc = 'CN', lang = 'schinese') {
  const cacheKey = `${term}|${cc}|${lang}`
  const cached = searchCache.get(cacheKey)
  if (cached && Date.now() - cached.ts < SEARCH_TTL) return cached.data

  const currency = CC_CURRENCY[cc] || 'USD'
  try {
    const url = cfg.urls.searchPage(term, cc, lang)
    const html = await getText(url, { retries: 1 })
    const items = parseSearchHtml(html, currency)
    if (items.length > 0) {
      const data = { total: items.length, items }
      cacheSet(searchCache, cacheKey, { ts: Date.now(), data })
      return data
    }
  } catch (e) { /* 落到 API 回退 */ }

  // 回退：storesearch API（无折扣、英文优先，但稳定）
  const url = cfg.urls.storeSearch(term, lang, cc)
  const data = await getJSON(url)
  const items = (data.items || [])
    .filter((it) => it.type === 'app' || it.id)
    .map((it) => ({
      appid: it.id,
      name: it.name,
      price: it.price
        ? {
            currency: it.price.currency,
            initial: it.price.initial,
            final: it.price.final,
            discount: it.price.discount_percent || 0,
          }
        : null,
      image: it.tiny_image || '',
      percent: null,
      platforms: it.platforms || {},
    }))
  const result = { total: data.total || 0, items }
  if (result.total > 0) cacheSet(searchCache, cacheKey, { ts: Date.now(), data: result })
  return result
}

/**
 * 游戏详情：文本 meta + 封面优先。
 * 默认不请求截图/视频（showMedia=false），显著减小响应体；缓存 10 分钟并合并并发请求。
 */
const detailCache = new Map()
const detailInFlight = new Map()
const DETAIL_TTL = cfg.CACHE_TTL.detail

function detailFilters(includeMedia) {
  const fields = [...cfg.DETAIL_FILTERS.base]
  if (includeMedia) fields.push(...cfg.DETAIL_FILTERS.media)
  return fields.join(',')
}

async function getAppDetails(appid, cc = 'CN', lang = 'schinese', includeMedia = false) {
  const key = `${appid}|${cc}|${lang}|${includeMedia ? 'media' : 'lite'}`
  const cached = detailCache.get(key)
  if (cached && Date.now() - cached.ts < DETAIL_TTL) return cached.data
  if (detailInFlight.has(key)) return detailInFlight.get(key)

  const promise = (async () => {
    const filters = detailFilters(includeMedia)
    const url = cfg.urls.appDetails(appid, cc, lang, filters)
    const data = await getJSON(url)
    let entry = data[String(appid)]
    if (!entry || !entry.success) {
      // 换英文重试一次（仍用轻量 filters）
      const fallbackUrl = cfg.urls.appDetails(appid, cc, 'english', filters)
      const fb = await getJSON(fallbackUrl)
      entry = fb[String(appid)]
      if (!entry || !entry.success) throw new Error('游戏详情不可用')
    }
    const result = normalizeDetails(appid, entry.data)
    cacheSet(detailCache, key, { ts: Date.now(), data: result })
    return result
  })()

  detailInFlight.set(key, promise)
  try { return await promise } finally { detailInFlight.delete(key) }
}

function normalizeDetails(appid, d) {
  const price = d.price_overview
    ? {
        currency: d.price_overview.currency,
        initial: d.price_overview.initial,
        final: d.price_overview.final,
        discount: d.price_overview.discount_percent,
        initialFormatted: d.price_overview.initial_formatted,
        finalFormatted: d.price_overview.final_formatted,
      }
    : d.is_free
      ? { currency: '', initial: 0, final: 0, discount: 0, initialFormatted: '免费', finalFormatted: '免费 play' }
      : null

  return {
    appid,
    name: d.name || '',
    type: d.type || 'game',
    headerImage: d.header_image || '',
    capsuleImage: d.capsule_imagev5 || d.capsule_image || '',
    shortDescription: (d.short_description || '').replace(/<[^>]+>/g, '').trim(),
    developers: d.developers || [],
    publishers: d.publishers || [],
    releaseDate: d.release_date?.date || '',
    price,
    categories: (d.categories || []).map((c) => c.description),
    genres: (d.genres || []).map((g) => g.description),
    screenshots: (d.screenshots || []).map((s) => s.path_full || s.path_thumbnail),
    movies: (d.movies || []).map((m) => ({
      id: m.id,
      name: m.name || '',
      thumbnail: m.thumbnail || '',
      mp4: m.mp4?.['480'] || m.mp4?.max || '',
      webm: m.webm?.['480'] || m.webm?.max || '',
    })),
    achievementsTotal: d.achievements?.total || 0,
    achievementsHighlighted: (d.achievements?.highlighted || []).map((a) => ({
      name: a.name,
      description: a.description,
      icon: a.icon,
    })),
    metascore: d.metacritic?.score || null,
    platforms: d.platforms || {},
    contentDescriptors: (d.content_descriptors?.descriptors || []).map((x) => x.description),
  }
}

/**
 * 拉取商店页 HTML，按区域候选依次尝试（锁区游戏换区即可拿到）。
 * cc 优先级：传入的区域 > 配置中的回退区域列表。
 * 命中条件：2xx 且包含 </html>，避免把 302 的 "Moved Temporarily" 当成成功。
 */
async function fetchStoreHtml(appid, cc = 'CN', lang = 'english') {
  const ccs = [cc, ...cfg.STORE_REGION_FALLBACK].filter((v, i, a) => v && a.indexOf(v) === i)
  let lastErr = null
  for (const region of ccs) {
    try {
      const url = cfg.urls.appPage(appid, region, lang)
      const html = await getText(url, { retries: 1 })
      // 锁区页可能返回 200 但是极小/跳转壳，要求内容体量足够
      if (html && html.length > 8000 && /<\/html>/i.test(html)) return { html, cc: region }
    } catch (e) { lastErr = e }
  }
  throw lastErr || new Error('商店页全部区域均不可用')
}

/** 从商店页 HTML 解析好评率与评价总数 */
function parseReviews(html) {
  if (!html) return null
  let percent = null
  let total = 0
  // 商店页有多条 tooltip（近30天/全部语言/你的语言）。
  // 取评价总数最大的那条 = 全部语言总评，最准确。
  const re = /(\d+)%\s+of\s+the\s+([\d,]+)\s+user reviews/gi
  let m, best = 0
  while ((m = re.exec(html))) {
    const n = parseInt(m[2].replace(/,/g, ''), 10)
    if (n > best) { best = n; percent = parseInt(m[1], 10); total = n }
  }
  // 评价档位文字（取第一个非空）
  const descMatch = html.match(/game_review_summary[^>]*>\s*([^<]+)</i)
  let desc = descMatch ? descMatch[1].trim() : ''
  if (!desc) {
    const cls = html.match(/class="game_review_summary[^"]*"/i)
    if (cls) {
      const seg = html.slice(cls.index, cls.index + 300).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
      desc = seg.split(' ').slice(0, 4).join(' ')
    }
  }
  if (percent === null && !desc) return null
  return {
    reviewScoreDesc: desc,
    totalPositive: percent !== null && total ? Math.round((percent / 100) * total) : 0,
    totalNegative: percent !== null && total ? total - Math.round((percent / 100) * total) : 0,
    totalReviews: total,
    percent,
  }
}

/**
 * 用户评价汇总：优先 appreviews JSON（当前出口 IP 常被 302），
 * 失败则抓商店页 HTML 按多区域回退解析。cc 跟随用户当前选区。
 */
async function getReviews(appid, cc = 'CN', lang = 'english') {
  try {
    const url = cfg.urls.appreviews(appid, cc)
    const data = await getJSON(url, { retries: 1 })
    if (data && data.query_summary) {
      const s = data.query_summary
      const pos = s.total_positive || 0
      const neg = s.total_negative || 0
      const total = pos + neg
      return {
        reviewScoreDesc: s.review_score_desc || '',
        totalPositive: pos,
        totalNegative: neg,
        totalReviews: total,
        percent: total > 0 ? Math.round((pos / total) * 100) : null,
      }
    }
  } catch (e) { /* 落到 HTML 降级 */ }
  try {
    const { html } = await fetchStoreHtml(appid, cc, 'english') // 好评率 tooltip 仅英文页稳定
    return parseReviews(html)
  } catch (e) {
    return null
  }
}

/** 从商店页 HTML 解析「玩家标签」（ Popular user-defined tags，可在 glance_tags 区块找到） */
function parseUserTags(html) {
  if (!html) return []
  // 用户自定义标签就是商店页里所有 <a class="app_tag" ...>标签名</a>
  // （位于 glance_tags popular_tags 区块；"+"按钮是 div.app_tag，不会被匹配）
  const tags = []
  const re = /<a[^>]*class="app_tag"[^>]*>([\s\S]*?)<\/a>/gi
  let m
  while ((m = re.exec(html))) {
    const name = m[1].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').trim()
    if (name && name !== '+' && name !== '(?)' && !tags.includes(name)) tags.push(name)
  }
  return tags.slice(0, 12)
}

/** 玩家自定义标签：跟随选区抓商店页解析；失败返回空数组 */
async function getUserTags(appid, cc = 'CN', lang = 'schinese') {
  try {
    const { html } = await fetchStoreHtml(appid, cc, lang)
    return parseUserTags(html)
  } catch (e) {
    return []
  }
}

/**
 * 评价 + 玩家标签：并行拉取，缓存 10 分钟，合并并发请求。
 * 评价优先 appreviews JSON；标签走商店页。只有 JSON 不可用时才补抓英文页，
 * 避免过去「JSON → 中文页 → 英文页」串行三轮等待。
 */
const metaCache = new Map()
const metaInFlight = new Map()
const META_TTL = cfg.CACHE_TTL.meta

async function getStoreMeta(appid, cc = 'CN', lang = 'schinese') {
  const key = `${appid}|${cc}|${lang}`
  const cached = metaCache.get(key)
  if (cached && Date.now() - cached.ts < META_TTL) return cached.data
  if (metaInFlight.has(key)) return metaInFlight.get(key)

  const promise = (async () => {
    const reviewUrl = cfg.urls.appreviews(appid, cc)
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
    cacheSet(metaCache, key, { ts: Date.now(), data: result })
    return result
  })()

  metaInFlight.set(key, promise)
  try { return await promise } finally { metaInFlight.delete(key) }
}

/**
 * 账号真实愿望单：Steam 公开愿望单页把数据嵌在 SSR JSON 里：
 *   {"steamid":"...","items":[{"appid":123,"priority":1,"date_added":1690...}, ...]}
 * 页面对所有人可见（只要愿望单没设私密），无需登录。拿到 appid 后再批量 appdetails 补全名称/封面/价格。
 */
let wishlistCache = { key: '', items: null, ts: 0 }
let wishlistInFlight = null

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
  if (!force && wishlistCache.key === key && wishlistCache.items && Date.now() - wishlistCache.ts < cfg.CACHE_TTL.wishlist) {
    return wishlistCache.items
  }
  // 合并并发请求：刷新与自动加载同时触发时只拉一次
  if (wishlistInFlight && wishlistInFlight.key === key) return wishlistInFlight.promise

  const promise = (async () => {
    const url = cfg.urls.wishlist(steamid, lang, cc)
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
    const detailMap = parseSsrStoreItems(unescaped, cc)

    // 只对尚未拿到名称的游戏逐个补全（并发池，避免 400 与限流）
    const missing = items.filter((it) => !detailMap[String(it.appid)])
    await mapLimit(missing, 8, async (it) => {
      const appid = it.appid
      try {
        const data = await getJSON(cfg.urls.appDetails(appid, cc, lang, 'basic,price_overview'))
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
    wishlistCache = { key, items: result, ts: Date.now() }
    return result
  })()

  wishlistInFlight = { key, promise }
  try {
    return await promise
  } finally {
    wishlistInFlight = null
  }
}

/**
 * 从愿望单 SSR 页的 React Query 缓存里提取已内嵌的 StoreItem（首屏约 20 条）。
 * 结构：{"state":{"data":{...},"queryKey":["StoreItem","app_<id>",...]}}
 * 拿到 name 与 best_purchase_option（价格/折扣），封面用标准 CDN 构造，省去一次 appdetails 请求。
 */
function parseSsrStoreItems(html, cc) {
  const map = {}
  const pat = /"queryKey":\["StoreItem","app_(\d+)"/g
  let m
  while ((m = pat.exec(html))) {
    const appid = m[1]
    if (map[appid]) continue
    const st = html.lastIndexOf('"state":{"data":', m.index)
    if (st < 0) continue
    const s = html.indexOf('{', st + '"state":'.length)
    // 括号配对取 state 对象
    let depth = 0, end = -1, inStr = false, esc = false
    for (let i = s; i < html.length; i++) {
      const c = html[i]
      if (esc) { esc = false; continue }
      if (c === '\\') { esc = true; continue }
      if (c === '"') { inStr = !inStr; continue }
      if (inStr) continue
      if (c === '{') depth++
      else if (c === '}') { depth--; if (depth === 0) { end = i; break } }
    }
    if (end < 0) continue
    try {
      const state = JSON.parse(html.slice(s, end + 1))
      const d = state && state.data
      if (!d || !d.name) continue
      const bo = d.best_purchase_option || {}
      let discount = 0
      const ads = bo.active_discounts || []
      if (ads.length) discount = Number(ads[0].discount_pct || ads[0].discount_percent || 0) || 0
      const img = cfg.urls.headerImage(appid)
      map[appid] = {
        appid: Number(appid),
        name: d.name,
        image: img,
        price: bo.formatted_final_price
          ? { currency: CC_CURRENCY[cc] || 'USD', initial: 0, final: 0, discount,
              initialFormatted: bo.formatted_original_price || '', finalFormatted: bo.formatted_final_price }
          : null,
        percent: null,
        platforms: {},
      }
    } catch (e) {}
  }
  return map
}

/** 汇率：CNY 基准，缓存 12 小时。返回 { CNY:1, USD:..., ... } */
let ratesCache = { rates: null, ts: 0 }
async function getExchangeRates() {
  if (ratesCache.rates && Date.now() - ratesCache.ts < cfg.CACHE_TTL.rates) return ratesCache.rates
  try {
    const data = await getJSON(cfg.EXCHANGE_RATE_ENDPOINT, { retries: 1 })
    if (data && data.result === 'success' && data.rates) {
      ratesCache = { rates: data.rates, ts: Date.now() }
      return data.rates
    }
  } catch (e) {}
  // 兜底：配置中的静态汇率，离线也能换算
  return cfg.FALLBACK_RATES
}

/**
 * 探索发现：Steam 官方 featuredcategories 一次返回新品/即将推出/热销/特惠四个池子。
 * 合并去重后交给前端本地洗牌抽批，实现零额外网络的"换一批"随机探索。
 * 内存缓存 15 分钟，避免每次启动都请求；失败抛错由前端回退到固定热门词。
 */
let discoverCache = { items: null, ts: 0 }
async function getDiscover(cc = 'CN', lang = 'schinese') {
  if (discoverCache.items && Date.now() - discoverCache.ts < cfg.CACHE_TTL.discover) return discoverCache.items
  const data = await getJSON(cfg.urls.featuredCategories(cc, lang), { retries: 1 })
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
    const saleUrl = cfg.urls.specialsSearch(cc, lang)
    const saleData = await getJSON(saleUrl, { retries: 1 })
    const currency = (data.curr && data.curr.toLowerCase && data.curr.toLowerCase()) || 'cn'
    const sales = parseSearchHtml(saleData.results_html || '', currency)
    for (const it of sales) {
      // 只收有折扣的，避免掺入原价游戏拉低质量一致性
      if ((it.price?.discount || 0) > 0) add(it.appid, it.name, it.image, '特惠')
    }
  } catch (e) {}
  if (!items.length) throw new Error('发现列表为空')
  discoverCache = { items, ts: Date.now() }
  return items
}

/* 用户库存/成就实现已归档到 archive/library-core/steam-api-with-library.cjs，默认构建不再包含。 */

/** 启动时清理旧模块遗留缓存：超过 30 天未更新的缓存文件删除 */
function cleanupCaches() {
  const maxAge = cfg.CACHE_TTL.staleCleanup
  const now = Date.now()
  try {
    const dir = app.getPath('userData')
    for (const name of cfg.LEGACY_CACHE_FILES) {
      try {
        const f = path.join(dir, name)
        if (!fs.existsSync(f)) continue
        if (now - fs.statSync(f).mtimeMs > maxAge) fs.unlinkSync(f)
      } catch (e) {}
    }
  } catch (e) {}
}

module.exports = {
  applyProxy,
  cleanupCaches,
  searchStore,
  getAppDetails,
  getReviews,
  getUserTags,
  getStoreMeta,
  fetchStoreHtml,
  parseUserTags,
  parseReviews,
  getExchangeRates,
  getWishlist,
  getDiscover,
}
