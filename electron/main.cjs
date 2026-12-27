const { app, BrowserWindow, ipcMain, shell, Menu, session } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const { execFileSync } = require('node:child_process')
const steam = require('./steam-api.cjs')
const cfg = require('./config.cjs')
const { createDiskCacheCleaner } = require('./infrastructure/disk-cache.cjs')
const { createSettingsStore } = require('./settings/settings-store.cjs')
const { createSteamAccountDetector } = require('./steam/account-detector.cjs')
const { getSteamInstallRoots } = require('./steam/install-paths.cjs')
const { createMainWindow } = require('./window/main-window.cjs')
const { registerIpcHandlers } = require('./ipc/register-handlers.cjs')
const { autoUpdater } = require('electron-updater')
const { createUpdateService } = require('./updater/update-service.cjs')

app.setName('Zephyr')
app.commandLine.appendSwitch('disk-cache-size', String(cfg.DISK_CACHE_MAX_BYTES))

const settingsStore = createSettingsStore(app, cfg.LEGACY_USERDATA_DIR)
let settings = settingsStore.load()
let mainWindow = null
const updateService = createUpdateService({ app, autoUpdater, getWindow: () => mainWindow, getSettings: () => settings })

const detectSteamId = createSteamAccountDetector({
  fs,
  roots: () => getSteamInstallRoots({ env: process.env, execFileSync }),
  steamId64Base: cfg.STEAM_ID64_BASE,
})

function applyProxySettings(nextSettings = settings) {
  if (nextSettings.proxy === 'custom' && nextSettings.customProxy) {
    return steam.applyProxy(nextSettings.customProxy)
  }
  return steam.applyProxy('')
}

function openMainWindow() {
  mainWindow = createMainWindow({
    BrowserWindow,
    preloadPath: path.join(__dirname, 'preload.cjs'),
    iconPath: path.join(__dirname, '../build/icon.ico'),
    appRoot: __dirname,
    onClosed: () => { mainWindow = null },
  })
}

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null)
  try {
    await applyProxySettings()
  } catch (error) {
    console.error('Failed to apply proxy settings:', error)
  }
  steam.cleanupCaches()
  const cleanupDiskCache = createDiskCacheCleaner({
    session: session.defaultSession,
    cachePath: path.join(app.getPath('userData'), 'Cache'),
    maxBytes: cfg.DISK_CACHE_MAX_BYTES,
  })
  const runCleanup = () => {
    steam.cleanupCaches()
    return cleanupDiskCache().catch((error) => console.error('Failed to clean disk cache:', error))
  }
  await runCleanup()
  const cleanupTimer = setInterval(runCleanup, cfg.DISK_CLEANUP_INTERVAL)
  if (cleanupTimer.unref) cleanupTimer.unref()
  openMainWindow()
  updateService.start()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) openMainWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

registerIpcHandlers({
  ipcMain,
  shell,
  steam,
  getSettings: () => settings,
  saveSettings: (next) => {
    if (!settingsStore.save(next)) return false
    settings = next
    return true
  },
  detectSteamId,
  applyProxySettings: (next) => applyProxySettings(next),
  updateService,
})
