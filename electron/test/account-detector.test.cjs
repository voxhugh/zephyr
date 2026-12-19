const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { createSteamAccountDetector, parseLoginUsers } = require('../steam/account-detector.cjs')
const { getSteamInstallRoots, REGISTRY_KEYS } = require('../steam/install-paths.cjs')

const steamId64Base = '76561197960265728'

test('discovers Steam roots from registry and environment without fixed drive paths', () => {
  const calls = []
  const roots = getSteamInstallRoots({
    platform: 'win32',
    env: { ProgramFiles: 'C:\\Program Files', 'ProgramFiles(x86)': 'C:\\Program Files (x86)' },
    execFileSync: (_command, args) => {
      calls.push(args)
      const key = args[1]
      return key === REGISTRY_KEYS[0][0]
        ? '    SteamPath    REG_SZ    E:\\Games\\Steam\r\n'
        : ''
    },
  })

  assert.ok(roots.includes('E:\\Games\\Steam'))
  assert.ok(roots.includes(path.resolve('C:\\Program Files\\Steam')))
  assert.equal(new Set(roots.map((root) => root.toLowerCase())).size, roots.length)
  assert.equal(calls.length, REGISTRY_KEYS.length)
})

test('merges userdata and loginusers records by Steam ID and caches the scan', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zephyr-steam-'))
  const userdata = path.join(root, 'userdata')
  const config = path.join(root, 'config')
  const accountId = '12345'
  const steamId = String(BigInt(steamId64Base) + BigInt(accountId))
  fs.mkdirSync(path.join(userdata, accountId), { recursive: true })
  fs.mkdirSync(config, { recursive: true })
  fs.writeFileSync(path.join(config, 'loginusers.vdf'), `"${steamId}" {
    "AccountName" "local-player"
    "mostrecent" "1"
  }`)

  try {
    const detect = createSteamAccountDetector({ fs, roots: [root, root], steamId64Base })
    const result = detect()
    assert.equal(result.length, 1)
    assert.equal(result[0].steamId, steamId)
    assert.equal(result[0].accountName, 'local-player')
    assert.match(result[0].source, /userdata/)
    assert.match(result[0].source, /loginusers.vdf/)

    fs.rmSync(root, { recursive: true, force: true })
    assert.deepEqual(detect(), result)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('parses loginusers account blocks independently', () => {
  const a = String(BigInt(steamId64Base) + 1n)
  const b = String(BigInt(steamId64Base) + 2n)
  const parsed = parseLoginUsers(`"${a}" { "AccountName" "first" "mostrecent" "0" }
"${b}" { "AccountName" "second" "mostrecent" "1" }`, steamId64Base)
  assert.deepEqual(parsed.map((entry) => entry.steamId), [a, b])
  assert.equal(parsed[1].accountName, 'second')
  assert.equal(parsed[1].priority, 2)
})
