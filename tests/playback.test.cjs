const test = require('node:test')
const assert = require('node:assert/strict')
const {
  initialPosition,
  matchingEpisode,
  alternative,
  recovery,
  attemptKey,
  hlsError,
  backups,
  reliability,
  recordOutcome,
} = require('../src/playback.mjs')
const { parseConfig, catalog, resolvePlayer } = require('../desktop/sources.cjs')
const site = (n) => ({
  api: 'https://site' + n + '.example.org/vod',
  key: 'src' + n,
  searchable: true,
  type: 1,
})
const route = (names, prefix = 'x', name = 'm3u8') => ({
  name,
  episodes: names.map((name, i) => ({ name, id: prefix + i })),
})
const video = { id: 'a', name: '短片', year: '2023', lines: [route(['第01集', '第02集'])] }
const entry = { site: site(1), video, line: 0, ep: 1 }
const opts = (browse) => ({ browse, active: () => true, allowCross: () => true, notice: () => {} })
const start = (e = entry, sites = [1, 2]) => {
  const state = recovery(e, sites.map(site))
  state.tried.add(attemptKey(e))
  return state
}
test('prefer the actual playlist over a webpage on identically named lines', () => {
  const v = {
    lines: [
      route(['高清'], 'https://a.example/play/'),
      route(['高清'], 'https://a.example/a.m3u8?key='),
    ],
  }
  assert.equal(initialPosition(v).line, 1)
  assert.equal(initialPosition(v, { video: v, line: 0, ep: 0, time: 8 }).line, 1)
})
test('episode remapping preserves resume time and rejects ambiguous matches', () => {
  const sorted = route(['EP02', 'EP01'])
  assert.deepEqual(initialPosition({ lines: [sorted] }, { ...entry, time: 42 }), {
    line: 0,
    ep: 0,
    time: 42,
  })
  for (const names of [
    ['第1集'],
    ['第2集', 'EP02'],
    ['第1集', '第2集预告'],
    ['第2集', '第1集', '第三集'],
  ])
    assert.equal(matchingEpisode(video.lines[0], 1, route(names), true), -1)
  assert.equal(matchingEpisode(route(['HD']), 0, route(['正片']), true), 0)
  assert.equal(matchingEpisode(route(['第 1 集']), 0, route(['第 1 集']), true), -1)
})
test('try alternate lines first, ignore duplicate addresses and refresh only once', async () => {
  const second = route(['02', '01'], 'new')
  const e = { ...entry, video: { ...video, lines: [video.lines[0], video.lines[0], second] } }
  const state = start(e, [1])
  let refreshed = 0
  const options = opts(async () => {
    refreshed++
    return { items: [{ ...video, lines: [route(['01', '02'], 'fresh')] }] }
  })
  const alt = await alternative(state, e, options)
  assert.equal(alt.line, 2)
  assert.equal(alt.ep, 0)
  assert.equal(refreshed, 0)
  state.tried.add(attemptKey(alt))
  const fresh = await alternative(state, alt, options)
  assert.equal(fresh.ep, 1)
  state.tried.add(attemptKey(fresh))
  assert.equal(await alternative(state, fresh, options), undefined)
  assert.equal(refreshed, 1)
})
test('cross-site recovery checks title, year, count and episode instead of array position', async () => {
  const state = start(entry, [1, 2, 3, 4, 5])
  const options = opts(async (s) => ({
    items: [
      {
        src2: { ...video, name: video.name + ' 2' },
        src3: { ...video, year: '2022' },
        src4: { ...video, lines: [route(['02'])] },
        src5: { ...video, lines: [route(['02', '01'])] },
      }[s.key] || video,
    ],
  }))
  const next = await alternative(state, entry, options)
  assert.equal(next.site.key, 'src5')
  assert.equal(next.ep, 0)
})
test('missing year, cancellation, opt-out and inactive profiles prevent new searches', async () => {
  let searches = 0
  const options = opts(async (s, op) => {
    if (op === 'search') searches++
    return { items: [] }
  })
  for (const state of [start({ ...entry, video: { ...video, year: '' } }), start(entry, [2])])
    assert.equal(await alternative(state, entry, options), undefined)
  for (const flag of ['allowCross', 'active'])
    assert.equal(await alternative(start(), entry, { ...options, [flag]: () => false }), undefined)
  assert.equal(searches, 0)
  let alive = true
  const late = opts(async (s, op) => {
    if (op === 'search') alive = false
    return { items: [video] }
  })
  assert.equal(await alternative(start(), entry, { ...late, active: () => alive }), undefined)
})
test('handle fatal HLS status, HTML, timeout and unavailable connection', () => {
  for (const code of [403, 404, 502])
    assert.match(hlsError({ response: { code } }), new RegExp('HTTP ' + code))
  assert.match(hlsError({ details: 'manifestLoadTimeOut' }), /超时/)
  assert.match(hlsError({ details: 'manifestParsingError', response: { data: ' <html>' } }), /网页/)
  assert.match(hlsError({ details: 'manifestLoadError' }), /连接/)
})
test('respect site and video headers and exclude credentials', () => {
  const s = parseConfig(
    JSON.stringify({ sites: [{ ...site(1), ua: 'MyApp', referer: 'https://test.example/' }] }),
  ).sites[0]
  const v = catalog(
    JSON.stringify({
      list: [
        {
          vod_name: '测试',
          vod_id: 1,
          vod_play_header: { Referer: 'https://video.example/', Cookie: 'bad' },
        },
      ],
    }),
    s,
  ).items[0]
  assert.deepEqual(
    resolvePlayer(
      { url: 'https://media.example/stream.m3u8' },
      { ...s, headers: { ...s.headers, ...v.headers } },
    ).headers,
    { 'user-agent': 'MyApp', referer: 'https://video.example/' },
  )
})
test('local success history ranks searchable sites and discards old attempts', () => {
  let text = null
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: () => text,
      setItem: (_, v) => {
        text = v
      },
    },
  })
  try {
    for (let i = 0; i < 24; i++) recordOutcome(site(2), i < 4)
    recordOutcome(site(3), true)
    assert.equal(reliability(site(2)).total, 20)
    assert.equal(reliability(site(2)).wins, 0)
    assert.deepEqual(
      backups(site(1), [
        site(1),
        site(2),
        site(3),
        { ...site(4), adapter: 'piandan' },
        { ...site(5), searchable: false },
      ]).map((s) => s.key),
      ['src3', 'src2'],
    )
    assert.doesNotMatch(text, /https|vod/)
  } finally {
    if (old) Object.defineProperty(globalThis, 'localStorage', old)
    else delete globalThis.localStorage
  }
})
