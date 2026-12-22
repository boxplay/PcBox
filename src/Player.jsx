import Quality from './Quality'
import React, { useState, useEffect, useRef } from 'react'
import { ChevronLeft, Heart, Play, SkipForward, RotateCw } from 'lucide-react'
import {
  alternative,
  attemptKey,
  hlsError,
  isPlaylist,
  matchingEpisode,
  recordOutcome,
  recovery,
} from './playback.mjs'

export default function Player({
  entry,
  sites,
  change,
  autoCross,
  setAutoCross,
  close,
  save,
  liked,
  toggle,
}) {
  const { video, site, live, demo, line = 0, ep = 0 } = entry
  const [error, err] = useState('')
  const [loading, busy] = useState(true)
  const [notice, setNotice] = useState('')
  const [failures, setFailures] = useState([])
  const [stream, setStream] = useState(null)
  const ref = useRef(null)
  const session = useRef(null)
  const cross = useRef(autoCross)
  cross.current = autoCross
  const route = video.lines[line],
    episode = route.episodes[ep]
  const streamKey = attemptKey(entry)
  const label = (route, i) =>
    video.lines.filter((l) => l.name === route.name).length > 1
      ? route.name + ' · ' + (i + 1)
      : route.name
  const currentTime = () => ref.current?.currentTime || entry.time || 0
  const select = (line, ep, time = 0) => {
    session.current = null
    setFailures([])
    setNotice('')
    change({ ...entry, line, ep, time })
  }
  const next = () => {
    if (ep + 1 < route.episodes.length) select(line, ep + 1)
  }
  useEffect(() => {
    const state = (session.current ||= recovery(entry, sites))
    state.tried.add(streamKey)
    const controller = new AbortController()
    let stopped = false,
      recovering = false,
      hls,
      timer,
      started = false,
      last = 0
    const el = ref.current
    const active = () => !stopped && state === session.current
    function record(force) {
      if (!started || live || demo || (!force && Date.now() - last < 4000)) return
      last = Date.now()
      const time = el.ended ? 0 : Math.floor(el.currentTime || 0)
      save({ ...entry, line, ep, time })
    }
    async function failed(msg) {
      if (!active() || recovering) return
      recovering = true
      const time = currentTime()
      clearTimeout(timer)
      controller.abort()
      hls?.stopLoad()
      el.pause()
      if (!started) recordOutcome(site, false)
      setFailures((old) => [...old, { site: site?.name, route, line: label(route, line), reason: msg }])
      busy(true)
      setNotice('正在检查备用线路…')
      const other = await alternative(state, entry, {
        browse: (station, operation, args) =>
          window.tv.browse(station, operation, { ...args, recovery: true }),
        active,
        allowCross: () => cross.current,
        notice: setNotice,
      })
      if (!active()) return
      if (other) {
        setNotice(other.site.api === site.api ? '正在切换线路…' : '正在换源 · ' + other.site.name)
        change({ ...other, time })
      } else {
        err(msg)
        setNotice('')
        busy(false)
      }
    }
    const begin = async () => {
      setStream(null)
      err('')
      busy(true)
      timer = setTimeout(() => failed('载入超时，请尝试其他线路'), 25000)
      const media = demo
        ? { url: './dusk.mp4' }
        : live
          ? episode
          : await window.tv.player(site, episode.id, route.name, video.headers)
      if (!active() || recovering) return
      await window.tv.media(media)
      if (!active() || recovering) return
      const playlist = !demo && (await isPlaylist(media.url, controller.signal))
      if (!active() || recovering) return
      el.onloadedmetadata = () => {
        if (!live && entry.time > 1 && entry.time < el.duration - 2) el.currentTime = entry.time
      }
      el.onplaying = () => {
        if (!active() || recovering) return
        if (!started) recordOutcome(site, true)
        started = true
        busy(false)
        err('')
        clearTimeout(timer)
        setNotice('')
      }
      el.ontimeupdate = () => record(false)
      el.onpause = () => record(true)
      el.onended = () => {
        if (!active() || recovering) return
        record(true)
        next()
      }
      el.onerror = () => failed('无法播放，请检查地址、编码格式或切换线路')
      if (playlist) {
        const { default: Hls } = await import('hls.js')
        if (!active() || recovering) return
        if (!Hls.isSupported()) throw Error('当前设备不支持 HLS')
        hls = new Hls({ enableWorker: false })
        hls.on(Hls.Events.ERROR, (_, event) => {
          if (event.fatal) failed(hlsError(event))
        })
        setStream({ entry, engine: hls })
        hls.loadSource(media.url)
        hls.attachMedia(el)
      } else el.src = media.url
      el.play().catch((e) => {
        if (e.name !== 'AbortError') failed('视频无法播放，请尝试其他线路')
      })
    }
    begin().catch((e) => failed(e.message === 'Failed to fetch' ? '视频服务器连接失败' : e.message))
    return () => {
      stopped = true
      controller.abort()
      clearTimeout(timer)
      record(true)
      el.onplaying = el.onpause = el.ontimeupdate = el.onended = el.onloadedmetadata = el.onerror = null
      hls?.destroy()
      el.pause()
      el.removeAttribute('src')
      el.load()
      window.tv.media(null)
    }
  }, [entry])
  useEffect(() => {
    const el = ref.current
    el.focus({ preventScroll: true })
    const onKey = (e) => {
      if (e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      if (e.target.isContentEditable || e.target.closest('input, textarea, select, .modal')) return
      if (e.key === 'Escape') {
        if (!document.fullscreenElement && !e.repeat) close()
        return
      }
      const space = e.key === ' '
      if (!space && e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return

      // Consume the key before Chromium's media controls or a focused button handle it again.
      e.preventDefault()
      e.stopPropagation()
      if (space) {
        if (e.repeat || !el.currentSrc) return
        if (el.paused) el.play().catch(() => {})
        else el.pause()
        return
      }

      if (!el.readyState) return
      let start = 0,
        end = el.duration
      if (live || !Number.isFinite(end)) {
        const ranges = el.seekable
        if (!ranges.length) return
        start = ranges.start(ranges.length - 1)
        end = ranges.end(ranges.length - 1)
      }
      const offset = e.key === 'ArrowRight' ? 10 : -10
      el.currentTime = Math.max(start, Math.min(end, el.currentTime + offset))
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [live])
  return (
    <section className="player">
      <header>
        <button onClick={close}>
          <ChevronLeft />
          返回
        </button>
        <h3>{video.name}</h3>
        <span>{site?.name || '本地样片'}</span>
        <div className="grow" />
        {!live && !demo && (
          <button onClick={toggle} className={liked ? 'marked' : ''}>
            <Heart fill={liked ? 'currentColor' : 'none'} />
            {liked ? '已收藏' : '收藏'}
          </button>
        )}
      </header>
      <div className="watch">
        <div className="screen">
          <video
            ref={ref}
            aria-keyshortcuts="ArrowLeft ArrowRight Space"
            controls
            controlsList="nofullscreen"
            playsInline
            onDoubleClick={(e) =>
              document.fullscreenElement
                ? document.exitFullscreen()
                : e.currentTarget.parentElement.requestFullscreen()
            }
          />
          <Quality key={streamKey} video={ref} engine={stream?.entry === entry ? stream.engine : null} />
          {loading && <div className="hint">{notice || '正在加载视频…'}</div>}
          {error && (
            <div className="hint">
              {error}
              <button onClick={() => select(line, ep, currentTime())}>
                <RotateCw />
                重试
              </button>
            </div>
          )}
        </div>
        {!demo && (
          <aside className="episodes">
            <h3>{live ? '播放线路' : '选集'}</h3>
            {!live && sites.some((s) => s.searchable && !s.adapter && s.api !== site.api) && (
              <label className="autoSwitch" title="本站失败后，向其他已启用的搜索站点发送片名">
                <input
                  type="checkbox"
                  checked={autoCross}
                  onChange={(e) => setAutoCross(e.target.checked)}
                />
                自动换源
              </label>
            )}
            {failures.length > 0 && (
              <div className="attempts" role="status">
                {!loading && !error && (
                  <strong>
                    已切换到 {site.name} · {label(route, line)}
                  </strong>
                )}
                <details open={!!error}>
                  <summary>{failures.length} 次播放失败</summary>
                  {failures.map((f, i) => (
                    <p key={i}>
                      {f.site} · {f.line}
                      <br />
                      {f.reason}
                    </p>
                  ))}
                </details>
              </div>
            )}
            {error && !live && autoCross && !video.year && <p>缺少年份，已跳过跨站换源。</p>}
            <div className="wrap">
              {video.lines.map((l, i) => (
                <button
                  key={i}
                  onClick={() => {
                    const target = live ? 0 : matchingEpisode(route, ep, l)
                    select(i, Math.max(0, target), target >= 0 ? currentTime() : 0)
                  }}
                  className={i === line ? 'on' : ''}
                >
                  {label(l, i)}
                  {i === line && !loading && !error ? (
                    <small className="playingState">播放中</small>
                  ) : (
                    failures.some((f) => f.route === l) && <small className="failedState">失败</small>
                  )}
                </button>
              ))}
            </div>
            {!live && (
              <>
                <div className="wrap episodesList">
                  {route.episodes.map((v, i) => (
                    <button key={i} className={i === ep ? 'on' : ''} onClick={() => select(line, i)}>
                      {i === ep && <Play size={13} />} {v.name}
                    </button>
                  ))}
                </div>
                {ep + 1 < route.episodes.length && (
                  <button onClick={next}>
                    <SkipForward />
                    下一集
                  </button>
                )}
                <p>
                  {video.year} {video.director}
                </p>
                <p>{video.actor}</p>
                <p>{video.description}</p>
              </>
            )}
          </aside>
        )}
      </div>
    </section>
  )
}
