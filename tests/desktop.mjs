import { _electron as electron } from 'playwright-core'
import { createServer } from 'node:http'
import { readFileSync, mkdtempSync, rmSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
const profile = mkdtempSync(join(tmpdir(), 'tvbox-test-'))
mkdirSync('.tmp', { recursive: true })
const clip = readFileSync('public/dusk.mp4')
const hls = process.env.TEST_HLS === '1'
if (hls) {
  execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    '-i',
    'public/dusk.mp4',
    '-map',
    '0:v',
    '-map',
    '0:a',
    '-map',
    '0:v',
    '-map',
    '0:a',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-g',
    '48',
    '-sc_threshold',
    '0',
    '-filter:v:0',
    'scale=640:360',
    '-b:v:0',
    '450k',
    '-b:v:1',
    '1500k',
    '-c:a',
    'copy',
    '-f',
    'hls',
    '-hls_time',
    '2',
    '-hls_list_size',
    '0',
    '-master_pl_name',
    'live.m3u8',
    '-var_stream_map',
    'v:0,a:0 v:1,a:1',
    join(profile, 'live%v_.m3u8'),
  ])
}
let base,
  gotHeader = false
const server = createServer((req, res) => {
  const { pathname, searchParams: q } = new URL(req.url, base)
  if (pathname === '/sample.mp4') {
    const range = req.headers.range?.match(/bytes=(\d+)-/)
    const start = range ? Number(range[1]) : 0
    if (range)
      res.setHeader('Content-Range', 'bytes ' + start + '-' + (clip.length - 1) + '/' + clip.length)
    res.writeHead(range ? 206 : 200, {
      'Accept-Ranges': 'bytes',
      'Content-Type': 'video/mp4',
      'Content-Length': clip.length - start,
    })
    res.end(clip.subarray(start))
    return
  }
  if (hls && /^\/live[0-9_]*(\.m3u8|\d+\.ts)$/.test(pathname)) {
    gotHeader ||= req.headers['user-agent'] === 'TVBoxSample'
    res.writeHead(200, {
      'Content-Type': pathname.endsWith('.ts') ? 'video/mp2t' : 'application/vnd.apple.mpegurl',
    })
    res.end(readFileSync(join(profile, pathname)))
    return
  }
  const movie = {
    vod_id: '123',
    vod_name: '海岸测试',
    vod_pic: '',
    vod_play_url: q.has('ids') ? '上集$01#下集$02$$$全片$03' : '',
    vod_play_from: '高清$$$标清',
  }
  res.setHeader('content-type', 'application/json')
  if (pathname === '/conf' && !req.headers['user-agent']?.includes('okhttp')) {
    res.end('<!doctype html><html>TVBox landing page</html>')
  } else if (pathname === '/conf')
    res.end(
      JSON.stringify({
        sites: [
          { name: '本地测试', key: 'test', type: 4, api: './api' },
          { name: 'JSON 测试', type: 1, api: './json' },
          { name: 'XML 测试', type: 0, api: './xml' },
        ],
        lives: [{ name: '本地直播', url: './channels', ua: 'TVBoxSample' }],
      }),
    )
  else if (pathname === '/xml')
    res.end(
      '<rss><class><ty id="1">短片</ty></class><list pagecount="1"><video><id>123</id><name>XML 影片</name><dl><dd flag="mp4">正片$' +
        base +
        '/sample.mp4</dd></dl></video></list></rss>',
    )
  else if (pathname === '/json')
    res.end(
      JSON.stringify({
        class: [],
        list: [{ ...movie, vod_name: 'JSON 影片', vod_play_url: '正片$' + base + '/sample.mp4' }],
      }),
    )
  else if (pathname === '/channels')
    res.end('测试分组,#genre#\n示例频道,' + base + (hls ? '/live.m3u8' : '/sample.mp4'))
  else if (q.has('play')) res.end(JSON.stringify({ url: base + '/sample.mp4', parse: 0 }))
  else
    res.end(JSON.stringify({ class: [{ type_id: 1, type_name: '短片' }], list: [movie], pagecount: 2 }))
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
base = 'http://127.0.0.1:' + server.address().port
let app, win
const launch = async (...flags) => {
  const executablePath = process.env.TVBOX_EXE
  app = await electron.launch({
    ...(executablePath ? { executablePath: resolve(executablePath) } : {}),
    args: [
      ...(executablePath ? [] : [process.env.TVBOX_ASAR || '.']),
      '--user-data-dir=' + profile,
      ...flags,
    ],
    timeout: 18000,
  })
  win = await app.firstWindow()
  win.setDefaultTimeout(8500)
  win.on('pageerror', (e) => console.error(e))
  win.on('console', (msg) => {
    if (msg.type() === 'error') console.log(msg.text())
  })
  await win.locator('nav').waitFor()
}
const click = (t) => win.getByText(t, { exact: true }).first().click()
const checkVideo = async () =>
  win.waitForFunction(() => {
    const v = document.querySelector('video')
    return v && v.currentTime > 0.3 && v.videoWidth > 0 && !v.paused
  })
try {
  await launch('--import-sources')
  let menu = win.getByRole('dialog', { name: '选择播放源' })
  await menu.getByText('精选点播和直播').waitFor()
  assert.equal(await menu.locator('.preset').count(), 6)
  await win.mouse.move(5, 5)
  await win.screenshot({ path: '.tmp/presets.png' })
  await menu.getByLabel('关闭').click()
  await win.mouse.move(5, 5)
  await win.screenshot({ path: '.tmp/home.png' })
  await click('一键导入')
  await menu.getByText('中文直播').waitFor()
  await menu.getByLabel('关闭').click()
  await click('播放样片')
  await checkVideo()
  await click('返回')
  console.log('Offline MP4 OK')
  await click('导入数据源')
  await win.locator('textarea').fill(base + '/conf')
  await click('读取配置')
  await click('应用并替换当前配置')
  await click('短片')
  await click('下一页')
  await win.locator('input').fill('海岸')
  await win.locator('input').press('Enter')
  await win.getByText('“海岸” 的搜索结果').waitFor()
  await click('海岸测试')
  await checkVideo()
  await click('收藏')
  await click('下一集')
  await win.locator('.episodesList .on').filter({ hasText: '下集' }).waitFor()
  await checkVideo()
  await win.locator('video').evaluate((v) => (v.currentTime = 6))
  await win.waitForFunction(() => document.querySelector('video').currentTime > 6.2)
  await win.screenshot({ path: '.tmp/player.png' })
  await click('返回')
  await click('我的收藏')
  await win.locator('.poster').waitFor()
  console.log('Subscription, T4, category, search, favorites and episode change OK')
  await app.close()
  await launch()
  menu = win.getByRole('dialog', { name: '选择播放源' })
  await click('数据源')
  await click('一键导入')
  await menu.getByText('精选点播和直播').waitFor()
  await menu.getByLabel('关闭').click()
  await click('观看历史')
  console.log('stored time', await win.evaluate(() => JSON.parse(localStorage.history)[0].time))
  await click('海岸测试')
  await checkVideo()
  assert.ok(await win.locator('video').evaluate((v) => v.currentTime >= 6))
  await click('返回')
  await click('点播')
  for (const [index, name] of [
    ['1', 'JSON 影片'],
    ['2', 'XML 影片'],
  ]) {
    await win.getByLabel('切换来源').selectOption(index)
    await click(name)
    await checkVideo()
    await click('返回')
  }
  console.log('JSON and XML playback OK')
  await win.getByLabel('搜索范围').selectOption('all')
  await win.locator('input[type=search]').fill('影片')
  await win.locator('input[type=search]').press('Enter')
  await win.getByText('全部来源 3/3').waitFor()
  await win.locator('.results .poster').filter({ hasText: 'JSON 影片' }).click()
  await checkVideo()
  await win.locator('.player header').getByText('JSON 测试').waitFor()
  await click('返回')
  console.log('TVBox request fallback and cross-site search OK')
  await click('直播')
  await click('示例频道')
  await checkVideo()
  if (hls) {
    assert.ok(gotHeader)
    const menuButton = win.getByLabel('清晰度')
    await menuButton.click()
    await win.getByText('优先最高画质').waitFor()
    await win.locator('.qualityMenu p').filter({ hasText: '×' }).waitFor()
    await win.screenshot({ path: '.tmp/quality.png' })
    for (const height of [360, 720]) {
      const before = await win.locator('video').evaluate((v) => v.currentTime)
      await win
        .locator('.qualityMenu button')
        .filter({ hasText: height + 'p' })
        .click()
      await win.waitForFunction(
        ({ height, before }) => {
          const v = document.querySelector('video')
          return v.videoHeight === height && v.currentTime > before + 0.2 && !v.paused
        },
        { height, before },
      )
      assert.equal(await win.evaluate(() => localStorage.getItem('picture-preference')), String(height))
      await menuButton.click()
    }
    await click('自动调整')
    await win.getByLabel('全屏', { exact: true }).click()
    await win.getByLabel('退出全屏').click()
    console.log('360p, 720p, auto, fullscreen and position OK')
  }
  console.log('Restart, resume, live ' + (hls ? 'HLS and UA' : 'MP4') + ' OK')
} catch (e) {
  if (win && !win.isClosed()) console.log((await win.locator('body').innerText()).slice(0, 800))
  throw e
} finally {
  await app?.close()
  server.close()
  rmSync(profile, { recursive: true, force: true, maxRetries: 4 })
}
