const path = require('node:path')

function createSteamAccountDetector({ fs, roots, steamId64Base }) {
  return function detectSteamId() {
    const candidates = []
    for (const root of roots) {
      const userdata = path.join(root, 'userdata')
      try {
        if (!fs.existsSync(userdata)) continue
        const dirs = fs.readdirSync(userdata, { withFileTypes: true })
          .filter((entry) => entry.isDirectory() && /^\d+$/.test(entry.name))
          .map((entry) => ({ name: entry.name, mtime: fs.statSync(path.join(userdata, entry.name)).mtimeMs }))
          .sort((a, b) => b.mtime - a.mtime)
        for (const entry of dirs) {
          const steam64 = String(BigInt(steamId64Base) + BigInt(entry.name))
          candidates.push({ accountId: entry.name, steamId: steam64, source: userdata })
        }
      } catch {}
    }
    try {
      const root = roots.find((candidate) => fs.existsSync(path.join(candidate, 'config', 'loginusers.vdf')))
      if (root) {
        const vdf = fs.readFileSync(path.join(root, 'config', 'loginusers.vdf'), 'utf8')
        const pattern = /"(\d{17})"\s*\{[\s\S]*?"AccountName"\s*"([^"]+)"[\s\S]*?"mostrecent"\s*"1"/g
        let match
        while ((match = pattern.exec(vdf))) {
          candidates.unshift({ steamId: match[1], accountName: match[2], source: 'loginusers.vdf' })
        }
      }
    } catch {}
    return candidates
  }
}

module.exports = { createSteamAccountDetector }
