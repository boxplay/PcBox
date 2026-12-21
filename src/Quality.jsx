import React, { useEffect, useState, useRef } from 'react'
import { Maximize, Minimize, Check, Settings2 } from 'lucide-react'

const key = 'picture-preference'
const rateLabel = (rate) =>
  rate >= 1000000 ? (rate / 1000000).toFixed(2) + ' Mbps' : Math.round(rate / 1000) + ' kbps'
function label(v) {
  return v.height ? v.height + 'p' : v.width ? v.width + 'px' : '线路 ' + (v.id + 1)
}
function choose(levels, preference) {
  if (preference === 'auto' || levels.length < 2) return -1
  if (preference === 'best') return levels[0].id
  return levels.find((l) => l.height === Number(preference))?.id ?? -1
}

export default function Quality({ video, engine }) {
  const [levels, setLevels] = useState([]),
    [mode, setMode] = useState(-1)
  const [stats, setStats] = useState({}),
    [menu, setMenu] = useState(false)
  const [prefer, setPrefer] = useState(() => localStorage.getItem(key) || 'auto')
  const [fallback, setFallback] = useState(false)
  const [full, setFull] = useState(false)
  const [visible, setVisible] = useState(true)
  const panel = useRef()
  const streamRate = useRef(0)
  const manual = useRef(-1)
  const level = levels.find((l) => l.id === mode)
  const description = mode < 0 ? '自动' : prefer === 'best' ? '最高' : level ? label(level) : '自动'
  function switchTo(id, pref) {
    localStorage.setItem(key, pref)
    setPrefer(pref)
    setMode(id)
    manual.current = id
    setFallback(false)
    setMenu(false)
    if (engine) engine.currentLevel = id
  }
  useEffect(() => {
    const el = video.current
    const box = el.parentElement
    let hide, stall
    const show = () => {
      clearTimeout(hide)
      setVisible(true)
      hide = setTimeout(() => setVisible(el.paused), 3200)
    }
    const close = (e) => {
      if (!panel.current?.contains(e.target)) setMenu(false)
    }
    const fs = () => {
      setFull(document.fullscreenElement === box)
      show()
    }
    const recover = () => {
      clearTimeout(stall)
      if (!engine || manual.current < 0 || el.paused || el.seeking) return
      stall = setTimeout(() => {
        if (!el.paused && el.readyState < 3 && manual.current >= 0) {
          engine.currentLevel = -1
          manual.current = -1
          setMode(-1)
          setFallback(true)
          show()
        }
      }, 6000)
    }
    const playing = () => {
      clearTimeout(stall)
      show()
    }
    fs()
    const events = [
      [box, 'mousemove', show],
      [document, 'fullscreenchange', fs],
      [document, 'pointerdown', close],
      [el, 'pause', show],
      [el, 'playing', playing],
      [el, 'waiting', recover],
    ]
    for (const [target, event, fn] of events) target.addEventListener(event, fn)
    show()
    let lastTime = performance.now()
    const frames = () => {
      const q = el.getVideoPlaybackQuality()
      return q.totalVideoFrames - q.droppedVideoFrames
    }
    let previous = frames()
    const timer = setInterval(() => {
      const now = performance.now(),
        n = frames()
      const fps = Math.round((1000 * (n - previous)) / (now - lastTime))
      const curr = engine?.levels?.[engine.currentLevel]
      setStats({
        w: el.videoWidth,
        h: el.videoHeight,
        fps,
        rate: streamRate.current || curr?.bitrate || 0,
      })
      previous = n
      lastTime = now
    }, 1000)
    return () => {
      clearTimeout(stall)
      clearTimeout(hide)
      clearInterval(timer)
      for (const [target, event, fn] of events) target.removeEventListener(event, fn)
    }
  }, [engine, video])
  useEffect(() => {
    setMode(-1)
    manual.current = -1
    setStats({})
    streamRate.current = 0
    setLevels([])
    setFallback(false)
    if (!engine) return
    const update = () => {
      const options = engine.levels
        .map((v, id) => ({ id, height: v.height, width: v.width, rate: v.bitrate }))
        .sort((a, b) => b.height - a.height || b.rate - a.rate)
      const id = choose(options, localStorage.getItem(key) || 'auto')
      setLevels(options)
      manual.current = id
      setMode(id)
      if (id >= 0) engine.nextLevel = id
    }
    const measured = (_, data) => {
      const f = data.frag
      if (f.type === 'main' && f.duration && f.stats.total)
        streamRate.current = (8 * f.stats.total) / f.duration
    }
    const { Events } = engine.constructor
    if (engine.levels.length) update()
    engine.on(Events.MANIFEST_PARSED, update)
    engine.on(Events.FRAG_CHANGED, measured)
    return () => {
      engine.off(Events.MANIFEST_PARSED, update)
      engine.off(Events.FRAG_CHANGED, measured)
    }
  }, [engine])
  const multi = levels.length > 1
  const size = stats.h ? stats.h + 'p' : '原画'
  return (
    <div className={'quality ' + (menu || visible ? 'visible' : '')} ref={panel}>
      {menu && (
        <div className="qualityMenu">
          <strong>清晰度</strong>
          <p>
            {stats.h ? stats.w + ' × ' + stats.h : '读取中'}
            {stats.fps > 0 ? ' · ' + stats.fps + ' fps' : ''}
            {stats.rate > 0 ? ' · 约 ' + rateLabel(stats.rate) : ''}
          </p>
          {multi ? (
            <>
              <button onClick={() => switchTo(-1, 'auto')}>自动调整{mode < 0 && <Check />}</button>
              <button onClick={() => switchTo(levels[0].id, 'best')}>
                优先最高画质{mode >= 0 && prefer === 'best' && <Check />}
              </button>
              {levels.map((v) => (
                <button key={v.id} onClick={() => switchTo(v.id, v.height ? String(v.height) : 'auto')}>
                  {label(v)} <small>{v.rate ? rateLabel(v.rate) : ''}</small>
                  {v.id === mode && prefer !== 'best' && <Check />}
                </button>
              ))}
              <small>
                {fallback ? '当前网络卡顿，已暂时切回自动。' : '记住画质偏好，遇到持续卡顿时自动降档。'}
              </small>
            </>
          ) : (
            <small>这条线路只提供一种画质。</small>
          )}
        </div>
      )}
      <button aria-label="清晰度" aria-expanded={menu} onClick={() => setMenu(!menu)}>
        <Settings2 />
        {multi ? description + (stats.h && mode < 0 ? ' · ' + size : '') : size}
      </button>
      <button
        aria-label={full ? '退出全屏' : '全屏'}
        onClick={() =>
          full ? document.exitFullscreen() : video.current.parentElement.requestFullscreen()
        }
      >
        {full ? <Minimize /> : <Maximize />}
      </button>
    </div>
  )
}
