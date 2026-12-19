const test = require('node:test')
const assert = require('node:assert/strict')
const { parseSearchHtml } = require('../parsers/search.parser.cjs')

test('does not expose search-tooltip review percentages as authoritative scores', () => {
  const html = `<a class="search_result_row" data-ds-appid="10" data-tooltip-html="92% of 1,000 user reviews are positive">
    <div class="search_capsule"><img src="https://example.test/cover.jpg"></div>
    <span class="title">Sample Game</span>
    <div class="discount_block" data-discount="0"><div class="discount_final_price">$9.99</div></div>
  </a>`
  const [item] = parseSearchHtml(html, 'USD', new Set())
  assert.equal(item.appid, 10)
  assert.equal(item.name, 'Sample Game')
  assert.equal(item.percent, null)
})
