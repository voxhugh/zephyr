const { session } = require('electron')

let alternateSession = null

function getAlternateSession() {
  if (!alternateSession) {
    alternateSession = session.fromPartition('zephyr-alternate', { cache: false })
  }
  return alternateSession
}

async function applyProxy(proxyUrl = '') {
  const value = String(proxyUrl || '').trim()
  const primaryConfig = value ? { proxyRules: value } : { mode: 'system' }
  await Promise.all([
    session.defaultSession.setProxy(primaryConfig),
    getAlternateSession().setProxy({ mode: 'direct' }),
  ])
}

module.exports = { applyProxy, getAlternateSession }
