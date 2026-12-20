const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {
  validateSettingsPatch,
  validateExternalUrl,
  requireAppId,
  registerIpcHandlers,
} = require('../ipc/register-handlers.cjs')

const currentSettings = {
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

test('accepts a valid settings update', () => {
  const next = validateSettingsPatch({ steamId: '76561198000000000', showMedia: true }, currentSettings)
  assert.equal(next.steamId, '76561198000000000')
  assert.equal(next.showMedia, true)
  assert.equal(next.theme, 'geek')
})

test('validates automatic update preference', () => {
  assert.equal(validateSettingsPatch({ autoCheckUpdates: false }, currentSettings).autoCheckUpdates, false)
  assert.throws(() => validateSettingsPatch({ autoCheckUpdates: 'yes' }, currentSettings))
})

test('rejects unknown settings and malformed Steam IDs', () => {
  assert.throws(() => validateSettingsPatch({ apiKey: 'unexpected' }, currentSettings))
  assert.throws(() => validateSettingsPatch({ steamId: 'not-a-steam-id' }, currentSettings))
})

test('rejects unsafe proxy protocols', () => {
  assert.throws(() => validateSettingsPatch({
    proxy: 'custom',
    customProxy: 'javascript:alert(1)',
  }, currentSettings))
})

test('accepts Steam app and wishlist pages for external navigation', () => {
  assert.equal(validateExternalUrl('https://store.steampowered.com/app/570/'), 'https://store.steampowered.com/app/570/')
  assert.equal(validateExternalUrl('https://store.steampowered.com/wishlist/'), 'https://store.steampowered.com/wishlist/')
  assert.throws(() => validateExternalUrl('https://example.com/'))
  assert.throws(() => validateExternalUrl('https://store.steampowered.com.evil.example/app/570/'))
  assert.throws(() => validateExternalUrl('https://store.steampowered.com/account/'))
  assert.throws(() => validateExternalUrl('javascript:alert(1)'))
})

test('accepts only the configured project homepage from GitHub', () => {
  const { projectHomeUrl } = require('../../shared/project-resources.json')
  assert.equal(validateExternalUrl(projectHomeUrl), projectHomeUrl)
  assert.equal(validateExternalUrl(`${projectHomeUrl}/`), `${projectHomeUrl}/`)
  assert.throws(() => validateExternalUrl('https://github.com/other/project'))
  assert.throws(() => validateExternalUrl('https://github.com.evil.example/voxhugh/zephyr'))
  assert.throws(() => validateExternalUrl('https://user@github.com/voxhugh/zephyr'))
  assert.throws(() => validateExternalUrl('http://github.com/voxhugh/zephyr'))
  assert.throws(() => validateExternalUrl('https://github.com/voxhugh/zephyr/issues'))
  assert.throws(() => validateExternalUrl('https://github.com/voxhugh/zephyr?tab=readme'))
  assert.throws(() => validateExternalUrl('https://github.com/voxhugh/zephyr#section'))
})

test('requires a positive safe Steam app ID', () => {
  assert.equal(requireAppId(570), 570)
  assert.throws(() => requireAppId(0))
  assert.throws(() => requireAppId('not-an-id'))
})


function createIpcHarness({ saveSettings, applyProxySettings, initial = currentSettings }) {
  const handlers = new Map()
  let settings = initial
  registerIpcHandlers({
    ipcMain: { handle: (name, handler) => handlers.set(name, handler) },
    shell: { openExternal: async () => undefined },
    steam: {},
    getSettings: () => settings,
    saveSettings: (next) => {
      const saved = saveSettings(next)
      if (saved !== false) settings = next
      return saved
    },
    detectSteamId: async () => [],
    applyProxySettings,
  })
  return { handlers, getSettings: () => settings }
}

function createSteamHarness() {
  const handlers = new Map()
  const calls = []
  const steam = {
    getStoreReviews: (...args) => { calls.push(['getStoreReviews', ...args]); return 'reviews' },
    getUserTags: (...args) => { calls.push(['getUserTags', ...args]); return ['tag'] },
  }
  registerIpcHandlers({
    ipcMain: { handle: (name, handler) => handlers.set(name, handler) },
    shell: { openExternal: async () => undefined },
    steam,
    getSettings: () => currentSettings,
    saveSettings: () => true,
    detectSteamId: async () => [],
    applyProxySettings: async () => {},
  })
  return { handlers, calls }
}

test('detail IPC handlers validate app ID and pass through valid requests', async () => {
  const { handlers, calls } = createSteamHarness()

  for (const channel of ['get-store-reviews', 'get-user-tags']) {
    const rejected = await handlers.get(channel)({}, 'not-an-id')
    assert.equal(rejected.ok, false)
    assert.match(rejected.error, /app ID/i)

    const accepted = await handlers.get(channel)({}, 570)
    assert.equal(accepted.ok, true)
  }

  assert.deepEqual(calls, [
    ['getStoreReviews', 570, 'CN', 'schinese'],
    ['getUserTags', 570, 'CN', 'schinese'],
  ])
})

test('awaits proxy application before committing new settings', async () => {
  const calls = []
  const harness = createIpcHarness({
    saveSettings: () => true,
    applyProxySettings: async (next) => {
      await Promise.resolve()
      calls.push(next.proxy)
    },
  })

  const response = await harness.handlers.get('save-settings')({}, {
    proxy: 'custom',
    customProxy: 'http://127.0.0.1:8080',
  })

  assert.equal(response.ok, true)
  assert.deepEqual(calls, ['custom'])
  assert.equal(harness.getSettings().proxy, 'custom')
})

test('restores the previous proxy when settings persistence fails', async () => {
  const calls = []
  const harness = createIpcHarness({
    saveSettings: () => false,
    applyProxySettings: async (next) => { calls.push(next.proxy) },
  })

  const response = await harness.handlers.get('save-settings')({}, {
    proxy: 'custom',
    customProxy: 'http://127.0.0.1:8080',
  })

  assert.equal(response.ok, false)
  assert.deepEqual(calls, ['custom', 'system'])
  assert.equal(harness.getSettings().proxy, 'system')
})

const { createSettingsStore } = require('../settings/settings-store.cjs')

test('normalizes persisted settings and preserves valid Steam IDs', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zephyr-settings-'))
  const userData = path.join(root, 'user-data')
  fs.mkdirSync(userData, { recursive: true })
  const file = path.join(userData, 'settings.json')
  const store = createSettingsStore({ getPath: () => userData }, 'legacy')

  try {
    fs.writeFileSync(file, JSON.stringify({
      steamId: '76561198000000000',
      proxy: 'system',
      customProxy: '',
      lang: 'schinese',
      cc: 'CN',
      targetCurrency: 'AUTO',
      showMedia: true,
      apiKey: 'legacy-secret',
      themeMigrated: true,
    }))
    const loaded = store.load()
    assert.equal(loaded.steamId, '76561198000000000')
    assert.equal(loaded.showMedia, true)
    assert.equal(loaded.autoCheckUpdates, true)
    assert.equal('apiKey' in loaded, false)
    assert.equal('themeMigrated' in loaded, false)

    fs.writeFileSync(file, JSON.stringify({ steamId: 'not-valid', proxy: 'unknown' }))
    const normalized = store.load()
    assert.equal(normalized.steamId, '')
    assert.equal(normalized.proxy, 'system')

    fs.writeFileSync(file, JSON.stringify([]))
    assert.equal(store.load().steamId, '')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
