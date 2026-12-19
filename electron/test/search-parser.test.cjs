const test = require('node:test')
const assert = require('node:assert/strict')
const { parseSearchHtml } = require('../parsers/search.parser.cjs')
const { reviewMatchFromTooltip } = require('../parsers/store.parser.cjs')

function row(tooltip) {
  return `<a class="search_result_row" data-ds-appid="10">
    <div class="search_capsule"><img src="https://example.test/cover.jpg"></div>
    <span class="title">Sample Game</span>
    <div class="discount_block" data-discount="0"><div class="discount_final_price">$9.99</div></div>
    ${tooltip ? `<div class="search_reviewscore"><span class="search_review_summary positive" data-tooltip-html="${tooltip}"></span></div>` : ''}
  </a>`
}

test('parses the all-language review rate from the search row tooltip', () => {
  const [item] = parseSearchHtml(row('特别好评&lt;br&gt;此游戏的 205,855 篇用户评测中有 80% 为好评。'), 'USD', reviewMatchFromTooltip)
  assert.equal(item.percent, 80)
})

test('parses English review tooltip on search rows', () => {
  const [item] = parseSearchHtml(row('89% of the 409,353 user reviews are positive'), 'USD', reviewMatchFromTooltip)
  assert.equal(item.percent, 89)
})

test('leaves percent null without a tooltip or parser', () => {
  const [noTip] = parseSearchHtml(row(''), 'USD', reviewMatchFromTooltip)
  assert.equal(noTip.percent, null)
  const [noParser] = parseSearchHtml(row('80% of the 100 user reviews are positive'), 'USD')
  assert.equal(noParser.percent, null)
})

function priceRow(priceText) {
  return `<a class="search_result_row" data-ds-appid="10">
    <div class="search_capsule"><img src="https://example.test/cover.jpg"></div>
    <span class="title">Sample Game</span>
    <div class="discount_block" data-discount="0"><div class="discount_final_price">${priceText}</div></div>
  </a>`
}

test('parses JPY prices into minor units like every other currency', () => {
  const [item] = parseSearchHtml(priceRow('¥2,600'), 'JPY')
  assert.equal(item.price.final, 260000)
  assert.equal(item.price.initial, 260000)
})

test('parses two-decimal currencies into minor units', () => {
  const [item] = parseSearchHtml(priceRow('$9.99'), 'USD')
  assert.equal(item.price.final, 999)
})
