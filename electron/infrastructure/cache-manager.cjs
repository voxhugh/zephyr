const DEFAULT_MAX_ENTRIES = 200

function getFresh(cache, key, ttl, now = Date.now()) {
  const entry = cache.get(key)
  if (!entry) return undefined
  if (now - entry.ts >= ttl) {
    cache.delete(key)
    return undefined
  }
  // Touch the entry so eviction is least-recently-used rather than oldest-created.
  cache.delete(key)
  cache.set(key, entry)
  return entry.data
}

function setBounded(cache, key, entry, maxEntries = DEFAULT_MAX_ENTRIES) {
  cache.delete(key)
  cache.set(key, entry)
  while (cache.size > maxEntries) {
    const oldestKey = cache.keys().next().value
    if (oldestKey === undefined) break
    cache.delete(oldestKey)
  }
}

function runInFlight(inFlight, key, task) {
  if (inFlight.has(key)) return inFlight.get(key)
  const promise = Promise.resolve().then(task)
  inFlight.set(key, promise)
  promise.finally(() => {
    if (inFlight.get(key) === promise) inFlight.delete(key)
  }).catch(() => {})
  return promise
}

module.exports = { getFresh, setBounded, runInFlight }
