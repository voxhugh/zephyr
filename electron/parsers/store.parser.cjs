/** Pure parsers for Steam store HTML and wishlist SSR payloads. */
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


/**
 * 从愿望单 SSR 页的 React Query 缓存里提取已内嵌的 StoreItem（首屏约 20 条）。
 * 结构：{"state":{"data":{...},"queryKey":["StoreItem","app_<id>",...]}}
 * 拿到 name 与 best_purchase_option（价格/折扣），封面用标准 CDN 构造，省去一次 appdetails 请求。
 */
function parseSsrStoreItems(html, cc, currencyByRegion, headerImage) {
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
      const img = headerImage(appid)
      map[appid] = {
        appid: Number(appid),
        name: d.name,
        image: img,
        price: bo.formatted_final_price
          ? { currency: currencyByRegion[cc] || 'USD', initial: 0, final: 0, discount,
              initialFormatted: bo.formatted_original_price || '', finalFormatted: bo.formatted_final_price }
          : null,
        percent: null,
        platforms: {},
      }
    } catch (e) {}
  }
  return map
}


module.exports = { parseReviews, parseUserTags, parseSsrStoreItems }
