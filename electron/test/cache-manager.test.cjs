const test = require('node:test')
const assert = require('node:assert/strict')
const { getFresh, setBounded, runInFlight } = require('../infrastructure/cache-manager.cjs')

test('expires entries at the TTL boundary', () => {
  const cache = new Map([['a', { ts: 100, data: 'value' }]])
  assert.equal(getFresh(cache, 'a', 50, 149), 'value')
  assert.equal(getFresh(cache, 'a', 50, 150), undefined)
  assert.equal(cache.has('a'), false)
})

test('refreshes recency on cache hits and evicts the least recently used entry', () => {
  const cache = new Map()
  setBounded(cache, 'a', { ts: 1, data: 'a' }, 2)
  setBounded(cache, 'b', { ts: 1, data: 'b' }, 2)
  assert.equal(getFresh(cache, 'a', 100, 2), 'a')
  setBounded(cache, 'c', { ts: 1, data: 'c' }, 2)
  assert.deepEqual([...cache.keys()], ['a', 'c'])
})

test('coalesces concurrent work for the same key but not different keys', async () => {
  const inFlight = new Map()
  let calls = 0
  let release
  const task = () => {
    calls++
    return new Promise((resolve) => { release = resolve })
  }
  const first = runInFlight(inFlight, 'same', task)
  const second = runInFlight(inFlight, 'same', task)
  const other = runInFlight(inFlight, 'other', async () => 'other')
  assert.equal(first, second)
  assert.equal(await other, 'other')
  assert.equal(calls, 1)
  release('shared')
  assert.equal(await first, 'shared')
  await Promise.resolve()
  assert.equal(inFlight.has('same'), false)
})

test('cleans up rejected in-flight work so a later call can retry', async () => {
  const inFlight = new Map()
  await assert.rejects(runInFlight(inFlight, 'key', async () => { throw new Error('failed') }), /failed/)
  await Promise.resolve()
  assert.equal(inFlight.has('key'), false)
  assert.equal(await runInFlight(inFlight, 'key', async () => 'recovered'), 'recovered')
})
