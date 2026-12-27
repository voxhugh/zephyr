const fs = require('node:fs')
const path = require('node:path')

function directorySize(dir, readdir = fs.readdirSync, stat = fs.statSync) {
  let total = 0
  let entries
  try {
    entries = readdir(dir, { withFileTypes: true })
  } catch {
    return 0
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    try {
      if (entry.isDirectory()) total += directorySize(full, readdir, stat)
      else if (entry.isFile()) total += stat(full).size
    } catch {}
  }
  return total
}

/** Clears Chromium's HTTP cache when the on-disk directory exceeds the configured cap. */
function createDiskCacheCleaner({ session, cachePath, maxBytes, readdir = fs.readdirSync, stat = fs.statSync }) {
  return async function cleanupDiskCache() {
    if (directorySize(cachePath, readdir, stat) <= maxBytes) return false
    await session.clearCache()
    return true
  }
}

module.exports = { directorySize, createDiskCacheCleaner }
