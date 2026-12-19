function createUpdateService({ app, autoUpdater, getWindow, getSettings, platform = process.platform, timers = globalThis }) {
  const supported = platform === 'win32' && app.isPackaged
  let status = { state: supported ? 'idle' : 'unsupported', message: supported ? '尚未检查更新' : '仅正式版 Windows 安装包支持自动更新' }
  let interval = null
  let startupTimer = null

  function publish(next) {
    status = { ...status, ...next }
    const window = getWindow()
    if (window && !window.isDestroyed()) window.webContents.send('update-status', status)
  }

  if (supported) {
    autoUpdater.autoDownload = false
    autoUpdater.autoInstallOnAppQuit = false
    autoUpdater.allowPrerelease = false
    autoUpdater.on('checking-for-update', () => publish({ state: 'checking', message: '正在检查更新…' }))
    autoUpdater.on('update-available', info => publish({ state: 'available', version: info.version, message: `发现新版本 ${info.version}` }))
    autoUpdater.on('update-not-available', () => publish({ state: 'up-to-date', message: '当前已是最新版本' }))
    autoUpdater.on('download-progress', progress => publish({
      state: 'downloading',
      percent: Math.max(0, Math.min(100, Math.round(progress.percent || 0))),
      message: `正在下载更新 ${Math.round(progress.percent || 0)}%`,
    }))
    autoUpdater.on('update-downloaded', info => {
      publish({ state: 'installing', version: info.version, percent: 100, message: '下载完成并通过 SHA-512 完整性校验，正在重启安装…' })
      timers.setTimeout(() => autoUpdater.quitAndInstall(false, true), 1200)
    })
    autoUpdater.on('error', error => publish({ state: 'error', message: `更新失败：${error?.message || String(error)}` }))
  }

  async function checkForUpdates() {
    if (!supported) return { ...status }
    if (['checking', 'downloading', 'installing'].includes(status.state)) return { ...status }
    try { await autoUpdater.checkForUpdates(); return { ...status } }
    catch (error) {
      publish({ state: 'error', message: `检查更新失败：${error?.message || String(error)}` })
      throw error
    }
  }

  async function downloadAndInstall() {
    if (!supported) throw new Error(status.message)
    if (status.state !== 'available') throw new Error('当前没有可下载的更新')
    publish({ state: 'downloading', percent: 0, message: '正在下载更新…' })
    try { await autoUpdater.downloadUpdate(); return { ...status } }
    catch (error) {
      publish({ state: 'error', message: `下载更新失败：${error?.message || String(error)}` })
      throw error
    }
  }

  function setEnabled(enabled) {
    if (!supported) return
    if (interval) timers.clearInterval(interval)
    if (startupTimer) timers.clearTimeout(startupTimer)
    interval = startupTimer = null
    if (!enabled) return
    startupTimer = timers.setTimeout(() => checkForUpdates().catch(() => {}), 30000)
    interval = timers.setInterval(() => checkForUpdates().catch(() => {}), 6 * 60 * 60 * 1000)
    startupTimer.unref?.()
    interval.unref?.()
  }

  return { start: () => setEnabled(!!getSettings().autoCheckUpdates), setEnabled, getStatus: () => ({ ...status }), checkForUpdates, downloadAndInstall }
}
module.exports = { createUpdateService }
