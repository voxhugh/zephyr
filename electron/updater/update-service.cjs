function createUpdateService({ app, autoUpdater, getWindow, getSettings, platform = process.platform, timers = globalThis }) {
  const supported = platform === 'win32' && app.isPackaged
  let status = { state: supported ? 'idle' : 'unsupported', message: supported ? '尚未检查' : '仅正式版支持更新' }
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
    autoUpdater.on('checking-for-update', () => publish({ state: 'checking', message: '检查中…' }))
    autoUpdater.on('update-available', info => publish({ state: 'available', version: info.version, message: `发现 v${info.version}` }))
    autoUpdater.on('update-not-available', () => publish({ state: 'up-to-date', message: '已是最新' }))
    autoUpdater.on('download-progress', progress => {
      const percent = Math.max(0, Math.min(100, Math.round(Number(progress.percent) || 0)))
      publish({
        state: 'downloading',
        percent,
        message: percent > 0 ? `下载更新中 ${percent}%` : '下载更新中…',
      })
    })
    autoUpdater.on('update-downloaded', info => {
      publish({ state: 'installing', version: info.version, percent: 100, message: '下载完成，正在安装…' })
      timers.setTimeout(() => autoUpdater.quitAndInstall(false, true), 1200)
    })
    autoUpdater.on('error', error => publish({ state: 'error', message: `更新失败：${error?.message || String(error)}` }))
  }

  async function checkForUpdates() {
    if (!supported) return { ...status }
    if (['checking', 'downloading', 'installing'].includes(status.state)) return { ...status }
    try { await autoUpdater.checkForUpdates(); return { ...status } }
    catch (error) {
      publish({ state: 'error', message: `检查失败：${error?.message || String(error)}` })
      throw error
    }
  }

  async function downloadAndInstall() {
    if (!supported) throw new Error(status.message)
    if (status.state !== 'available') throw new Error('暂无可用更新')
    publish({ state: 'downloading', percent: 0, message: '下载更新中…' })
    try { await autoUpdater.downloadUpdate(); return { ...status } }
    catch (error) {
      publish({ state: 'error', message: `下载失败：${error?.message || String(error)}` })
      throw error
    }
  }

  function setEnabled(enabled) {
    if (!supported) return
    if (startupTimer) timers.clearTimeout(startupTimer)
    startupTimer = null
    if (!enabled) return
    startupTimer = timers.setTimeout(() => checkForUpdates().catch(() => {}), 30000)
    startupTimer.unref?.()
  }

  return { start: () => setEnabled(!!getSettings().autoCheckUpdates), setEnabled, getStatus: () => ({ ...status }), checkForUpdates, downloadAndInstall }
}
module.exports = { createUpdateService }
