const { app, BrowserWindow, ipcMain, dialog, net, session } = require('electron')
const fs = require('node:fs/promises')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const {
  matchingTitles,
  web,
  headers,
  parseConfig,
  query,
  catalog,
  resolvePlayer,
  playlist,
} = require('./sources.cjs')
const { subscription } = require('./subscription.cjs')
const { browseCollection, browseKan360 } = require('./collections.cjs')
const { presetStore } = require('./presets.cjs')
const appRoot = app.getAppPath()
const configRoot = path.join(
  appRoot.endsWith('.asar') ? path.resolve(appRoot, '../..') : appRoot,
  'config',
)
const index = path.join(__dirname, '../dist/index.html')
const MAX = 12 * 1024 * 1024
const limit = '文件超过 12 MB，请精简配置或列表'
app.setName('TVBox Desktop')
app.setAppUserModelId('local.tvbox.desktop')
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')
async function read(url, head = {}, timeout = 18000) {
  if (!web(url)) throw Error('仅支持 HTTP / HTTPS 地址')
  const response = await net.fetch(url, {
    headers: headers(head),
    credentials: 'omit',
    cache: 'no-store',
    signal: AbortSignal.timeout(timeout),
  })
  if (!response.ok) throw Error('服务器返回 HTTP ' + response.status)
  const parts = []
  let size = 0
  for await (const part of response.body) {
    size += part.length
    if (size > MAX) throw Error(limit)
    parts.push(part)
  }
  const bytes = Buffer.concat(parts)
  const text = bytes.toString('utf8')
  return {
    text: text.includes('\uFFFD') ? new TextDecoder('gb18030').decode(bytes) : text,
    url: response.url || url,
  }
}
async function config(value) {
  if (Buffer.byteLength(value) > MAX) throw Error(limit)
  return subscription(value, read)
}
async function browse(site, operation, args) {
  if (site.adapter === 'kan360') return browseKan360(operation, args, read)
  if (site.adapter === 'piandan') return browseCollection(operation, args, read)
  const response = await read(
    query(site, operation, args),
    site.headers,
    args?.recovery ? 5500 : undefined,
  )
  const result = catalog(response.text, site)
  if (operation === 'search' && site.type !== 4) return matchingTitles(result, args.keyword)
  // A CMS homepage often contains only IDs and titles. Fetch artwork in one batch.
  if (
    operation === 'home' &&
    site.type !== 4 &&
    result.items.length &&
    !result.items.some((v) => v.pic)
  ) {
    try {
      const ids = result.items
        .slice(0, 40)
        .map((v) => v.id)
        .join(',')
      const more = await browse(site, 'detail', { id: ids })
      result.items = result.items.map((v) => more.items.find((x) => x.id === v.id) || v)
    } catch {
      /* Keep the title list available when batch lookup is disabled. */
    }
  }
  return result
}
async function player(site, id, flag, videoHeaders) {
  const playbackSite = { ...site, headers: { ...headers(site.headers), ...headers(videoHeaders) } }
  if (site.type !== 4) return resolvePlayer({ url: id }, playbackSite)
  const { text } = await read(query(site, 'play', { id, flag }), site.headers)
  return resolvePlayer(JSON.parse(text), playbackSite)
}

