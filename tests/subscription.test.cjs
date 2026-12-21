const test = require('node:test')
const assert = require('node:assert/strict')
const { subscription } = require('../desktop/subscription.cjs')
const { browseCollection } = require('../desktop/collections.cjs')
const { matchingTitles } = require('../desktop/sources.cjs')

test('retry a TVBox landing page, keep original address and use the resolved base for relative paths', async () => {
  const calls = []
  const result = await subscription('http://example.org', async (url, headers) => {
    calls.push({ url, headers })
    if (!headers) return { text: '\uFEFF  <!doctype html>' }
    return {
      url: 'https://example.org/files/vod.json',
      text: JSON.stringify({
        sites: [
          {
            api: 'csp_PianDan',
            type: 3,
            key: 'Douban',
            ext: { home: { douban: 'https://example.org/p.json' } },
          },
          { type: 3, api: 'csp_Unknown', name: 'Unsupported' },
          { type: 1, api: './cms' },
        ],
        lives: [{ name: 'External service', url: 'http://127.0.0.1:5266/iptv.m3u' }],
      }),
    }
  })
  assert.equal(calls.length, 2)
  assert.match(calls[1].headers['user-agent'], /^okhttp\//)
  assert.equal(result.url, 'http://example.org/')
  assert.equal(result.sites[0].adapter, 'piandan')
  assert.equal(result.sites[1].api, 'https://example.org/files/cms')
  assert.equal(result.skipped.length, 2)
  assert.equal(result.lives.length, 0)
})
test('normal JSON needs one request, HTML is never executed as a configuration', async () => {
  let n = 0
  const c = await subscription('https://example.org', async () => {
    n++
    return { text: '{sites:[{type:1,api:"./vod"}]}' }
  })
  assert.equal(n, 1)
  assert.equal(c.sites.length, 1)
  await assert.rejects(
    subscription('http://example.org', async () => {
      n++
      return { text: '<script>throw Error()</script>' }
    }),
    /均返回网页/,
  )
  assert.equal(n, 3)
})
test('collection metadata, paging and category allowlist', async () => {
  const c = await browseCollection('category', { id: 'tv_animation', page: 2 }, async (url) => {
    assert.match(url, /tv_animation\/items\?start=20/)
    return {
      text: JSON.stringify({
        total: 45,
        subject_collection_items: [
          { id: 3, title: '片单', pic: { large: 'https://example.org/3.jpg' }, rating: { value: 8.1 } },
        ],
      }),
    }
  })
  assert.equal(c.pages, 3)
  assert.equal(c.items[0].remark, '评分 8.1')
  assert.equal(c.items[0].pic, 'https://example.org/3.jpg')
  await assert.rejects(
    browseCollection('category', { id: '../../foo' }, () => {}),
    /分类/,
  )
})
test('discard unrelated CMS homepage entries in searches', () => {
  const result = { items: [{ name: '每周体育' }, { name: '海岸·测试 2026' }], pages: 5 }
  assert.deepEqual(matchingTitles(result, '海岸测试').items, [result.items[1]])
  assert.deepEqual(matchingTitles(result, '音乐'), { items: [], pages: 1 })
})

test('bare subscription hosts get HTTPS and the TVBox retry, pasted channels stay local', async () => {
  const calls = []
  const config = await subscription(
    ' \u200bsub.example.org:8443/path?k=1\u200b ',
    async (url, headers) => {
      calls.push(url)
      return { text: headers ? '{sites:[{type:1,api:"./vod"}]}' : '<html>Homepage</html>' }
    },
  )
  assert.deepEqual(calls, Array(2).fill('https://sub.example.org:8443/path?k=1'))
  assert.equal(config.sites[0].api, 'https://sub.example.org:8443/vod')
  const local = await subscription('电影,http://example.org/live.m3u8', () =>
    assert.fail('unexpected request'),
  )
  assert.equal(local.lives[0].channels.length, 1)
})
test('360 catalogue reads only fixed public endpoints and ignores plugin code', async () => {
  const { browseKan360 } = require('../desktop/collections.cjs')
  const config = await subscription('example.org', async (url) => {
    assert.equal(url, 'https://example.org/')
    return {
      text: JSON.stringify({
        spider: 'https://other.example/plugin.jar',
        sites: [
          { type: 3, api: 'csp_Kan360', ext: 'https://other.example/ext.js' },
          { type: 3, api: 'csp_Unknown' },
        ],
      }),
    }
  })
  assert.equal(config.sites.length, 1)
  assert.equal(config.sites[0].adapter, 'kan360')
  assert.equal(config.sites[0].searchable, false)
  assert.match(config.skipped[0].reason, /csp_Unknown/)
  const result = await browseKan360('category', { id: '4', page: 2 }, async (url) => {
    assert.equal(url, 'https://api.web.360kan.com/v1/filter/list?catid=4&rank=rankhot&pageno=2&size=20')
    return {
      text: JSON.stringify({
        data: {
          movies: [{ id: 10, title: '动漫', cover: '//example.org/test.png', pubdate: '2026-06-03' }],
          total: 42,
        },
      }),
    }
  })
  assert.equal(result.items[0].pic, 'https://example.org/test.png')
  assert.equal(result.items[0].year, '2026')
  assert.equal(result.pages, 3)
  await assert.rejects(
    browseKan360('category', { id: '4&extra=1' }, () => assert.fail()),
    /分类/,
  )
  await assert.rejects(
    browseKan360('home', {}, async () => ({ text: '<html>' })),
    /暂时不可用/,
  )
})
