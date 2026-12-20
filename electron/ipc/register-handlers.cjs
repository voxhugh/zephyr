const { projectHomeUrl: PROJECT_HOME_URL } = require('../../shared/project-resources.json')

const ALLOWED_LANGUAGES = new Set(['schinese', 'english', 'tchinese', 'japanese'])
const ALLOWED_CURRENCIES = new Set(['AUTO', 'CNY', 'HKD', 'USD', 'TWD', 'JPY', 'GBP', 'EUR', 'KRW'])
const ALLOWED_SETTINGS = new Set(['steamId', 'cc', 'lang', 'targetCurrency', 'proxy', 'customProxy', 'showMedia', 'autoCheckUpdates', 'theme'])
const PROJECT_HOME = new URL(PROJECT_HOME_URL)

function requireAppId(value) {
  const appid = Number(value)
  if (!Number.isSafeInteger(appid) || appid <= 0) throw new Error('Invalid Steam app ID')
  return appid
}

function requireRegion(value, fallback) {
  const region = value || fallback
  if (typeof region !== 'string' || !/^[A-Z]{2}$/.test(region)) throw new Error('Invalid Steam region')
  return region
}

function requireLanguage(value, fallback) {
  const language = value || fallback
  if (typeof language !== 'string' || !ALLOWED_LANGUAGES.has(language)) throw new Error('Invalid Steam language')
  return language
}

function validateSettingsPatch(patch, current) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new Error('Invalid settings payload')
  for (const key of Object.keys(patch)) {
    if (!ALLOWED_SETTINGS.has(key)) throw new Error(`Unsupported setting: ${key}`)
  }
  const next = { ...current, ...patch }
  if (typeof next.steamId !== 'string' || (next.steamId !== '' && !/^\d{17}$/.test(next.steamId))) throw new Error('Steam ID must contain 17 digits')
  if (typeof next.cc !== 'string' || !/^[A-Z]{2}$/.test(next.cc)) throw new Error('Invalid price region')
  if (!ALLOWED_LANGUAGES.has(next.lang)) throw new Error('Invalid game language')
  if (!ALLOWED_CURRENCIES.has(next.targetCurrency)) throw new Error('Invalid target currency')
  if (!['system', 'custom'].includes(next.proxy)) throw new Error('Invalid proxy mode')
  if (typeof next.customProxy !== 'string' || next.customProxy.length > 2048) throw new Error('Invalid proxy address')
  if (next.proxy === 'custom' && next.customProxy) {
    let proxy
    try { proxy = new URL(next.customProxy) } catch { throw new Error('Invalid proxy URL') }
    if (!['http:', 'https:', 'socks5:'].includes(proxy.protocol) || !proxy.hostname) throw new Error('Unsupported proxy protocol')
  }
  if (typeof next.showMedia !== 'boolean') throw new Error('Invalid media setting')
  if (typeof next.autoCheckUpdates !== 'boolean') {
    if (typeof patch.autoCheckUpdates !== 'undefined') throw new Error('Invalid automatic update setting')
    next.autoCheckUpdates = true
  }
  next.theme = 'geek'
  return next
}

function validateExternalUrl(value) {
  let url
  try { url = new URL(value) } catch { throw new Error('Invalid external URL') }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error('External URL is not allowed')
  }
  const steamPath = url.pathname === '/wishlist/' || /^\/app\/\d+\/?$/.test(url.pathname)
  const steamStore = url.hostname === 'store.steampowered.com' && steamPath
  const projectHome = url.hostname === PROJECT_HOME.hostname
    && url.pathname.replace(/\/$/, '') === PROJECT_HOME.pathname.replace(/\/$/, '')
  if (!steamStore && !projectHome) throw new Error('External URL is not allowed')
  return url.toString()
}

function registerIpcHandlers({ ipcMain, shell, steam, getSettings, saveSettings, detectSteamId, applyProxySettings, updateService }) {
  function handle(name, fn) {
    ipcMain.handle(name, async (_event, ...args) => {
      try {
        return { ok: true, data: await fn(...args) }
      } catch (error) {
        return { ok: false, error: error?.message || String(error) }
      }
    })
  }

  handle('get-settings', () => getSettings())
  handle('save-settings', async (patch) => {
    const previous = getSettings()
    const next = validateSettingsPatch(patch, previous)
    await applyProxySettings(next)
    if (saveSettings(next) === false) {
      try { await applyProxySettings(previous) } catch {}
      throw new Error('Failed to save settings')
    }
    updateService?.setEnabled(next.autoCheckUpdates)
    return next
  })
  handle('get-update-status', () => updateService?.getStatus() || { state: 'unsupported', message: '更新服务不可用' })
  handle('check-for-updates', () => updateService?.checkForUpdates() || { state: 'unsupported', message: '更新服务不可用' })
  handle('download-update', () => updateService?.downloadAndInstall() || { state: 'unsupported', message: '更新服务不可用' })
  handle('detect-steam-id', () => detectSteamId())
  handle('search-store', (term, cc, lang) => {
    if (typeof term !== 'string' || term.length > 200) throw new Error('Search term must be 200 characters or fewer')
    const settings = getSettings()
    return steam.searchStore(term.trim(), requireRegion(cc, settings.cc), requireLanguage(lang, settings.lang || 'schinese'))
  })
  handle('get-app-details', (appid, includeMedia) => {
    const settings = getSettings()
    if (typeof includeMedia !== 'undefined' && typeof includeMedia !== 'boolean') throw new Error('Invalid media flag')
    return steam.getAppDetails(requireAppId(appid), settings.cc, settings.lang, !!includeMedia)
  })
  handle('get-store-reviews', (appid) => {
    const settings = getSettings()
    return steam.getStoreReviews(requireAppId(appid), settings.cc, settings.lang)
  })
  handle('get-user-tags', (appid) => {
    const settings = getSettings()
    return steam.getUserTags(requireAppId(appid), settings.cc, settings.lang)
  })
  handle('get-exchange-rates', () => steam.getExchangeRates())
  handle('get-discover', (cc, lang) => {
    const settings = getSettings()
    return steam.getDiscover(requireRegion(cc, settings.cc), requireLanguage(lang, settings.lang))
  })
  handle('open-external', (url) => shell.openExternal(validateExternalUrl(url)))
  handle('get-wishlist', (force) => {
    if (typeof force !== 'undefined' && typeof force !== 'boolean') throw new Error('Invalid wishlist refresh flag')
    const settings = getSettings()
    if (settings.steamId && !/^\d{17}$/.test(settings.steamId)) throw new Error('Invalid configured Steam ID')
    return steam.getWishlist(settings.steamId, settings.cc, settings.lang, !!force)
  })
}

module.exports = { registerIpcHandlers, validateSettingsPatch, validateExternalUrl, requireAppId }
