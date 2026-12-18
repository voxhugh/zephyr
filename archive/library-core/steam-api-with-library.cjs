/**
 * Steam API 请求层（Electron 主进程）
 * 全部通过 Electron net 模块发出，net 默认遵循系统代理；
 * 也支持用户在设置里指定自定义代理（地址由用户填写，不预置任何端口）。
 */
const { net, session, app } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

let customProxy = '' // 自定义代理地址，或空字符串（跟随系统）
let requestTimeout = 20000

/** 简单延时（用于请求节流，规避 Steam Akamai 限流 403） */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/**
 * 双通道网络模型：
 *   主通道 = 用户设置的代理（system / custom / direct），即 defaultSession
 *   备用通道 = 与主通道相反（代理挂了就直连，直连不通就用系统代理）
 * Steam 各域名可达性不同：api.steampowered.com 国内必须代理，
 * store.steampowered.com 国内可直连。任一通道失败就切另一条，覆盖
 * 403/429/连接拒绝/超时，避免"断代理后商店也瘫痪"或"代理被限流后全挂"。
 */
let proxyMode = 'system' // 'system' | 'custom' | 'direct'
let altSession = null     // 备用通道 session

function applyProxy(proxyUrl) {
  // proxyUrl: 'direct' = 直连 | '' = 跟随系统 | 'http://...' = 自定义
  customProxy = proxyUrl || ''
  if (proxyUrl === 'direct') {
    proxyMode = 'direct'
    session.defaultSession.setProxy({ mode: 'direct' })
  } else if (customProxy) {
    proxyMode = 'custom'
    session.defaultSession.setProxy({ proxyRules: customProxy })
  } else {
    proxyMode = 'system'
    session.defaultSession.setProxy({ mode: 'system' })
  }
  // 备用通道：主通道是代理→备用直连；主通道是直连→备用走（自定义/系统）代理
  if (!altSession) altSession = session.fromPartition('zephyr-alternate', { cache: false })
  if (proxyMode === 'direct') {
    if (customProxy) altSession.setProxy({ proxyRules: customProxy })
    else altSession.setProxy({ mode: 'system' })
  } else {
    altSession.setProxy({ mode: 'direct' })
  }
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
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
          'Cookie': 'birthtime=283993201; lastagecheckage=1-January-1979; wants_mature_content=1; mature_content=1',
          ...headers,
        },
      }
      if (useAlt) reqOpts.session = getAltSession()
      const req = net.request(reqOpts)
      let raw = ''
      req.on('response', (response) => {
        const status = response.statusCode
        response.on('data', (c) => { raw += c.toString('utf8') })
        response.on('end', () => {
          const good = status >= 200 && status < 300 && raw.trim() && (!htmlMode || /<html|<!doctype/i.test(raw))
          if (good) return settle({ ok: true, data: raw, status })
          const err = status >= 200 && status < 300
            ? new Error('响应内容异常')
            : httpError(status, useAlt)
          if (attempt < retries) return setTimeout(() => doRequest(attempt + 1), 500 * (attempt + 1))
          settle({ ok: false, status, err })
        })
        response.on('error', (e) => {
          if (attempt < retries) return setTimeout(() => doRequest(attempt + 1), 500 * (attempt + 1))
          settle({ ok: false, err: e })
        })
      })
      req.on('error', (e) => {
        if (attempt < retries) return setTimeout(() => doRequest(attempt + 1), 500 * (attempt + 1))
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

/** 区域 → 币种码（把搜索页已格式化的价格还原为「分」时需要） */
const CC_CURRENCY = {
  CN: 'CNY', US: 'USD', HK: 'HKD', TW: 'TWD', JP: 'JPY',
  GB: 'GBP', DE: 'EUR', FR: 'EUR', KR: 'KRW', CA: 'CAD', AU: 'AUD', BR: 'BRL', RU: 'RUB',
}
/** 无小数位的币种 */
const ZERO_DECIMAL = new Set(['JPY', 'KRW', 'TWD'])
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
const SEARCH_TTL = 10 * 60 * 1000
async function searchStore(term, cc = 'CN', lang = 'schinese') {
  const cacheKey = `${term}|${cc}|${lang}`
  const cached = searchCache.get(cacheKey)
  if (cached && Date.now() - cached.ts < SEARCH_TTL) return cached.data

  const currency = CC_CURRENCY[cc] || 'USD'
  try {
    const url = `https://store.steampowered.com/search/?term=${encodeURIComponent(term)}&cc=${cc.toLowerCase()}&l=${lang}`
    const html = await getText(url, { retries: 1 })
    const items = parseSearchHtml(html, currency)
    if (items.length > 0) {
      const data = { total: items.length, items }
      searchCache.set(cacheKey, { ts: Date.now(), data })
      return data
    }
  } catch (e) { /* 落到 API 回退 */ }

  // 回退：storesearch API（无折扣、英文优先，但稳定）
  const url = `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(term)}&l=${lang}&cc=${cc}`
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
  if (result.total > 0) searchCache.set(cacheKey, { ts: Date.now(), data: result })
  return result
}

/** 游戏详情：封面、截图、视频、标签、成就总数、价格 */
async function getAppDetails(appid, cc = 'CN', lang = 'schinese') {
  const url = `https://store.steampowered.com/api/appdetails?appids=${appid}&cc=${cc}&l=${lang}`
  const data = await getJSON(url)
  const entry = data[String(appid)]
  if (!entry || !entry.success) {
    // 换英文重试一次
    const fallbackUrl = `https://store.steampowered.com/api/appdetails?appids=${appid}&cc=${cc}&l=english`
    const fb = await getJSON(fallbackUrl)
    const fbEntry = fb[String(appid)]
    if (!fbEntry || !fbEntry.success) throw new Error('游戏详情不可用')
    return normalizeDetails(appid, fbEntry.data)
  }
  return normalizeDetails(appid, entry.data)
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
 * cc 优先级：传入的区域 > HK > US > CN > JP。
 * 命中条件：2xx 且包含 </html>，避免把 302 的 "Moved Temporarily" 当成成功。
 */
async function fetchStoreHtml(appid, cc = 'CN', lang = 'english') {
  const ccs = [cc, 'HK', 'US', 'CN', 'JP'].filter((v, i, a) => v && a.indexOf(v) === i)
  let lastErr = null
  for (const region of ccs) {
    try {
      const url = `https://store.steampowered.com/app/${appid}/?cc=${region}&l=${lang}`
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
    const url = `https://store.steampowered.com/appreviews/${appid}?json=1&language=all&purchase_type=all&num_per_page=0&filter=summary&cc=${cc}`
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

/** 一次商店页请求同时取回评价 + 玩家标签，避免重复抓取 */
async function getStoreMeta(appid, cc = 'CN', lang = 'schinese') {
  // 先试 appreviews JSON
  let reviews = null
  try {
    const url = `https://store.steampowered.com/appreviews/${appid}?json=1&language=all&purchase_type=all&num_per_page=0&filter=summary&cc=${cc}`
    const data = await getJSON(url, { retries: 1 })
    if (data && data.query_summary) {
      const s = data.query_summary
      const pos = s.total_positive || 0, neg = s.total_negative || 0, total = pos + neg
      reviews = {
        reviewScoreDesc: s.review_score_desc || '', totalPositive: pos, totalNegative: neg,
        totalReviews: total, percent: total > 0 ? Math.round((pos / total) * 100) : null,
      }
    }
  } catch (e) {}

  let tags = []
  try {
    // 标签用用户语言抓（如「功夫朋克」）
    const { html } = await fetchStoreHtml(appid, cc, lang)
    tags = parseUserTags(html)
    if (!reviews || reviews.percent === null || reviews.totalReviews < 10) {
      // 本地化页无英文 tooltip，或 JSON 数据不完整 → 补抓英文页拿权威好评率
      try {
        const { html: enHtml } = await fetchStoreHtml(appid, cc, 'english')
        const enReviews = parseReviews(enHtml)
        if (enReviews && enReviews.percent !== null && enReviews.totalReviews >= (reviews?.totalReviews || 0)) {
          reviews = enReviews
        }
      } catch (e) {}
      if (!reviews) reviews = parseReviews(html)
    }
  } catch (e) {}
  return { reviews, tags }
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
  if (!force && wishlistCache.key === key && wishlistCache.items && Date.now() - wishlistCache.ts < 10 * 60 * 1000) {
    return wishlistCache.items
  }
  // 合并并发请求：刷新与自动加载同时触发时只拉一次
  if (wishlistInFlight && wishlistInFlight.key === key) return wishlistInFlight.promise

  const promise = (async () => {
    const url = `https://store.steampowered.com/wishlist/profiles/${steamid}/?l=${lang}&cc=${cc}`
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
        const data = await getJSON(`https://store.steampowered.com/api/appdetails?appids=${appid}&cc=${cc}&l=${lang}&filters=basic,price_overview`)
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
      const img = `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appid}/header.jpg`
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
  if (ratesCache.rates && Date.now() - ratesCache.ts < 12 * 3600 * 1000) return ratesCache.rates
  try {
    const data = await getJSON('https://open.er-api.com/v6/latest/CNY', { retries: 1 })
    if (data && data.result === 'success' && data.rates) {
      ratesCache = { rates: data.rates, ts: Date.now() }
      return data.rates
    }
  } catch (e) {}
  // 兜底：内置静态汇率（2026-12），离线也能换算
  return { CNY: 1, USD: 0.149, HKD: 1.167, TWD: 4.941, JPY: 24.15, GBP: 0.1166, EUR: 0.1392, KRW: 200.6 }
}

/**
 * 用户库存：游戏数 + 时长。playtime_forever 单位为分钟。
 * 注意：GetOwnedGames 的 name 恒为英文（其 l 参数无效），因此按用户语言设置
 * 用 appdetails（filters=basic）补全本地化名称。
 * 关键：Steam 对高频 appdetails 请求会返回 403（Akamai 限流），故采用：
 *   磁盘持久化缓存（一次补全长期复用）+ 低并发(5) + 请求节流 + 失败降级（保留英文名）。
 */
const localizedNamesFile = () => {
  try { return path.join(app.getPath('userData'), 'localized-names.json') } catch (e) { return '' }
}
function loadLocalizedNames() {
  try {
    const f = localizedNamesFile()
    if (f && fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'))
  } catch (e) {}
  return {}
}
function saveLocalizedNames(obj) {
  try {
    const f = localizedNamesFile()
    if (f) fs.writeFileSync(f, JSON.stringify(obj), 'utf8')
  } catch (e) {}
}

async function getOwnedGames(steamid, apiKey, includeFree = true, cc = 'CN', lang = 'schinese') {
  const url = `https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?key=${encodeURIComponent(apiKey)}&steamid=${steamid}&include_appinfo=true&include_played_free_games=${includeFree}&format=json`
  const data = await getJSON(url)
  if (data.error || !data.response) {
    throw new Error(data.error?.error_description || '无法获取库存，请检查 Steam ID 与 API Key')
  }
  const raw = data.response.games || []
  const games = raw.map((g) => ({
    appid: g.appid,
    name: g.name || `App ${g.appid}`,
    playtimeMinutes: g.playtime_forever || 0,
    playtimeTwoWeeks: g.playtime_2weeks || 0,
    iconUrl: g.img_icon_url
      ? `https://media.steampowered.com/steamcommunity/public/images/apps/${g.appid}/${g.img_icon_url}.jpg`
      : '',
    // 统一用稳定的标准 CDN，img_header_url 常为空导致封面裂图
    headerUrl: `https://steamcdn-a.akamaihd.net/steam/apps/${g.appid}/header.jpg`,
  }))

  // 英文环境无需补全；其余语言用「磁盘缓存 + 低并发节流」补本地化名
  if (lang && lang !== 'english') {
    const allNames = loadLocalizedNames()
    const bucket = allNames[lang] || (allNames[lang] = {})
    // 按游玩时长排序后取需要补全的（用户最常玩的优先本地化），单批上限避免长时间阻塞与限流。
    // 磁盘缓存持久化，用户多次进入游戏库会逐步补全全部游戏的本地化名。
    const sortedNeed = [...games].sort((a, b) => b.playtimeMinutes - a.playtimeMinutes)
      .filter((g) => !bucket[g.appid]).slice(0, 150)
    let dirty = false
    if (sortedNeed.length) {
      // 低并发 + 节流：每个请求之间稍作间隔，避免集中触发 403
      let cursor = 0
      const workers = Array.from({ length: 5 }, async () => {
        while (cursor < sortedNeed.length) {
          const g = sortedNeed[cursor++]
          try {
            const d = await getJSON(`https://store.steampowered.com/api/appdetails?appids=${g.appid}&cc=${cc}&l=${lang}&filters=basic`, { retries: 0 })
            const v = d && d[String(g.appid)]
            if (v && v.success && v.data && v.data.name) {
              bucket[g.appid] = v.data.name
              dirty = true
            }
          } catch (e) { /* 限流失败：保留英文名，缓存下次再补 */ }
          await sleep(120)
        }
      })
      await Promise.all(workers)
      if (dirty) saveLocalizedNames(allNames)
    }
    for (const g of games) {
      if (bucket[g.appid]) g.name = bucket[g.appid]
    }
  }

  games.sort((a, b) => b.playtimeMinutes - a.playtimeMinutes)
  return { gameCount: data.response.game_count || games.length, games }
}

/** 单个游戏的成就完成度。GetPlayerAchievements 会返回全部成就（含 achieved=0） */
async function getPlayerAchievements(steamid, apiKey, appid) {
  const url = `https://api.steampowered.com/ISteamUserStats/GetPlayerAchievements/v1/?key=${encodeURIComponent(apiKey)}&steamid=${steamid}&appid=${appid}&l=english&format=json`
  const data = await getJSON(url)
  const ps = data.playerstats
  if (!ps || ps.success !== true || !Array.isArray(ps.achievements)) {
    return null
  }
  const list = ps.achievements
  const unlocked = list.filter((a) => a.achieved === 1).length
  return {
    appid,
    total: list.length,
    unlocked,
    percent: list.length > 0 ? Math.round((unlocked / list.length) * 100) : 0,
    achievements: list.map((a) => ({
      name: a.name,
      apiname: a.apiname,
      achieved: a.achieved === 1,
      unlocktime: a.unlocktime || 0,
    })),
  }
}

/** 并发批量拉取成就，带并发上限，避免触发 Steam 限流 */
async function getAchievementsBatch(steamid, apiKey, appids, concurrency = 6, onProgress = null) {
  const results = {}
  let cursor = 0
  let done = 0
  const worker = async () => {
    while (cursor < appids.length) {
      const appid = appids[cursor++]
      try {
        const r = await getPlayerAchievements(steamid, apiKey, appid)
        if (r) results[appid] = r
      } catch (e) {
        // 单个游戏失败不影响其余
      }
      done++
      if (onProgress) onProgress(done, appids.length)
    }
  }
  const n = Math.min(concurrency, appids.length)
  await Promise.all(Array.from({ length: n }, () => worker()))
  return results
}

/** 用户摘要（头像、昵称）：公开接口，无需 API Key */
async function getPlayerSummary(steamid, apiKey) {
  try {
    const url = `https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/?key=${encodeURIComponent(apiKey)}&steamids=${steamid}&format=json`
    const data = await getJSON(url)
    const p = data.response?.players?.[0]
    if (!p) return null
    return {
      steamid: p.steamid,
      personaname: p.personaname,
      avatar: p.avatarfull || p.avatar,
      profileurl: p.profileurl,
      personastate: p.personastate,
    }
  } catch (e) {
    return null
  }
}

/* ---------------- 游戏库磁盘缓存 + 增量刷新 ---------------- */
const libraryCacheFile = () => {
  try { return path.join(app.getPath('userData'), 'library-cache.json') } catch (e) { return '' }
}
const LIBRARY_TTL = 7 * 24 * 60 * 60 * 1000 // 缓存保鲜期 7 天

function loadLibraryCache() {
  try {
    const f = libraryCacheFile()
    if (f && fs.existsSync(f)) {
      const obj = JSON.parse(fs.readFileSync(f, 'utf8'))
      if (obj && obj.key && Array.isArray(obj.games)) return obj
    }
  } catch (e) {}
  return null
}
function saveLibraryCache(obj) {
  try {
    const f = libraryCacheFile()
    if (f) fs.writeFileSync(f, JSON.stringify(obj), 'utf8')
  } catch (e) {}
}

/**
 * 聚合游戏库：磁盘缓存优先，冷启动零网络；手动刷新走增量。
 * - 非 force 且缓存新鲜 → 直接返回，零请求。
 * - force → 重拉游戏列表/资料（各 1 个请求），成就仅补「新增 + 时长变化」的游戏，其余复用缓存。
 * - 网络失败但有旧缓存 → 返回旧缓存并标记 stale，避免整块瘫痪。
 */
async function getLibrary(force, steamid, apiKey, includeFree, cc, lang) {
  const key = `${steamid}|${cc}|${lang}`
  const cached = loadLibraryCache()
  const fresh = cached && cached.key === key && (Date.now() - (cached.ts || 0) < LIBRARY_TTL)

  if (!force && fresh) return { ...cached, fromCache: true, stale: false }

  let gamesRes = null, profile = null, netError = null
  try {
    const [g, p] = await Promise.all([
      getOwnedGames(steamid, apiKey, includeFree, cc, lang),
      getPlayerSummary(steamid, apiKey),
    ])
    gamesRes = g
    profile = p
  } catch (e) {
    netError = e
  }

  if (!gamesRes) {
    if (cached && cached.key === key) {
      return { ...cached, fromCache: true, stale: true, error: netError?.message }
    }
    throw netError || new Error('无法获取游戏库')
  }

  const games = gamesRes.games
  const gameIds = games.map((g) => Number(g.appid))
  const oldAch = (cached && cached.key === key && cached.achievements) ? cached.achievements : {}
  const oldGames = (cached && cached.key === key && cached.games) ? cached.games : []
  const oldGameMap = {}
  for (const g of oldGames) oldGameMap[Number(g.appid)] = g

  // 增量：新增游戏、缺成就数据、或游玩时长变化（可能解锁新成就）才重新拉取
  const needIds = gameIds.filter((id) => {
    if (!oldAch[id]) return true
    const og = oldGameMap[id]
    if (!og) return true
    const ng = games.find((g) => Number(g.appid) === id)
    if (ng && ng.playtimeMinutes !== og.playtimeMinutes) return true
    return false
  })
  let freshAch = {}
  if (needIds.length) freshAch = await getAchievementsBatch(steamid, apiKey, needIds, 6)
  const achievements = { ...oldAch, ...freshAch }
  // 清理已不在库中的游戏成就，避免缓存无限膨胀
  for (const id of Object.keys(achievements)) {
    if (!gameIds.includes(Number(id))) delete achievements[id]
  }

  const result = {
    key, ts: Date.now(),
    profile, games, achievements,
    gameCount: gamesRes.gameCount,
    fromCache: false, stale: false,
    fetchedAch: needIds.length,
  }
  saveLibraryCache(result)
  return result
}

/** 启动时清理过期缓存：超过 30 天未更新的缓存文件删除，下次用到时重建 */
function cleanupCaches() {
  const maxAge = 30 * 24 * 60 * 60 * 1000
  const now = Date.now()
  try {
    const dir = app.getPath('userData')
    for (const name of ['library-cache.json', 'localized-names.json']) {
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
  getLibrary,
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
  getOwnedGames,
  getPlayerAchievements,
  getAchievementsBatch,
  getPlayerSummary,
}
