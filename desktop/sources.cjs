const JSON5 = require('json5')
const { XMLParser } = require('fast-xml-parser')
const array = (v) => (v == null ? [] : Array.isArray(v) ? v : [v])
const str = (v) => String(v ?? '').trim()
function web(value, base) {
  if (!str(value)) return ''
  try {
    const u = new URL(str(value), base || undefined)
    if (['https:', 'http:'].includes(u.protocol) && !u.username && !u.password) return u.href
  } catch {}
  return ''
}
function headers(value) {
  if (typeof value === 'string')
    try {
      value = JSON5.parse(value)
    } catch {
      return {}
    }
  const result = {}
  for (const [key, v] of Object.entries(value || {})) {
    const name = key.toLowerCase()
    if (
      ['user-agent', 'referer', 'origin', 'accept', 'accept-language'].includes(name) &&
      typeof v === 'string' &&
      !/[\r\n]/.test(v)
    )
      result[name] = v
  }
  return result
}
function stream(raw, base, head = {}) {
  const [path, options] = str(raw).split('|')
  const url = web(path, base)
  if (!url) return null
  return { url, headers: { ...head, ...headers(Object.fromEntries(new URLSearchParams(options))) } }
}
function playlist(text, base, head = {}) {
  const channels = []
  let group = '未分组',
    entry
  for (const line of text.split(/\r?\n/).map(str)) {
    if (!line) continue
    if (/^#EXTINF:/i.test(line)) {
      const field = (k) => line.match(new RegExp(k + '="([^"]*)"', 'i'))?.[1]
      entry = {
        group: field('group-title') || group,
        name: str(line.slice(line.lastIndexOf(',') + 1)) || field('tvg-name'),
        pic: web(field('tvg-logo'), base),
        head: { ...head },
      }
    } else if (entry && /^#EXTVLCOPT:http-(user-agent|referrer)=/i.test(line)) {
      entry.head[/user-agent/i.test(line) ? 'user-agent' : 'referer'] = line.slice(line.indexOf('=') + 1)
    } else if (line.startsWith('#')) continue
    else if (entry) {
      const source = stream(line, base, entry.head)
      if (source)
        channels.push({
          name: entry.name || '频道',
          group: entry.group,
          pic: entry.pic,
          streams: [source],
        })
      entry = null
    } else {
      const i = line.search(/[,，]/)
      if (i <= 0) continue
      const name = str(line.slice(0, i)),
        links = str(line.slice(i + 1))
      if (links.startsWith('#genre#')) {
        group = name
        continue
      }
      const streams = links
        .split(/#(?=https?:)/i)
        .map((s) => stream(s, base, head))
        .filter(Boolean)
      if (streams.length) channels.push({ name, group, streams })
    }
  }
  return channels
}
function liveURL(value, base) {
  if (!str(value).startsWith('proxy://')) return web(value, base)
  const params = new URLSearchParams(str(value).slice(8))
  if (params.get('do') !== 'live') return ''
  const ext = (params.get('ext') || '').replaceAll(' ', '+')
  return web(ext) || web(Buffer.from(ext, 'base64').toString('utf8'))
}
function parseConfig(input, base = '') {
  const text = input.replace(/^\uFEFF/, '').trim()
  if (!text) throw Error('配置为空')
  const sites = [],
    lives = [],
    skipped = [],
    urls = []
  if (!/^(\{|\[|\/\/|\/\*)/.test(text)) {
    if (/^</.test(text)) throw Error('该链接返回的是网页，请使用原始配置地址')
    const channels = playlist(text, base)
    if (!channels.length || /#EXT-X-(TARGETDURATION|STREAM-INF)/.test(text))
      throw Error('无法识别配置，请导入 TVBox JSON 或 M3U / TXT 频道列表')
    lives.push({ name: '频道列表', channels })
  } else {
    let config
    try {
      config = JSON5.parse(text)
    } catch {
      throw Error('配置格式有误，请检查 JSON 内容')
    }
    if (Array.isArray(config)) config = { sites: config }
    for (const item of array(config.urls)) {
      const url = web(item?.url, base)
      if (url) urls.push({ url, name: str(item.name) || new URL(url).hostname })
    }
    for (const item of array(config.sites)) {
      if (!item) continue
      const type = Number(item.type ?? 0),
        name = str(item.name || item.key) || '未命名站点'
      if (
        type === 3 &&
        item.api === 'csp_PianDan' &&
        (item.ext?.home?.douban || item.key === 'Douban')
      ) {
        sites.push({
          key: str(item.key) || 'Douban',
          name,
          type,
          adapter: 'piandan',
          api: 'https://movie.douban.com/',
          searchable: Number(item.searchable ?? 1) !== 0,
        })
        continue
      }
      if (type === 3 && item.api === 'csp_Kan360') {
        sites.push({
          key: str(item.key) || 'Kan360',
          name,
          type,
          adapter: 'kan360',
          api: 'https://api.web.360kan.com/',
          searchable: false,
        })
        continue
      }
      const api = web(item.api, base)
      if (![0, 1, 4].includes(type) || !api || !/^((https?:)?\/\/|\.{0,2}\/)/i.test(str(item.api))) {
        skipped.push({
          name,
          reason:
            type === 3
              ? '尚未适配的 Spider 插件' + (/^csp_\w{1,50}$/.test(item.api) ? ' ' + item.api : '')
              : !api
                ? '接口地址无效'
                : '不支持的接口或类型 ' + type,
        })
        continue
      }
      const ext = typeof item.ext === 'object' ? JSON.stringify(item.ext) : str(item.ext)
      sites.push({
        key: str(item.key) || api,
        name,
        type,
        api,
        extend: ext.startsWith('./') ? web(ext, base) : ext,
        searchable: Number(item.searchable ?? 1) !== 0,
        headers: {
          ...headers(item.header || item.headers),
          ...headers({ 'user-agent': item.ua, referer: item.referer }),
        },
      })
    }
    for (const item of array(config.lives)) {
      if (!item) continue
      const name = str(item.name || item.group) || '直播列表'
      const head = headers({ ...headers(item.header), ...(item.ua ? { 'user-agent': item.ua } : {}) })
      const url = liveURL(typeof item === 'string' ? item : item.url, base)
      const loopback = /^(localhost\.?|127\..*|\[::1\])$/i
      if (
        url &&
        base &&
        !loopback.test(new URL(base).hostname) &&
        loopback.test(new URL(url).hostname)
      ) {
        skipped.push({ name, reason: '需要设备上的本地直播服务' })
        continue
      }
      const proxies = array(item.channels).flatMap((c) =>
        array(c?.urls || c?.url)
          .filter((v) => str(v).startsWith('proxy://'))
          .map((v) => liveURL(v, base))
          .filter(Boolean),
      )
      for (const proxy of proxies) lives.push({ name, url: proxy, headers: head, channels: [] })
      const channels = array(item.channels).flatMap((c) => {
        const streams = array(c?.urls || c?.url)
          .map((v) => stream(v, base, head))
          .filter(Boolean)
        return streams.length
          ? [{ name: str(c.name) || name, group: str(c.group) || name, pic: web(c.logo, base), streams }]
          : []
      })
      if (channels.length || url) lives.push({ name, url, headers: head, channels })
      else if (!proxies.length) skipped.push({ name, reason: '无法识别直播地址' })
    }
  }
  if (!sites.length && !lives.length && !skipped.length && !urls.length)
    throw Error('没有找到 sites、lives 或 urls')
  return { sites, lives, skipped, urls }
}
function query(site, operation, args = {}) {
  const url = new URL(site.api)
  const remote = site.type === 4,
    xml = site.type === 0
  const params = {}
  const ac = xml ? 'videolist' : 'detail'
  if (operation === 'home') {
    if (remote) params.filter = 'true'
  } else if (operation === 'category') {
    Object.assign(params, { ac, t: args.id, pg: args.page || 1 })
    if (remote)
      Object.assign(params, {
        filter: 'true',
        ext: Buffer.from(JSON.stringify(args.filters || {})).toString('base64'),
      })
  } else if (operation === 'search') {
    if (!site.searchable) throw Error('本站禁用了搜索')
    Object.assign(params, { wd: args.keyword, pg: args.page || 1 })
    if (!xml) params.ac = ac
    if (remote) params.quick = 'false'
  } else if (operation === 'detail') Object.assign(params, { ac, ids: args.id })
  else if (operation === 'play' && remote) Object.assign(params, { play: args.id, flag: args.flag })
  else throw Error('未知请求')
  if (remote && site.extend) params.extend = site.extend
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  return url.href
}
function lines(from, urls) {
  const names = str(from).split('$$$')
  return str(urls)
    .split('$$$')
    .map((part, i) => ({
      name: names[i] || '线路 ' + (i + 1),
      episodes: part
        .split('#')
        .map((e, j) => {
          const end = e.indexOf('$')
          const named = end > 0 && !/^https?:/i.test(e)
          return {
            name: (named ? str(e.slice(0, end)) : '') || '第 ' + (j + 1) + ' 集',
            id: str(named ? e.slice(end + 1) : e),
            ...(!named ? { implicit: true } : {}),
          }
        })
        .filter((ep) => ep.id),
    }))
    .filter((line) => line.episodes.length)
}
function catalog(text, site) {
  let result
  if (text.trimStart().startsWith('<')) {
    if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw Error('不支持含 DTD 的 XML')
    const rss = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@',
      parseTagValue: false,
    }).parse(text).rss
    if (!rss) throw Error('站点没有返回有效的 RSS XML')
    result = {
      pagecount: rss.list?.['@pagecount'],
      class: array(rss.class?.ty).map((t) => ({ type_id: t['@id'], type_name: t['#text'] })),
      list: array(rss.list?.video).map((v) => {
        const dd = array(v.dl?.dd)
        return {
          vod_id: v.id,
          vod_name: v.name,
          vod_pic: v.pic,
          vod_remarks: v.note,
          vod_year: v.year,
          vod_content: v.des,
          vod_actor: v.actor,
          vod_director: v.director,
          vod_play_from: dd.map((d) => d['@flag']).join('$$$'),
          vod_play_url: dd.map((d) => d['#text'] ?? d).join('$$$'),
        }
      }),
    }
  } else {
    try {
      result = JSON.parse(text)
    } catch {
      throw Error('站点没有返回有效的 JSON')
    }
  }
  if (!Array.isArray(result?.list) && !Array.isArray(result?.class))
    throw Error(str(result?.msg) || '未找到视频列表')
  const categories = array(result.class)
    .filter(Boolean)
    .map((c) => ({ id: str(c.type_id), name: str(c.type_name) }))
    .filter((c) => c.name && c.id)
  const items = array(result.list)
    .filter(Boolean)
    .map((v) => ({
      id: str(v.vod_id),
      name: str(v.vod_name),
      pic: web(v.vod_pic, site.api),
      remark: str(v.vod_remarks),
      year: str(v.vod_year),
      actor: str(v.vod_actor),
      director: str(v.vod_director),
      description: str(v.vod_content || v.vod_blurb).replace(/<[^>]*>|&nbsp;/gi, ' '),
      headers: headers(v.vod_play_header || v.header || v.headers),
      lines: lines(v.vod_play_from, v.vod_play_url),
    }))
    .filter((v) => v.id && v.name)
  return { items, categories, pages: Number(result.pagecount) || 1 }
}
// Some CMS servers ignore wd and return the unfiltered home page.
function matchingTitles(result, keyword) {
  const normalize = (s) =>
    String(s)
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\s\p{P}]+/gu, '')
  const q = normalize(keyword)
  if (!q) return result
  const items = result.items.filter((v) => normalize(v.name).includes(q))
  return { ...result, items, pages: items.length ? result.pages : 1 }
}
function resolvePlayer(data, site) {
  if (Number(data?.parse) === 1 || Number(data?.jx) === 1)
    throw Error('该线路需要额外解析，请切换直连线路')
  if (!data?.url || !/^((https?:)?\/\/|\.{0,2}\/)/i.test(data.url))
    throw Error('没有可播放的 HTTP 视频地址')
  const media = stream(data.url, site.api, { ...site.headers, ...headers(data.header || data.headers) })
  if (!media) throw Error('不支持此播放协议')
  return media
}
module.exports = {
  matchingTitles,
  web,
  headers,
  playlist,
  parseConfig,
  query,
  lines,
  catalog,
  resolvePlayer,
}
