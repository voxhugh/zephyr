/** Cache policy values are milliseconds unless explicitly named as an entry count. */
const CACHE_TTL = {
  search: 10 * 60 * 1000,
  detail: 10 * 60 * 1000,
  meta: 10 * 60 * 1000,
  metaFailure: 60 * 1000,
  wishlist: 10 * 60 * 1000,
  rates: 12 * 60 * 60 * 1000,
  ratesFallback: 5 * 60 * 1000,
  discover: 15 * 60 * 1000,
  staleCleanup: 30 * 24 * 60 * 60 * 1000,
}
const CACHE_MAX_ENTRIES = 200
const DISK_CLEANUP_INTERVAL = 6 * 60 * 60 * 1000
const DISK_CACHE_MAX_BYTES = 64 * 1024 * 1024
module.exports = { CACHE_TTL, CACHE_MAX_ENTRIES, DISK_CLEANUP_INTERVAL, DISK_CACHE_MAX_BYTES }
