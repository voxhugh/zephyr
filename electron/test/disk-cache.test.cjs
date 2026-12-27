const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { directorySize, createDiskCacheCleaner } = require('../infrastructure/disk-cache.cjs')

function mockFs(rawTree) {
  const tree = Object.fromEntries(Object.entries(rawTree).map(([key, value]) => [path.normalize(key), value]))
  return {
    readdir(dir, options) {
      const key = path.normalize(dir)
      if (!Object.prototype.hasOwnProperty.call(tree, key)) throw new Error('missing dir')
      assert.deepEqual(options, { withFileTypes: true })
      return Object.keys(tree[key]).map((name) => ({
        name,
        isDirectory: () => typeof tree[key][name] === 'object',
        isFile: () => typeof tree[key][name] === 'number',
      }))
    },
    stat(file) {
      return { size: tree[path.normalize(file)] }
    },
  }
}

function makeSession() {
  let calls = 0
  return {
    clearCache: async () => { calls++ },
    get calls() { return calls },
  }
}

test('directorySize sums nested files and ignores unreadable entries', () => {
  const { readdir, stat } = mockFs({
    '/cache': { 'data_1': 30, 'Code Cache': { 'a': 12 } },
    '/cache/Code Cache': { 'a': 12 },
    '/cache/data_1': 30,
    '/cache/Code Cache/a': 12,
  })
  assert.equal(directorySize('/cache', readdir, stat), 42)
  assert.equal(directorySize('/missing', readdir, stat), 0)
})

test('clears Chromium cache only when the disk directory exceeds the cap', async () => {
  const session = makeSession()
  const fs = mockFs({
    '/cache': { 'data_1': 60 },
    '/cache/data_1': 60,
  })
  const clean = createDiskCacheCleaner({ session, cachePath: '/cache', maxBytes: 100, ...fs })
  assert.equal(await clean(), false)
  assert.equal(session.calls, 0)

  const large = mockFs({
    '/cache': { 'data_1': 101 },
    '/cache/data_1': 101,
  })
  const cleanLarge = createDiskCacheCleaner({ session, cachePath: '/cache', maxBytes: 100, ...large })
  assert.equal(await cleanLarge(), true)
  assert.equal(session.calls, 1)
})

test('propagates clearCache errors so the caller can log them', async () => {
  const session = { clearCache: async () => { throw new Error('clear failed') } }
  const fs = mockFs({
    '/cache': { 'data_1': 200 },
    '/cache/data_1': 200,
  })
  const clean = createDiskCacheCleaner({ session, cachePath: '/cache', maxBytes: 100, ...fs })
  await assert.rejects(clean(), /clear failed/)
})
