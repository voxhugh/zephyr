const path = require('node:path')

function parseLoginUsers(vdf, steamId64Base) {
  const accounts = []
  const pattern = /"(\d{17})"\s*\{([^{}]*)\}/g
  let match
  while ((match = pattern.exec(vdf))) {
    const accountName = match[2].match(/"AccountName"\s*"([^"]*)"/i)?.[1] || ''
    const mostRecent = /"mostrecent"\s*"1"/i.test(match[2])
    accounts.push({
      steamId: match[1],
      accountId: String(BigInt(match[1]) - BigInt(steamId64Base)),
      accountName,
      source: 'loginusers.vdf',
      priority: mostRecent ? 2 : 1,
    })
  }
  return accounts
}

function createSteamAccountDetector({ fs, roots, steamId64Base }) {
  let scanned = false
  let cached = []

  return function detectSteamId() {
    if (scanned) return cached.map((account) => ({ ...account }))
    scanned = true
    const candidates = new Map()
    const add = (account, priority = 0, mtime = 0) => {
      const existing = candidates.get(account.steamId)
      if (existing) {
        if (!existing.accountName && account.accountName) existing.accountName = account.accountName
        existing.source = [...new Set([...existing.source.split(' + '), account.source])].join(' + ')
        existing.priority = Math.max(existing.priority, priority)
        existing.mtime = Math.max(existing.mtime, mtime)
        return
      }
      candidates.set(account.steamId, { ...account, priority, mtime })
    }

    const installRoots = [...new Set((typeof roots === 'function' ? roots() : roots || []).filter(Boolean))]
    for (const root of installRoots) {
      const userdata = path.join(root, 'userdata')
      try {
        if (!fs.existsSync(userdata)) continue
        const dirs = fs.readdirSync(userdata, { withFileTypes: true })
          .filter((entry) => entry.isDirectory() && /^\d+$/.test(entry.name))
          .map((entry) => ({
            accountId: entry.name,
            steamId: String(BigInt(steamId64Base) + BigInt(entry.name)),
            source: 'userdata',
            mtime: fs.statSync(path.join(userdata, entry.name)).mtimeMs,
          }))
        for (const entry of dirs) add(entry, 0, entry.mtime)
      } catch {}

      try {
        const loginUsersPath = path.join(root, 'config', 'loginusers.vdf')
        if (fs.existsSync(loginUsersPath)) {
          const vdf = fs.readFileSync(loginUsersPath, 'utf8')
          for (const account of parseLoginUsers(vdf, steamId64Base)) add(account, account.priority)
        }
      } catch {}
    }

    cached = [...candidates.values()]
      .sort((a, b) => b.priority - a.priority || b.mtime - a.mtime)
      .map(({ priority, mtime, ...account }) => account)
    return cached.map((account) => ({ ...account }))
  }
}

module.exports = { createSteamAccountDetector, parseLoginUsers }
