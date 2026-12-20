/** Pure parsers for Steam store HTML and wishlist SSR payloads. */
/** Extract review summary from a localized tooltip. */
function reviewMatchFromTooltip(text) {
  if (!text) return null
  // English: "89% of the 409,353 user reviews in your language are positive"
  let m = text.match(/(\d+)%\s+of\s+the\s+([\d,]+)\s+user reviews/i)
  if (m) return { percent: parseInt(m[1], 10), total: parseInt(m[2].replace(/,/g, ''), 10) }
  // Simplified Chinese: "205,855 篇用户评测中有 80% 为好评"
  m = text.match(/([\d,]+)\s*篇用户评测中有\s*(\d+)%\s*为好评/)
  if (m) return { percent: parseInt(m[2], 10), total: parseInt(m[1].replace(/,/g, ''), 10) }
  return null
}

/** Parse review scores and totals from store HTML. */
function parseReviews(html) {
  if (!html) return null
  let percent = null
  let total = 0
  // Only the game's own summary rows carry authoritative review tooltips.
  // Scanning every data-tooltip-html on the page also picks up recommendation
  // carousels for other apps; their much larger totals can overwrite this game's
  // rate with a foreign one (e.g. a 2,119-review title showing a 840,743-review rate).
  const rowRe = /<[^>]*\buser_reviews_summary_row\b[^>]*>/gi
  let rm
  while ((rm = rowRe.exec(html))) {
    const tip = rm[0].match(/data-tooltip-html="([^"]*)"/i)
    if (!tip) continue
    const match = reviewMatchFromTooltip(tip[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&'))
    if (match && match.total > total) {
      total = match.total
      percent = match.percent
    }
  }
  // Fallback for snippets that carry a summary row but no data attribute.
  if (total === 0) {
    const re = /(\d+)%\s+of\s+the\s+([\d,]+)\s+user reviews/gi
    let m, best = 0
    while ((m = re.exec(html))) {
      const n = parseInt(m[2].replace(/,/g, ''), 10)
      if (n > best) { best = n; percent = parseInt(m[1], 10); total = n }
    }
  }
  // Use the first available review label.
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

/** Parse user-defined tags from the store page. */
function parseUserTags(html) {
  if (!html) return []
  // User-defined tags are rendered as app_tag links.
  // The add-tag control is a div and is not matched.
  const tags = []
  const re = /<a[^>]*class="app_tag"[^>]*>([\s\S]*?)<\/a>/gi
  let m
  while ((m = re.exec(html))) {
    const name = m[1].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').trim()
    if (name && name !== '+' && name !== '(?)' && !tags.includes(name)) tags.push(name)
  }
  return tags.slice(0, 12)
}


/** Extract embedded StoreItem data from wishlist SSR cache to reuse names and prices. */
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
    // Match the state object's closing brace.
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


module.exports = { parseReviews, parseUserTags, parseSsrStoreItems, reviewMatchFromTooltip }
