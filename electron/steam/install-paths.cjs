const path = require('node:path')

const REGISTRY_KEYS = [
  ['HKCU\\Software\\Valve\\Steam', 'SteamPath'],
  ['HKLM\\SOFTWARE\\Valve\\Steam', 'InstallPath'],
  ['HKLM\\SOFTWARE\\WOW6432Node\\Valve\\Steam', 'InstallPath'],
]

function readRegistryPath(execFileSync, key, value) {
  try {
    const output = execFileSync('reg.exe', ['query', key, '/v', value], {
      encoding: 'utf8',
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
    const match = output.match(new RegExp('\\s' + value + '\\s+REG_\\w+\\s+(.+)$', 'im'))
    return match ? match[1].trim().replace(/^"|"$/g, '') : ''
  } catch {
    return ''
  }
}

function getSteamInstallRoots({ platform = process.platform, env = process.env, execFileSync } = {}) {
  if (platform !== 'win32') return []
  const candidates = []
  if (typeof execFileSync === 'function') {
    for (const [key, value] of REGISTRY_KEYS) {
      const root = readRegistryPath(execFileSync, key, value)
      if (root) candidates.push(root)
    }
  }
  if (env.STEAM_PATH) candidates.push(env.STEAM_PATH)
  for (const variable of ['ProgramFiles', 'ProgramFiles(x86)', 'ProgramW6432']) {
    if (env[variable]) candidates.push(path.join(env[variable], 'Steam'))
  }

  const unique = new Map()
  for (const candidate of candidates) {
    const root = path.resolve(candidate)
    unique.set(root.toLowerCase(), root)
  }
  return [...unique.values()]
}

module.exports = { getSteamInstallRoots, readRegistryPath, REGISTRY_KEYS }