let showPresets = process.argv.includes('--import-sources')
let currentWindow
let readyForRequests = false
if (!app.requestSingleInstanceLock({ showPresets })) {
  app.quit()
} else {
  app.on('second-instance', (_event, _args, _cwd, request) => {
    const win = currentWindow
    if (request?.showPresets) {
      if (readyForRequests && win && !win.isDestroyed()) win.webContents.send('show-presets')
      else showPresets = true
    }
    if (!win || win.isDestroyed()) return
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
  })
  app.whenReady().then(() => {
    const win = new BrowserWindow({
      width: 1260,
      height: 820,
      minWidth: 900,
      minHeight: 620,
      backgroundColor: '#0d111b',
      autoHideMenuBar: true,
      show: false,
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    })
    currentWindow = win
    win.removeMenu()
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    win.webContents.on('will-navigate', (e) => e.preventDefault())
    const ses = session.defaultSession
    const allowFullscreen = (wc, permission) => wc === win.webContents && permission === 'fullscreen'
    ses.setPermissionRequestHandler((wc, permission, cb) => cb(allowFullscreen(wc, permission)))
    ses.setPermissionCheckHandler(allowFullscreen)
    // Only this app's local renderer can load media. Never attach media headers to posters.
    const filter = { urls: ['http://*/*', 'https://*/*'] }
    let media = null
    ses.webRequest.onBeforeSendHeaders(filter, (info, done) => {
      const h = info.requestHeaders
      if (info.resourceType === 'image' && new URL(info.url).hostname.endsWith('.doubanio.com'))
        h.Referer = 'https://movie.douban.com/'
      for (const k of Object.keys(h)) if (k.toLowerCase() === 'cookie') delete h[k]
      if (
        media &&
        info.webContentsId === win.webContents.id &&
        ['xhr', 'media'].includes(info.resourceType) &&
        new URL(info.url).origin === media.origin
      ) {
        for (const k of Object.keys(h)) if (Object.hasOwn(media.headers, k.toLowerCase())) delete h[k]
        Object.assign(h, media.headers)
      }
      done({ requestHeaders: h })
    })
    ses.webRequest.onHeadersReceived(filter, (info, done) => {
      const h = info.responseHeaders || {}
      if (info.webContentsId === win.webContents.id && info.resourceType === 'xhr') {
        for (const k of Object.keys(h))
          if (k.toLowerCase() === 'access-control-allow-origin') delete h[k]
        h['Access-Control-Allow-Origin'] = ['*']
      }
      done({ responseHeaders: h })
    })
    const handlers = {
      ...presetStore(configRoot, config),
      startup() {
        readyForRequests = true
        const requested = showPresets
        showPresets = false
        return requested
      },
      config,
      browse,
      player,
      async channels(list) {
        if (list.channels.length) return list.channels
        const { text, url } = await read(list.url, list.headers)
        const result = playlist(text, url, list.headers)
        if (!result.length) throw Error('没有识别到 HTTP 频道，请检查直播列表')
        return result
      },
      async file() {
        const { filePaths, canceled } = await dialog.showOpenDialog(win, {
          properties: ['openFile'],
          filters: [
            { name: '数据源', extensions: ['json', 'json5', 'txt', 'm3u', 'm3u8'] },
            { name: '所有文件', extensions: ['*'] },
          ],
        })
        if (canceled) return null
        if ((await fs.stat(filePaths[0])).size > MAX) throw Error(limit)
        const bytes = await fs.readFile(filePaths[0])
        const text = bytes.toString('utf8')
        return {
          ...parseConfig(text.includes('\uFFFD') ? new TextDecoder('gb18030').decode(bytes) : text),
          file: path.basename(filePaths[0]),
        }
      },
      media(data) {
        media =
          data && web(data.url)
            ? { origin: new URL(data.url).origin, headers: headers(data.headers) }
            : null
      },
    }
    for (const [key, handler] of Object.entries(handlers)) {
      ipcMain.handle(key, async (event, ...args) => {
        if (
          event.senderFrame !== win.webContents.mainFrame ||
          event.senderFrame.url !== pathToFileURL(index).href
        )
          throw Error('请求来源无效')
        try {
          return { value: await handler(...args) }
        } catch (e) {
          return {
            error: /timeout|aborted/i.test(e.message) ? '请求超时，请重试或切换数据源' : e.message,
          }
        }
      })
    }
    win.once('ready-to-show', () => win.show())
    win.loadFile(index)
  })
}
app.on('window-all-closed', () => app.quit())
