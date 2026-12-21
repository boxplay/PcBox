import { version as appVersion } from '../package.json'
import React, { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  MonitorPlay,
  Radio,
  Heart,
  History,
  Database,
  Search,
  Play,
  FileUp,
  Link2,
  Plus,
  RotateCw,
  ChevronRight,
  ChevronLeft,
  Clapperboard,
  Check,
  Trash2,
  CircleAlert,
  Layers3,
  ArrowRight,
  X,
  Film,
  SatelliteDish,
} from 'lucide-react'
import Player from './Player'
import Presets from './Presets'
import './style.css'
const tv = window.tv
const tabs = [
  ['点播', MonitorPlay],
  ['直播', Radio],
  ['我的收藏', Heart],
  ['观看历史', History],
  ['数据源', Database],
]
const sample = {
  demo: true,
  video: { name: '暮色海岸', lines: [{ name: '本地', episodes: [{ name: '样片' }] }] },
}
const idOf = (x) => JSON.stringify([x.site.api, x.site.key, x.video.id])
const message = (e) => e.message || String(e)
function useSaved(key, initial) {
  const [v, set] = useState(() => JSON.parse(localStorage.getItem(key) || 'null') ?? initial)
  function update(next) {
    try {
      localStorage.setItem(key, JSON.stringify(next))
      set(next)
      return true
    } catch {
      alert('本地空间不足，请先清理历史记录或使用较小的配置。')
      return false
    }
  }
  return [v, update]
}
function Empty({ icon: Icon = Film, title, children }) {
  return (
    <div className="empty">
      <Icon size={34} />
      <h3>{title}</h3>
      {children}
    </div>
  )
}
function Poster({ v, open, sub, remove }) {
  const [broken, fail] = useState(false)
  return (
    <article className="poster">
      <button onClick={open} title={v.name}>
        <div className="cover">
          {v.pic && !broken ? (
            <img loading="lazy" src={v.pic} onError={() => fail(true)} />
          ) : (
            <>
              <Clapperboard size={32} />
              <b>{v.name}</b>
            </>
          )}
          {v.remark && <small>{v.remark}</small>}
          <i>
            <Play fill="currentColor" />
          </i>
        </div>
        <strong>{v.name}</strong>
        <span>{sub || v.year}</span>
      </button>
      {remove && (
        <button className="remove" title="移除" onClick={remove}>
          <X />
        </button>
      )}
    </article>
  )
}
function Importer({ apply, cancel, initial }) {
  const [text, setText] = useState(typeof initial === 'string' ? initial : ''),
    [waiting, setWaiting] = useState(false),
    [error, setError] = useState(''),
    [preview, setPreview] = useState(typeof initial === 'object' ? initial : null)
  async function load(value) {
    setWaiting(true)
    setError('')
    try {
      const c = await (value === null ? tv.file() : tv.config(value))
      if (c) setPreview(c)
    } catch (e) {
      setError(message(e))
    } finally {
      setWaiting(false)
    }
  }
  return (
    <div className="shade">
      <section className="modal">
        <div className="row">
          <h2>导入数据源</h2>
          <button className="bare" aria-label="关闭" onClick={cancel}>
            <X />
          </button>
        </div>
        <p>粘贴 TVBox 订阅地址、配置内容，或选择本地 JSON、M3U、TXT 文件。</p>
        <textarea
          autoFocus
          placeholder="https://…  或粘贴配置内容"
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setPreview(null)
          }}
        />
        <div className="row">
          <button disabled={waiting} onClick={() => load(null)}>
            <FileUp />
            选择文件
          </button>
          <button className="primary" disabled={waiting || !text.trim()} onClick={() => load(text)}>
            <Link2 />
            {waiting ? '读取中…' : '读取配置'}
          </button>
        </div>
        {error && <p className="error">{error}</p>}
        {preview && (
          <div className="preview">
            <h3>{preview.file || (preview.url ? new URL(preview.url).hostname : '粘贴的配置')}</h3>
            <p>
              {preview.sites.length} 个点播站 · {preview.lives.length} 个直播列表 ·{' '}
              {preview.skipped.length} 个不支持
            </p>
            {preview.urls.length > 0 && (
              <>
                <h4>选择子配置（{preview.urls.length}）</h4>
                <div className="sublist">
                  {preview.urls.map((u, i) => (
                    <button
                      title={u.url}
                      disabled={waiting}
                      key={i}
                      onClick={() => {
                        setText(u.url)
                        load(u.url)
                      }}
                    >
                      {u.name} <ChevronRight />
                    </button>
                  ))}
                </div>
              </>
            )}
            {preview.skipped.length > 0 && (
              <details>
                <summary>查看不支持的项目</summary>
                {preview.skipped.map((v, i) => (
                  <p key={i}>
                    {v.name} · {v.reason}
                  </p>
                ))}
              </details>
            )}
            {preview.sites.length + preview.lives.length > 0 && (
              <button className="primary full" disabled={waiting} onClick={() => apply(preview)}>
                <Check />
                应用并替换当前配置
              </button>
            )}
          </div>
        )}
        <small>仅导入可信来源。配置保存在本机，应用后可在数据源页面切换站点。</small>
      </section>
    </div>
  )
}
function App() {
  const [presetsOpen, showPresets] = useState(false)
  useEffect(() => {
    const unsubscribe = tv.onShowPresets(() => showPresets(true))
    tv.startup().then((requested) => {
      if (requested) showPresets(true)
    })
    return unsubscribe
  }, [])
  const [config, setConfig] = useSaved('sources', { sites: [], lives: [], skipped: [] })
  const [index, setStation] = useSaved('station', 0),
    [liv, setLiveList] = useSaved('live', 0)
  const [saved, setSaved] = useSaved('saved', []),
    [history, setHistory] = useSaved('history', [])
  const [tab, setTab] = useState(config.sites.length || !config.lives.length ? 0 : 1),
    [modal, setModal] = useState(null)
  const [view, setView] = useState({}),
    [data, setData] = useState({}),
    [cats, setCategories] = useState([]),
    [keyword, setKeyword] = useState(''),
    [group, setGroup] = useState('全部')
  const [playing, setPlaying] = useState(null),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(''),
    [changed, setRevision] = useState(0)
  const generation = useRef(0),
    main = useRef()
  const site = config.sites[index] || config.sites[0],
    list = config.lives[liv] || config.lives[0]
  const active = site || list
  const groups = ['全部', ...new Set(data.channels?.map((c) => c.group))]
  const filtered = data.channels?.filter(
    (c) =>
      (group === '全部' || c.group === group) && c.name.toLowerCase().includes(keyword.toLowerCase()),
  )
  const page = view.page || 1
  function go(n) {
    setTab(n)
    setKeyword('')
    setGroup('全部')
    setView({})
    setError('')
    main.current.scrollTop = 0
  }
  function select(i) {
    setStation(i)
    setCategories([])
    go(0)
  }
  function selectLive(i) {
    setLiveList(i)
    go(1)
  }
  function apply(c) {
    if (!setConfig({ ...c, urls: [] })) return
    showPresets(false)
    setPlaying(null)
    setStation(0)
    setLiveList(0)
    setCategories([])
    setModal(null)
    go(c.sites.length || !c.lives.length ? 0 : 1)
  }
  const choosePreset = (
    <button className="primary" onClick={() => showPresets(true)}>
      <Layers3 />
      一键导入
    </button>
  )
  const add = (
    <button onClick={() => setModal('')}>
      <Plus />
      导入数据源
    </button>
  )
  useEffect(() => {
    const seq = ++generation.current
    setData({})
    setError('')
    setLoading(false)
    main.current.scrollTop = 0
    async function fetchData() {
      if (tab === 0 && site) {
        const action = view.keyword ? 'search' : view.id ? 'category' : 'home'
        let d = await tv.browse(site, action, view)
        if (seq !== generation.current) return
        if (action === 'home') {
          setCategories(d.categories)
          if (!d.items.length && d.categories.length) {
            setView({ id: d.categories[0].id })
            return
          }
        }
        setData(d)
      } else if (tab === 1 && list) {
        const channels = await tv.channels(list)
        if (seq === generation.current) setData({ channels })
      }
    }
    setLoading(true)
    fetchData()
      .catch((e) => {
        if (seq === generation.current) setError(message(e))
      })
      .finally(() => {
        if (seq === generation.current) setLoading(false)
      })
  }, [tab, view, site, list, changed])
  async function open(video, station = site) {
    const seq = ++generation.current
    setLoading(true)
    setError('')
    try {
      const old = history.find((x) => idOf(x) === idOf({ video, site: station }))
      let item = video
      if (!video.lines.length) {
        const result = await tv.browse(station, 'detail', { id: video.id })
        item = result.items.find((x) => x.id === video.id) || result.items[0]
      }
      if (seq !== generation.current) return
      if (!item?.lines.length) throw Error('没有可播放线路')
      const resume = item.lines[old?.line]?.episodes[old?.ep]
        ? { line: old.line, ep: old.ep, time: old.time }
        : {
            line: Math.max(
              0,
              item.lines.findIndex(
                (route) => /m3u8/i.test(route.name) || /\.m3u8\b/i.test(route.episodes[0]?.id),
              ),
            ),
          }
      setPlaying({ site: station, video: item, ...resume })
    } catch (e) {
      if (seq === generation.current) setError(message(e))
    } finally {
      if (seq === generation.current) setLoading(false)
    }
  }
  function watchLive(c) {
    setPlaying({
      live: true,
      site: { name: c.group },
      video: {
        name: c.name,
        lines: c.streams.map((v, i) => ({ name: '线路 ' + (i + 1), episodes: [v] })),
      },
    })
  }
  const liked = playing && !playing.demo && !playing.live && saved.some((s) => idOf(s) === idOf(playing))
  const save = (x) => setHistory([x, ...history.filter((v) => idOf(v) !== idOf(x))].slice(0, 100))
  const toggle = () =>
    setSaved(liked ? saved.filter((v) => idOf(v) !== idOf(playing)) : [playing, ...saved])
  const collection = tab === 2 ? saved : history
  const welcome = tab === 0 && !active
  return (
    <>
      <nav>
        <div className="brand">
          <span>
            <Play fill="currentColor" size={21} />
          </span>
          TVBox
        </div>
        {tabs.map(([name, Icon], i) => (
          <React.Fragment key={name}>
            {i === 2 && <div className="divider" />}
            <button className={tab === i ? 'active' : ''} onClick={() => go(i)}>
              <Icon />
              {name}
            </button>
          </React.Fragment>
        ))}
        <div className="grow" />
        <div className="foot">
          TVBox Desktop <small>v{appVersion}</small>
        </div>
      </nav>
      <main ref={main}>
        <header>
          <h2>{tabs[tab][0]}</h2>
          {((tab === 0 && site) || (tab === 1 && list)) && (
            <>
              <select
                aria-label="切换来源"
                value={tab ? liv : index}
                onChange={(e) => (tab ? selectLive(+e.target.value) : select(+e.target.value))}
              >
                {(tab ? config.lives : config.sites).map((v, i) => (
                  <option key={i} value={i}>
                    {v.name}
                  </option>
                ))}
              </select>
              <button className="bare" title="刷新" onClick={() => setRevision(changed + 1)}>
                <RotateCw />
              </button>
            </>
          )}
          <div className="grow" />
          {((tab === 0 && site) || (tab === 1 && list)) && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (tab === 0) setView(keyword.trim() ? { keyword: keyword.trim() } : {})
              }}
            >
              <Search />
              <input
                type="search"
                disabled={tab === 0 && !site?.searchable}
                value={keyword}
                placeholder={tab ? '筛选频道' : site.searchable ? '搜索本站影片' : '本站已禁用搜索'}
                onChange={(e) => {
                  setKeyword(e.target.value)
                  if (!e.target.value && view.keyword) setView({})
                }}
              />
            </form>
          )}
          {tab === 4 && (
            <>
              {choosePreset}
              {add}
            </>
          )}
          {tab === 3 && history.length > 0 && (
            <button
              onClick={() => {
                if (confirm('清空全部观看历史？')) setHistory([])
              }}
            >
              <Trash2 />
              清空历史
            </button>
          )}
        </header>
        {welcome && (
          <>
            <section className="hero">
              <div className="tag">
                <span /> TVBOX DESKTOP
              </div>
              <h1>你的桌面影院</h1>
              <p>
                导入 TVBox 配置，浏览影片和直播频道。
                <br />
                也可以先播放本地样片，检查画面和声音。
              </p>
              <div className="wrap">
                {choosePreset}
                {add}
                <button className="glass" onClick={() => setPlaying(sample)}>
                  <Play fill="currentColor" />
                  播放样片
                </button>
              </div>
              <small>暮色海岸　/　00:16</small>
            </section>
            <h3 className="sectionTitle">快速开始</h3>
            <div className="quick">
              {[
                [Link2, '订阅地址', '粘贴 TVBox 链接或 JSON'],
                [FileUp, '本地配置', '从电脑选择配置文件'],
                [SatelliteDish, '直播列表', '导入 M3U 或 TXT 频道'],
              ].map(([Icon, name, sub], i) => (
                <button
                  key={name}
                  onClick={async () => {
                    if (i !== 1) return setModal('')
                    try {
                      const c = await tv.file()
                      if (c) setModal(c)
                    } catch (e) {
                      setError(message(e))
                    }
                  }}
                >
                  <Icon size={25} />
                  <strong>{name}</strong>
                  <span>{sub}</span>
                  <ArrowRight />
                </button>
              ))}
            </div>
          </>
        )}
        {tab === 0 && site && (
          <div className="wrap filters">
            <button className={!view.keyword && !view.id ? 'on' : ''} onClick={() => go(0)}>
              推荐
            </button>
            {cats.map((c, i) => (
              <button
                key={i}
                className={view.id === c.id ? 'on' : ''}
                onClick={() => {
                  setView({ id: c.id })
                  setKeyword('')
                }}
              >
                {c.name}
              </button>
            ))}
          </div>
        )}
        {view.keyword && <h3>“{view.keyword}” 的搜索结果</h3>}
        {error && (
          <div className="error">
            <CircleAlert />
            {error}
            <button
              onClick={() => {
                setError('')
                setRevision(changed + 1)
              }}
            >
              重新载入
            </button>
          </div>
        )}
        {loading && <div className="loading">正在载入…</div>}
        {!loading && !error && tab === 0 && site && (
          <>
            {data.items?.length ? (
              <div className="grid">
                {data.items.map((v, i) => (
                  <Poster key={v.id + i} v={v} open={() => open(v)} />
                ))}
              </div>
            ) : (
              <Empty title="没有找到影片" />
            )}
            {(view.id || view.keyword) && data.pages > 1 && (
              <div className="pager">
                <button disabled={page <= 1} onClick={() => setView({ ...view, page: page - 1 })}>
                  <ChevronLeft />
                  上一页
                </button>
                {page} / {data.pages}
                <button
                  disabled={page >= data.pages}
                  onClick={() => setView({ ...view, page: page + 1 })}
                >
                  下一页
                  <ChevronRight />
                </button>
              </div>
            )}
          </>
        )}
        {tab === 1 && list && data.channels && (
          <>
            <div className="wrap filters">
              {groups.map((g) => (
                <button key={g} className={g === group ? 'on' : ''} onClick={() => setGroup(g)}>
                  {g}
                </button>
              ))}
            </div>
            {!filtered.length && <Empty icon={Radio} title="没有匹配的频道" />}
            <div className="channels">
              {filtered.map((c, i) => (
                <button key={i} onClick={() => watchLive(c)}>
                  <Radio />
                  <div>
                    <strong>{c.name}</strong>
                    <small>
                      {c.group} · {c.streams.length} 条线路
                    </small>
                  </div>
                </button>
              ))}
            </div>
          </>
        )}
        {((tab === 1 && !list) || (tab === 0 && !site && active)) && (
          <Empty icon={Database} title={tab ? '当前没有直播列表' : '当前没有点播站'}>
            {add}
          </Empty>
        )}
        {(tab === 2 || tab === 3) &&
          (collection.length ? (
            <div className="grid">
              {collection.map((x) => (
                <Poster
                  key={idOf(x)}
                  v={x.video}
                  open={() => open(x.video, x.site)}
                  sub={
                    tab === 2
                      ? x.site.name
                      : x.video.lines[x.line].episodes[x.ep].name +
                        ' · ' +
                        Math.floor(x.time / 60) +
                        ':' +
                        String(x.time % 60).padStart(2, '0')
                  }
                  remove={() => (tab === 2 ? setSaved : setHistory)(collection.filter((y) => y !== x))}
                />
              ))}
            </div>
          ) : (
            <Empty icon={tabs[tab][1]} title={tab === 2 ? '还没有收藏的影片' : '还没有观看记录'} />
          ))}
        {tab === 4 &&
          (active ? (
            <>
              <section className="info">
                <Layers3 />
                <div>
                  <h3>
                    {config.preset ||
                      config.file ||
                      (config.url ? new URL(config.url).hostname : '本地配置')}
                  </h3>
                  <span>
                    {config.sites.length} 个点播站 · {config.lives.length} 个直播列表 ·{' '}
                    {config.skipped.length} 个不支持
                  </span>
                </div>
                <div className="grow" />
                {config.url && <button onClick={() => setModal(config.url)}>更新订阅</button>}
                <button
                  onClick={() => {
                    if (confirm('移除当前配置？已有收藏和历史将保留。'))
                      apply({ sites: [], lives: [], skipped: [] })
                  }}
                >
                  移除
                </button>
              </section>
              {[config.sites, config.lives].map(
                (arr, t) =>
                  arr.length > 0 && (
                    <section key={t}>
                      <h3>{t ? '直播列表' : '点播站'}</h3>
                      <div className="channels">
                        {arr.map((s, i) => (
                          <button key={i} onClick={() => (t ? selectLive(i) : select(i))}>
                            {s.name}
                            <small>{t ? '直播' : { 0: 'XML', 1: 'JSON', 4: 'T4' }[s.type]}</small>
                          </button>
                        ))}
                      </div>
                    </section>
                  ),
              )}
              {!!config.skipped.length && (
                <details>
                  <summary>未启用的项目（{config.skipped.length}）</summary>
                  {config.skipped.map((v, i) => (
                    <p key={i}>
                      {v.name} · {v.reason}
                    </p>
                  ))}
                </details>
              )}
            </>
          ) : (
            <Empty icon={Database} title="尚未导入配置">
              <p>支持 XML、JSON、T4 远程接口和直播列表。暂不运行 Spider 插件。</p>
            </Empty>
          ))}
      </main>
      {modal !== null && <Importer initial={modal} apply={apply} cancel={() => setModal(null)} />}
      {presetsOpen && <Presets active={!!active} apply={apply} close={() => showPresets(false)} />}
      {playing && (
        <Player
          entry={playing}
          close={() => setPlaying(null)}
          toggle={toggle}
          liked={liked}
          save={save}
        />
      )}
    </>
  )
}
createRoot(document.getElementById('root')).render(<App />)
