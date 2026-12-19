const test = require('node:test')
const assert = require('node:assert/strict')
const { parseReviews } = require('../parsers/store.parser.cjs')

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

test('returns null when no review data is present', () => {
  assert.equal(parseReviews('<html><body>no reviews</body></html>'), null)
})
