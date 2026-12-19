/** Backward-compatible configuration facade. */
module.exports = {
  ...require('./config/endpoints.cjs'),
  ...require('./config/network.cjs'),
  ...require('./config/cache.cjs'),
  ...require('./config/app.cjs'),
}
