/** Pure parsing helpers for Steam search-page HTML. */
/** 从「¥45.00 / $6.99 / NT$ 1,180 / ₩22,000」里提取数字（分） */
function formattedToCents(text, currency, zeroDecimalCurrencies) {
  if (!text) return 0
  const m = text.replace(/,/g, '').match(/[\d.]+/)
  if (!m) return 0
  const num = parseFloat(m[0])
  if (isNaN(num)) return 0
  return zeroDecimalCurrencies.has(currency) ? Math.round(num) : Math.round(num * 100)
}

/**
 * 解析 Steam 搜索页 HTML。相比 storesearch API 的优势：
 *  - 名称随 l 参数本地化（简体中文能搜到中文名）
 *  - 带折扣百分比、原价、折扣价
 * 每条 .search_result_row：data-ds-appid、.title、capsule img、discount_block、好评率 tooltip
 */
function parseSearchHtml(html, currency, zeroDecimalCurrencies) {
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
      final = formattedToCents(finalTxt, currency, zeroDecimalCurrencies)
      initial = origTxt ? formattedToCents(origTxt, currency, zeroDecimalCurrencies) : final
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


module.exports = { formattedToCents, parseSearchHtml, decodeEntities }
