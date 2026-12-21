import React, { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

// Each origin owns its page and errors. A slow response must not hold up other results.
export default function SearchResults({ sites, keyword, render }) {
  const [rows, setRows] = useState([])
  const [filter, setFilter] = useState(-1)
  const [pages, setPages] = useState({})
  const sources = sites.filter((s) => s.searchable && !s.adapter)
  useEffect(() => {
    let stop = false,
      cursor = 0
    const list = sites.filter((s) => s.searchable && !s.adapter)
    setRows([])
    async function worker() {
      while (!stop && cursor < list.length) {
        const i = cursor++
        let row
        try {
          const r = await window.tv.browse(list[i], 'search', { keyword, page: 1 })
          row = { items: r.items, total: r.pages, page: 1 }
        } catch (e) {
          row = { error: e.message, items: [] }
        }
        if (!stop) setRows((old) => ({ ...old, [i]: row }))
      }
    }
    for (let i = 0; i < Math.min(4, list.length); i++) worker()
    return () => {
      stop = true
    }
  }, [sites, keyword])
  async function change(i, page) {
    setPages((old) => ({ ...old, [i]: true }))
    try {
      const r = await window.tv.browse(sources[i], 'search', { keyword, page })
      setRows((old) => ({ ...old, [i]: { items: r.items, total: r.pages, page } }))
    } catch (e) {
      setRows((old) => ({ ...old, [i]: { ...old[i], error: e.message } }))
    } finally {
      setPages((old) => ({ ...old, [i]: false }))
    }
  }
  if (!sources.length) return <p>没有可搜索的点播站。请重新导入配置并选择搭配的搜索源。</p>
  const count = Object.keys(rows).length
  return (
    <section className="results">
      <div className="wrap filters">
        <button className={filter === -1 ? 'on' : ''} onClick={() => setFilter(-1)}>
          全部来源 {count}/{sources.length}
        </button>
        {sources.map((s, i) => (
          <button key={i} onClick={() => setFilter(i)} className={filter === i ? 'on' : ''}>
            {s.name} · {rows[i]?.error ? '异常' : (rows[i]?.items.length ?? '…')}
          </button>
        ))}
      </div>
      {sources.map((s, i) => {
        const r = rows[i]
        if (filter !== -1 && filter !== i) return null
        if (
          r &&
          !r.error &&
          filter === -1 &&
          !r.items.length &&
          Object.values(rows).some((x) => x.items.length)
        )
          return null
        if (!r) return filter === i ? <p key={i}>正在搜索 {s.name}…</p> : null
        return (
          <section key={i} className="sourceGroup">
            <div className="row">
              <h3>{s.name}</h3>
              {r.total > 1 && (
                <div className="wrap">
                  <button disabled={pages[i] || r.page <= 1} onClick={() => change(i, r.page - 1)}>
                    <ChevronLeft />
                  </button>
                  {r.page} / {r.total}
                  <button disabled={pages[i] || r.page >= r.total} onClick={() => change(i, r.page + 1)}>
                    <ChevronRight />
                  </button>
                </div>
              )}
            </div>
            {r.error ? (
              <p>
                {r.error}{' '}
                <button disabled={pages[i]} onClick={() => change(i, r.page || 1)}>
                  重试
                </button>
              </p>
            ) : !r.items.length ? (
              <p>本站暂无匹配影片</p>
            ) : null}
            <div className="grid">{r.items.map((v, j) => render(v, s, j))}</div>
          </section>
        )
      })}
    </section>
  )
}
