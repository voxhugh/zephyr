const path = require('node:path')
const fs = require('node:fs')

const DEFAULT_SETTINGS = {
  steamId: '',
  cc: 'CN',
  lang: 'schinese',
  targetCurrency: 'AUTO',
  proxy: 'system',
  customProxy: '',
  showMedia: false,
  autoCheckUpdates: true,
  theme: 'geek',
}

function createSettingsStore(app, legacyUserDataDir) {
  const settingsPath = () => path.join(app.getPath('userData'), 'settings.json')

  function migrateLegacyUserData() {
    try {
      const currentDir = app.getPath('userData')
      const currentSettings = path.join(currentDir, 'settings.json')
      if (fs.existsSync(currentSettings)) return
      const legacyDir = path.join(path.dirname(currentDir), legacyUserDataDir)
      const legacySettings = path.join(legacyDir, 'settings.json')
      if (fs.existsSync(legacySettings)) {
        fs.mkdirSync(currentDir, { recursive: true })
        fs.copyFileSync(legacySettings, currentSettings)
      }
    } catch {}
  }

  function load() {
    migrateLegacyUserData()
    try {
      const parsed = JSON.parse(fs.readFileSync(settingsPath(), 'utf8'))
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ...DEFAULT_SETTINGS }

      // Project onto the known key set so legacy/unknown fields never leak to the renderer.
      const next = { ...DEFAULT_SETTINGS }
      for (const key of Object.keys(DEFAULT_SETTINGS)) {
        if (parsed[key] !== undefined) next[key] = parsed[key]
      }
      if (next.proxy === 'none') next.proxy = 'system'
      if (typeof next.steamId !== 'string' || (next.steamId !== '' && !/^[0-9]{17}$/.test(next.steamId))) next.steamId = ''
      if (typeof next.cc !== 'string' || !/^[A-Z]{2}$/.test(next.cc)) next.cc = DEFAULT_SETTINGS.cc
      if (!['schinese', 'english', 'tchinese', 'japanese'].includes(next.lang)) next.lang = DEFAULT_SETTINGS.lang
      if (!['AUTO', 'CNY', 'HKD', 'USD', 'TWD', 'JPY', 'GBP', 'EUR', 'KRW'].includes(next.targetCurrency)) next.targetCurrency = DEFAULT_SETTINGS.targetCurrency
      if (!['system', 'custom'].includes(next.proxy)) next.proxy = 'system'
      if (typeof next.customProxy !== 'string' || next.customProxy.length > 2048) next.customProxy = ''
      if (next.proxy === 'custom' && next.customProxy) {
        try {
          const proxy = new URL(next.customProxy)
          if (!['http:', 'https:', 'socks5:'].includes(proxy.protocol) || !proxy.hostname) next.proxy = 'system'
        } catch { next.proxy = 'system' }
      }
      if (next.proxy !== 'custom') next.customProxy = ''
      if (typeof next.showMedia !== 'boolean') next.showMedia = DEFAULT_SETTINGS.showMedia
      if (typeof next.autoCheckUpdates !== 'boolean') next.autoCheckUpdates = DEFAULT_SETTINGS.autoCheckUpdates
      next.theme = 'geek'
      return next
    } catch {
      return { ...DEFAULT_SETTINGS }
    }
  }

  function save(settings) {
    try {
      fs.mkdirSync(path.dirname(settingsPath()), { recursive: true })
      fs.writeFileSync(settingsPath(), JSON.stringify(settings, null, 2), 'utf8')
      return true
    } catch {
      return false
    }
  }

  return { load, save }
}

module.exports = { createSettingsStore, DEFAULT_SETTINGS }
