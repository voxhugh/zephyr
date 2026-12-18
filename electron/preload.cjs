const { contextBridge, ipcRenderer } = require('electron')

const call = (channel, ...args) => ipcRenderer.invoke(channel, ...args)

contextBridge.exposeInMainWorld('steamVault', {
  getSettings: () => call('get-settings'),
  saveSettings: (s) => call('save-settings', s),
  detectSteamId: () => call('detect-steam-id'),
  searchStore: (term, cc, lang) => call('search-store', term, cc, lang),
  getAppDetails: (appid, includeMedia) => call('get-app-details', appid, includeMedia),
  getReviews: (appid) => call('get-reviews', appid),
  getStoreMeta: (appid) => call('get-store-meta', appid),
  getExchangeRates: () => call('get-exchange-rates'),
  getDiscover: (cc, lang) => call('get-discover', cc, lang),
  openExternal: (url) => call('open-external', url),
  openPath: (p) => call('open-path', p),
  getWishlist: (force) => call('get-wishlist', force),
})
