import Quality from './Quality'
import React, { useState, useEffect, useRef } from 'react'
import { ChevronLeft, Heart, Play, SkipForward, RotateCw } from 'lucide-react'

export default function Player({ entry, close, save, liked, toggle }) {
  const { video, site, live, demo } = entry
  const [line, setLine] = useState(entry.line || 0),
    [ep, setEpisode] = useState(entry.ep || 0),
    [error, err] = useState(''),
    [attempt, retry] = useState(0),
    [loading, busy] = useState(true)
  const ref = useRef(null)
  const [stream, setStream] = useState(null)
  const streamKey = [line, ep, attempt].join('-')
  const route = video.lines[line],
    episode = route.episodes[ep]
  const next = () => {
    if (ep + 1 < route.episodes.length) setEpisode(ep + 1)
  }
  useEffect(() => {
    let stopped = false,
      hls,
      timer,
      started = false,
      last = 0
    const el = ref.current
    const failed = (msg) => {
      if (!stopped) {
        err(msg)
        busy(false)
        clearTimeout(timer)
      }
    }
    function record(force) {
      if (!started || live || demo || (!force && Date.now() - last < 4000)) return
      last = Date.now()
      const time = el.ended ? 0 : Math.floor(el.currentTime || 0)
      save({ ...entry, line, ep, time })
    }
    const begin = async () => {
      setStream(null)
      err('')
      busy(true)
      const media = demo
        ? { url: './dusk.mp4' }
        : live
          ? episode
          : await window.tv.player(site, episode.id, route.name)
      if (stopped) return
      await window.tv.media(media)
      if (stopped) return
      timer = setTimeout(() => failed('载入超时，请尝试其他线路'), 25000)
      el.onloadedmetadata = () => {
        if (
          !live &&
          line === (entry.line || 0) &&
          ep === (entry.ep || 0) &&
          entry.time > 1 &&
          entry.time < el.duration - 2
        )
          el.currentTime = entry.time
      }
      el.onplaying = () => {
        started = true
        busy(false)
        err('')
        clearTimeout(timer)
        record(false)
      }
      el.ontimeupdate = () => record(false)
      el.onpause = () => record(true)
      el.onended = () => {
        record(true)
        next()
      }
      el.onerror = () => failed('无法播放，请检查地址、编码格式或切换线路')
      if (/\.m3u8\b|[?&](type|format)=m3u8/i.test(media.url)) {
        const { default: Hls } = await import('hls.js')
        if (stopped) return
        if (!Hls.isSupported()) throw Error('当前设备不支持 HLS')
        hls = new Hls({ enableWorker: false })
        hls.on(Hls.Events.ERROR, (_, event) => {
          if (event.fatal) failed('HLS 加载失败 · ' + event.details)
        })
        setStream({ key: streamKey, engine: hls })
        hls.loadSource(media.url)
        hls.attachMedia(el)
      } else el.src = media.url
      el.play().catch((e) => {
        if (e.name !== 'AbortError') failed('视频无法播放，请尝试其他线路')
      })
    }
    begin().catch((e) => failed(e.message))
    return () => {
      stopped = true
      clearTimeout(timer)
      record(true)
      el.onplaying = el.onpause = el.ontimeupdate = el.onended = el.onloadedmetadata = el.onerror = null
      hls?.destroy()
      el.pause()
      el.removeAttribute('src')
      el.load()
      window.tv.media(null)
    }
  }, [line, ep, attempt])
  useEffect(() => {
    const onKey = (e) => {
      if (document.fullscreenElement) return
      if (e.key === 'Escape') {
        close()
        return
      }
      if (e.target.tagName === 'VIDEO') return
      if (e.target.tagName === 'BUTTON' && e.key === ' ') return
      const el = ref.current
      if (e.key === ' ') {
        e.preventDefault()
        if (el.paused) el.play().catch(() => {})
        else el.pause()
      }
      if (!live && ['ArrowLeft', 'ArrowRight'].includes(e.key))
        el.currentTime += e.key === 'ArrowRight' ? 10 : -10
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])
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
            controls
            controlsList="nofullscreen"
            playsInline
            onDoubleClick={(e) =>
              document.fullscreenElement
                ? document.exitFullscreen()
                : e.currentTarget.parentElement.requestFullscreen()
            }
          />
          <Quality
            key={streamKey}
            video={ref}
            engine={stream?.key === streamKey ? stream.engine : null}
          />
          {loading && <div className="hint">正在加载视频…</div>}
          {error && (
            <div className="hint">
              {error}
              <button onClick={() => retry((x) => x + 1)}>
                <RotateCw />
                重试
              </button>
            </div>
          )}
        </div>
        {!demo && (
          <aside className="episodes">
            <h3>{live ? '播放线路' : '选集'}</h3>
            <div className="wrap">
              {video.lines.map((l, i) => (
                <button
                  key={i}
                  onClick={() => {
                    setLine(i)
                    setEpisode(ep < l.episodes.length ? ep : 0)
                  }}
                  className={i === line ? 'on' : ''}
                >
                  {l.name}
                </button>
              ))}
            </div>
            {!live && (
              <>
                <div className="wrap episodesList">
                  {route.episodes.map((v, i) => (
                    <button key={i} className={i === ep ? 'on' : ''} onClick={() => setEpisode(i)}>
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
