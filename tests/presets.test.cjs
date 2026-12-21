const { test } = require('node:test')
const assert = require('node:assert/strict')
const { presetStore } = require('../desktop/presets.cjs')
const path = require('node:path')
const config = path.resolve(__dirname, '../config')
test('all six options are discoverable offline, including local featured sources', async () => {
  const store = presetStore(config, () => assert.fail('cannot fetch during local import'))
  const entries = await store.presets()
  assert.deepEqual(
    entries.map((e) => e.id),
    ['featured', 'aggregate', 'family', 'chinese', 'china', 'news'],
  )
  const result = await store.importPreset('featured')
  assert.equal(result.sites.length, 4)
  assert.equal(result.lives[0].channels.length, 6)
  assert.deepEqual(result.skipped, [])
  await assert.rejects(() => store.importPreset('../featured.json'), /找不到/)
})
test('download the selected entry only and reject unusable responses', async () => {
  const fetched = []
  const store = presetStore(config, async (url) => {
    fetched.push(url)
    return { sites: [], lives: url.includes('zho.m3u') ? [{ name: 'test' }] : [] }
  })
  assert.equal((await store.importPreset('chinese')).preset, '中文直播')
  assert.deepEqual(fetched, ['https://iptv-org.github.io/iptv/languages/zho.m3u'])
  await assert.rejects(() => store.importPreset('family'), /没有可用/)
})
