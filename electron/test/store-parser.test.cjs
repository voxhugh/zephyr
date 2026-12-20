const test = require('node:test')
const assert = require('node:assert/strict')
const { parseReviews, parseSsrStoreItems } = require('../parsers/store.parser.cjs')

const page = (tooltip) => `<html><body>
  <a class="user_reviews_summary_row" data-tooltip-html="${tooltip}">summary</a>
  <div class="game_review_summary positive">特别好评</div>
</body></html>`

test('parses English all-language review tooltip', () => {
  const reviews = parseReviews(page('89% of the 409,353 user reviews in your language are positive'))
  assert.equal(reviews.percent, 89)
  assert.equal(reviews.totalReviews, 409353)
})

test('parses Simplified Chinese review tooltip', () => {
  const reviews = parseReviews(page('您语言的 205,855 篇用户评测中有 80% 为好评。'))
  assert.equal(reviews.percent, 80)
  assert.equal(reviews.totalReviews, 205855)
})

test('selects the review scope with the largest sample', () => {
  const html = page('过去 30 天内的 13,294 篇用户评测中有 93% 为好评。')
    .replace('</body>', `<a class="user_reviews_summary_row" data-tooltip-html="全部 409,353 篇用户评测中有 89% 为好评。"></a></body>`)
  const reviews = parseReviews(html)
  assert.equal(reviews.percent, 89)
  assert.equal(reviews.totalReviews, 409353)
})

test('ignores review tooltips from recommendation carousels', () => {
  // A small game's own summary must not be replaced by a larger app's tooltip
  // elsewhere on the page. This reproduces the "93% -> 60%" detail regression.
  const html = page('特别好评&lt;br&gt;此游戏的 2,119 篇用户评测中有 93% 为好评。')
    .replace('</body>', `
      <div class="recommendation_carousel">
        <a data-tooltip-html="Mixed&lt;br&gt;60% of the 840,743 user reviews are positive"></a>
      </div>
    </body>`)
  const reviews = parseReviews(html)
  assert.equal(reviews.percent, 93)
  assert.equal(reviews.totalReviews, 2119)
})

test('returns null when no review data is present', () => {
  assert.equal(parseReviews('<html><body>no reviews</body></html>'), null)
})

test('wishlist SSR entries carry names and images but never prices', () => {
  // SSR best_purchase_option prices follow the response region, so they must not
  // reach the card. Prices are resolved from appdetails with the configured region.
  const data = {
    appid: 1947910,
    name: 'OPUS',
    best_purchase_option: {
      final_price_in_cents: '10920',
      formatted_final_price: 'HK$ 109.20',
    },
  }
  const html = `<script>{"state":{"data":${JSON.stringify(data)}},"queryKey":["StoreItem","app_1947910","default_info"]}</script>`
  const map = parseSsrStoreItems(html, (appid) => `img/${appid}`)
  assert.equal(map['1947910'].name, 'OPUS')
  assert.equal(map['1947910'].image, 'img/1947910')
  assert.equal(map['1947910'].price, null)
})
