const test = require('node:test')
const assert = require('node:assert/strict')
const {
  parseConfig,
  web,
  playlist,
  query,
  catalog,
  resolvePlayer,
  headers,
  lines,
} = require('../desktop/sources.cjs')
const base = 'https://example.org/folder/tvbox.json'
const site = { api: 'https://example.org/vod?ac=list&token=t', type: 1, searchable: true }
test('TVBox JSON5, multi-subscription and plugin reporting', () => {
  const c = parseConfig(
    "\uFEFF// config\n{sites:[{name:'XML',api:'./vod',type:'0'},{name:'Spider',api:'csp_Example',type:3}],urls:[{url:'../other.json'}],}",
    base,
  )
  assert.equal(c.sites[0].api, 'https://example.org/folder/vod')
  assert.equal(c.skipped[0].name, 'Spider')
  assert.equal(c.urls[0].url, 'https://example.org/other.json')
  assert.throws(() => parseConfig('<html>bad</html>'))
  assert.throws(() => parseConfig(''))
})
test('M3U, relative media, headers and multi-URL TXT', () => {
  const [a] = playlist(
    '#EXTM3U\r\n#EXTINF:-1 group-title="测试",频道\n#EXTVLCOPT:http-user-agent=app\n./a.m3u8',
    base,
  )
  assert.equal(a.group, '测试')
  assert.equal(a.streams[0].headers['user-agent'], 'app')
  assert.equal(a.streams[0].url, 'https://example.org/folder/a.m3u8')
  const b = parseConfig(
    '分类,#genre#\n中文,https://a.example/1#https://b.example/2|Referer=https%3A%2F%2Fexample.org',
  )
  assert.equal(b.lives[0].channels[0].streams[1].headers.referer, 'https://example.org')
})
test('inline lives and TVBox proxy list references', () => {
  const ref = 'proxy://do=live&type=txt&ext=' + Buffer.from(base).toString('base64')
  const c = parseConfig(
    JSON.stringify({
      lives: [
        {
          group: '分组',
          channels: [
            { name: '列表', urls: [ref] },
            { name: '直播', urls: ['https://a.example/live.m3u8'] },
          ],
        },
      ],
    }),
  )
  assert.equal(c.lives[0].url, base)
  assert.equal(c.lives[1].channels[0].name, '直播')
})
test('CMS requests overwrite ac, preserve query, honor searchable', () => {
  const params = new URL(query(site, 'category', { page: 2, id: '10' })).searchParams
  assert.deepEqual(params.getAll('ac'), ['detail'])
  assert.equal(params.get('token'), 't')
  assert.equal(params.get('pg'), '2')
  assert.equal(
    new URL(query({ ...site, type: 0 }, 'detail', { id: '4' })).searchParams.get('ac'),
    'videolist',
  )
  assert.throws(() => query({ ...site, searchable: false }, 'search', { keyword: 'a' }))
})
test('T4 request and return conventions', () => {
  const t4 = { ...site, type: 4, extend: '中文' }
  const fields = (op) => new URL(query(t4, op, { id: 'x$1', flag: 'F', keyword: '中文' })).searchParams
  assert.equal(fields('home').get('filter'), 'true')
  assert.equal(fields('category').get('ext'), 'e30=')
  assert.equal(fields('search').get('quick'), 'false')
  assert.equal(fields('play').get('flag'), 'F')
  assert.equal(fields('play').get('play'), 'x$1')
  assert.equal(fields('play').get('extend'), '中文')
  assert.equal(
    resolvePlayer({ url: 'https://a.example/movie', header: '{"User-Agent":"myapp"}' }, t4).headers[
      'user-agent'
    ],
    'myapp',
  )
  assert.throws(() => resolvePlayer({ url: 'https://a.example/', parse: 1 }, t4))
})
test('JSON catalogue and multiple routes', () => {
  const d = catalog(
    JSON.stringify({
      class: [{ type_id: 1, type_name: '短片' }],
      pagecount: '9',
      list: [
        { vod_id: 0, vod_name: '电影', vod_play_from: 'a$$$b', vod_play_url: '上$1#下$2$$$整片$3' },
      ],
    }),
    site,
  )
  assert.equal(d.pages, 9)
  assert.equal(d.categories[0].id, '1')
  assert.equal(d.items[0].lines[1].episodes[0].id, '3')
  assert.equal(d.items[0].lines[0].episodes[1].name, '下')
  assert.equal(lines('a', 'https://a.example/1?x=$s')[0].episodes[0].id, 'https://a.example/1?x=$s')
})
test('XML RSS preserves CDATA, padded IDs and single elements', () => {
  const d = catalog(
    '<rss><class><ty id="02">纪录</ty></class><list pagecount="2"><video><id>001</id><name><![CDATA[短片]]></name><dl><dd flag="HLS"><![CDATA[上集$https://a.example/a.m3u8]]></dd></dl></video></list></rss>',
    site,
  )
  assert.equal(d.pages, 2)
  assert.equal(d.items[0].id, '001')
  assert.equal(d.items[0].lines[0].name, 'HLS')
  assert.equal(d.categories[0].id, '02')
})
test('reject unsafe protocols, DTD and unexpected headers', () => {
  for (const input of ['file:///etc/a', 'javascript:void(0)', 'data:abc', 'https://u:p@example.org'])
    assert.equal(web(input, base), '')
  assert.deepEqual(headers({ Host: 'foo', Referer: 'foo\nbar', Cookie: 'test' }), {})
  assert.throws(() => catalog('<!DOCTYPE rss><rss/>', site))
})
