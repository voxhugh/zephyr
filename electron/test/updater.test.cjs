const test = require('node:test')
const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const { createUpdateService } = require('../updater/update-service.cjs')

function harness() {
  const updater = new EventEmitter()
  updater.checkForUpdates = async () => updater.emit('update-available', { version: '1.4.0' })
  updater.downloadUpdate = async () => updater.emit('download-progress', { percent: 45 })
  updater.quitAndInstall = () => { updater.installed = true }
  const timers = {
    scheduled: [],
    setTimeout(fn, ms) { const x = { fn, ms, unref() {} }; this.scheduled.push(x); return x },
    clearTimeout(x) { x.cleared = true },
    setInterval(fn, ms) { const x = { fn, ms, unref() {} }; this.scheduled.push(x); return x },
    clearInterval(x) { x.cleared = true },
  }
  const service = createUpdateService({ app: { isPackaged: true }, autoUpdater: updater, getWindow: () => null, getSettings: () => ({ autoCheckUpdates: true }), platform: 'win32', timers })
  return { updater, timers, service }
}

test('only enables updates for packaged Windows builds', () => {
  const service = createUpdateService({ app: { isPackaged: true }, autoUpdater: new EventEmitter(), getWindow: () => null, getSettings: () => ({ autoCheckUpdates: true }), platform: 'linux' })
  assert.equal(service.getStatus().state, 'unsupported')
})

test('checks for updates and downloads only after an explicit request', async () => {
  const { updater, service } = harness()
  assert.equal(updater.autoDownload, false)
  await service.checkForUpdates()
  assert.equal(service.getStatus().state, 'available')
  await service.downloadAndInstall()
  assert.equal(service.getStatus().state, 'downloading')
  updater.emit('update-downloaded', { version: '1.4.0' })
  assert.equal(service.getStatus().state, 'installing')
})

test('download progress is reported with exact percent', async () => {
  const { updater, service } = harness()
  await service.checkForUpdates()
  await service.downloadAndInstall()
  assert.equal(service.getStatus().percent, 45)
  assert.equal(service.getStatus().message, '下载更新中 45%')
  updater.emit('download-progress', { percent: 92 })
  assert.equal(service.getStatus().percent, 92)
  assert.equal(service.getStatus().message, '下载更新中 92%')
  updater.emit('download-progress', { percent: 100 })
  assert.equal(service.getStatus().percent, 100)
})

test('startup check is scheduled once when enabled and skipped when disabled', () => {
  const { timers, service } = harness()
  service.start()
  assert.equal(timers.scheduled.length, 1)
  service.setEnabled(false)
  assert.equal(timers.scheduled.every(x => x.cleared), true)
  service.setEnabled(true)
  assert.equal(timers.scheduled.length, 2)
})
