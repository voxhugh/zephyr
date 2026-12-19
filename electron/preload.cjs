const { contextBridge, ipcRenderer } = require('electron')

const call = (channel, ...args) => ipcRenderer.invoke(channel, ...args)

contextBridge.exposeInMainWorld('steamVault', {
  getSettings: () => call('get-settings'),
  saveSettings: (s) => call('save-settings', s),
  detectSteamId: () => call('detect-steam-id'),
  searchStore: (term, cc, lang) => call('search-store', term, cc, lang),
  getAppDetails: (appid, includeMedia) => call('get-app-details', appid, includeMedia),
  getStoreMeta: (appid) => call('get-store-meta', appid),
  getStoreReviews: (appid) => call('get-store-reviews', appid),
  getUserTags: (appid) => call('get-user-tags', appid),
  getExchangeRates: () => call('get-exchange-rates'),
  getDiscover: (cc, lang) => call('get-discover', cc, lang),
  openExternal: (url) => call('open-external', url),
  getWishlist: (force) => call('get-wishlist', force),
  getUpdateStatus: () => call('get-update-status'),
  checkForUpdates: () => call('check-for-updates'),
  downloadUpdate: () => call('download-update'),
  onUpdateStatus: (callback) => {
    const listener = (_event, status) => callback(status)
    ipcRenderer.on('update-status', listener)
    return () => ipcRenderer.removeListener('update-status', listener)
  },
})
