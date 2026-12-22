// Playback statistics are per host. Attempt identifiers stay in memory.
export const hlsURL = (url) => /\.m3u8(?:[?#|]|$)|[?&](?:type|format)=m3u8(?:[&#|]|$)/i.test(url)
const fileURL = (url) => /\.(?:mp4|m4v|webm|mov|mp3|aac|ogg)(?:[?#|]|$)/i.test(url)
const normalize = (s) =>
  String(s || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s+/g, '')
const year = (v) => normalize(v.year).match(/^(?:19|20)\d{2}$/)?.[0]
const episodeKey = (name) => {
  const text = normalize(name)
  const number = text.match(/^(?:第|ep)?0*(\d+)(?:集|话|期)?$/)
  return number ? '#' + number[1] : text
}
const film = /^(?:正片|全集|全片|电影|高清|hd|bd|蓝光|1080p|720p|4k|国语|中字|hd中字|hd国语)$/i

export function matchingEpisode(from, ep, to, cross = false) {
  const original = from.episodes[ep]
  if (!original || !to.episodes.length) return -1
  if (cross && from.episodes.length !== to.episodes.length) return -1
  const key = episodeKey(original.name)
  if (
    from.episodes.length === 1 &&
    to.episodes.length === 1 &&
    film.test(key) &&
    film.test(episodeKey(to.episodes[0].name))
  )
    return 0
  if (!key || (cross && (original.implicit || (from.episodes.length === 1 && key === '#1')))) return -1
  const matches = to.episodes
    .map((e, i) => (episodeKey(e.name) === key && !(cross && e.implicit) ? i : -1))
    .filter((i) => i >= 0)
  return matches.length === 1 ? matches[0] : -1
}

function priority(route, ep) {
  const url = route.episodes[ep].id || route.episodes[ep].url
  return hlsURL(url) ? 0 : fileURL(url) ? 1 : /m3u8/i.test(route.name) ? 2 : 3
}
export function initialPosition(video, old) {
  const previous = old?.video.lines[old.line]
  if (previous) {
    const match = video.lines
      .map((r, line) => ({
        line,
        ep: matchingEpisode(previous, old.ep, r),
        same: r.name === previous.name,
      }))
      .filter((p) => p.ep >= 0)
      .sort(
        (a, b) =>
          Number(b.same) - Number(a.same) ||
          priority(video.lines[a.line], a.ep) - priority(video.lines[b.line], b.ep),
      )[0]
    if (match) return { line: match.line, ep: match.ep, time: old.time }
  }
  const line = video.lines
    .map((_, i) => i)
    .sort((a, b) => priority(video.lines[a], 0) - priority(video.lines[b], 0))[0]
  return { line, ep: 0, time: 0 }
}

const statsKey = 'playback-results-v1'
const host = (site) => new URL(site.api).host
function results() {
  try {
    return new Map(JSON.parse(localStorage.getItem(statsKey) || '[]'))
  } catch {
    return new Map()
  }
}
export function recordOutcome(site, success) {
  if (!site?.api) return
  try {
    const stats = results(),
      key = host(site)
    const history = String(stats.get(key) || '').slice(-19) + (success ? '1' : '0')
    stats.delete(key)
    stats.set(key, history)
    localStorage.setItem(statsKey, JSON.stringify([...stats].slice(-100)))
  } catch {}
}
export function reliability(site, stats = results()) {
  const history = stats.get(host(site)) || ''
  const wins = history.split('1').length - 1
  return { total: history.length, wins, score: (wins + 1) / (history.length + 2) }
}
export function backups(site, sites) {
  if (!site?.api || !sites.some((s) => s.api === site.api)) return []
  const stats = results()
  return sites
    .filter((s) => s.searchable && !s.adapter && s.api !== site.api)
    .sort((a, b) => reliability(b, stats).score - reliability(a, stats).score)
    .slice(0, 4)
}
export function attemptKey({ site, video, line = 0, ep = 0 }) {
  const route = video.lines[line],
    e = route.episodes[ep]
  return JSON.stringify([
    site?.api,
    site?.key,
    site?.type === 4 ? route.name : '',
    e.id || e.url,
    e.headers,
    video.headers || {},
  ])
}
export function recovery(entry, sites) {
  return {
    original: entry,
    tried: new Set(),
    refreshed: new Set(),
    remaining: backups(entry.site, sites),
  }
}
function candidate(state, site, video, cross) {
  const { video: origin, line = 0, ep = 0 } = state.original
  return video.lines
    .map((route, i) => ({
      site,
      video,
      line: i,
      ep: matchingEpisode(origin.lines[line], ep, route, cross),
    }))
    .filter((p) => p.ep >= 0 && !state.tried.has(attemptKey(p)))
    .sort((a, b) => priority(video.lines[a.line], a.ep) - priority(video.lines[b.line], b.ep))[0]
}
function sameVideo(original, v) {
  return normalize(original.name) === normalize(v.name) && !!year(original) && year(original) === year(v)
}
// Retry the same episode only. A manual selection creates a new recovery session.
export async function alternative(state, current, { browse, active, allowCross, notice }) {
  const { site, video, live, demo } = current
  if (demo || state.tried.size >= 10 || !active()) return
  if (live) {
    const line = video.lines.findIndex((_, line) => !state.tried.has(attemptKey({ ...current, line })))
    return line < 0 ? undefined : { ...current, line }
  }
  const origin = state.original
  const cross = site.api !== origin.site.api
  const local = candidate(state, site, video, cross)
  if (local) return local
  if (!state.refreshed.has(site.api)) {
    state.refreshed.add(site.api)
    notice('正在刷新播放地址…')
    try {
      const result = await browse(site, 'detail', { id: video.id })
      if (!active()) return
      const fresh = result.items.find(
        (v) =>
          v.id === video.id &&
          normalize(v.name) === normalize(video.name) &&
          (!year(video) || !year(v) || year(v) === year(video)),
      )
      if (fresh) {
        const next = candidate(state, site, { ...fresh, year: fresh.year || video.year }, cross)
        if (next) return next
      }
    } catch {}
  }
  while (active() && allowCross() && year(origin.video) && state.remaining.length) {
    const other = state.remaining.shift()
    notice('正在匹配同一影片 · ' + other.name)
    try {
      const { items } = await browse(other, 'search', { keyword: origin.video.name, page: 1 })
      if (!active() || !allowCross()) return
      const matches = items.filter((v) => sameVideo(origin.video, v))
      if (matches.length !== 1) continue
      let v = matches[0]
      if (!v.lines.length) {
        const result = await browse(other, 'detail', { id: v.id })
        if (!active() || !allowCross()) return
        v = result.items.find((item) => item.id === v.id && sameVideo(origin.video, item))
        if (!v) continue
        state.refreshed.add(other.api)
      }
      const next = candidate(state, other, v, true)
      if (next) return next
    } catch {}
  }
}

export function httpError(code) {
  const reason = {
    401: '需要登录',
    403: '访问被拒绝',
    404: '地址不存在',
    410: '地址已失效',
    429: '请求过于频繁',
    502: '上游服务异常',
    503: '服务暂不可用',
    504: '上游响应超时',
  }
  return 'HTTP ' + code + ' · ' + (reason[code] || '请求失败')
}
export function hlsError(event) {
  const code = event.response?.code || event.networkDetails?.status
  if (code >= 400) return httpError(code)
  if (/timeout/i.test(event.details)) return '视频服务器响应超时'
  if (event.details === 'manifestParsingError') {
    return /^\s*</.test(event.response?.data || '') ? '线路返回了网页，无法直接播放' : '播放清单格式无效'
  }
  if (event.details === 'manifestLoadError') return '无法连接播放清单服务器，请检查网络或切换线路'
  return 'HLS 播放失败 · ' + event.details
}

// Explicit HLS uses hls.js's own manifest validation and HTTP response, without
// consuming a signed URL twice. For an opaque URL inspect only the first bytes.
export async function isPlaylist(url, signal) {
  if (hlsURL(url)) return true
  if (fileURL(url)) return false
  const response = await fetch(url, { signal, credentials: 'omit' })
  const reader = response.body?.getReader()
  try {
    if (!response.ok) throw Error(httpError(response.status))
    if (!reader) throw Error('视频服务器返回空内容')
    const decoder = new TextDecoder()
    let start = ''
    while (start.trimStart().length < 8 && start.length < 1024) {
      const { done, value } = await reader.read()
      if (done) break
      start += decoder.decode(value.subarray(0, 1024), { stream: true })
    }
    if (/^\s*#EXTM3U/.test(start)) return true
    if (/^\s*</.test(start)) throw Error('线路返回了网页，无法直接播放')
    if (!start) throw Error('视频服务器返回空内容')
    return false
  } finally {
    reader?.cancel().catch(() => {})
  }
}
