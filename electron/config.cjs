/**
 * Backward-compatible configuration facade.
 * New code should import the narrow module it depends on from config/.
 */
module.exports = {
  ...require('./config/endpoints.cjs'),
  ...require('./config/network.cjs'),
  ...require('./config/cache.cjs'),
  ...require('./config/app.cjs'),
}
