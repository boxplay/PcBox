import React, { useEffect, useState } from 'react'
import { ArrowRight, Layers3, Radio, X } from 'lucide-react'

export default function Presets({ active, apply, close }) {
  const [items, setItems] = useState([])
  const [pending, setPending] = useState('')
  const [error, setError] = useState('')
  const mounted = React.useRef(false)
  useEffect(() => {
    mounted.current = true
    window.tv
      .presets()
      .then(setItems)
      .catch((e) => setError(e.message))
    return () => {
      mounted.current = false
    }
  }, [])
  async function choose(item) {
    setError('')
    setPending(item.id)
    try {
      const config = await window.tv.importPreset(item.id)
      if (mounted.current) apply(config)
    } catch (e) {
      setError('导入失败，当前配置未更改。' + e.message)
    } finally {
      if (mounted.current) setPending('')
    }
  }
  return (
    <div className="shade presets">
      <section className="modal" role="dialog" aria-label="选择播放源" aria-modal="true">
        <div className="row">
          <h2>选择播放源</h2>
          <button className="bare" aria-label="关闭" onClick={close}>
            <X />
          </button>
        </div>
        <p>{active ? '点击即替换当前配置，保留收藏和观看历史。' : '点击即可导入，选择会保存在本机。'}</p>
        {items.map((item) => (
          <button className="preset" key={item.id} disabled={!!pending} onClick={() => choose(item)}>
            {item.name.includes('点播') ? <Layers3 /> : <Radio />}
            <div>
              <strong>{item.name}</strong>
              <small>
                {item.id === 'featured' ? '本地配置 · 4 个点播站和 6 个直播频道' : item.source}
              </small>
            </div>
            <div className="grow" />
            {pending === item.id ? '正在导入…' : <ArrowRight />}
          </button>
        ))}
        {error && (
          <div role="alert" className="error">
            {error}
          </div>
        )}
        <small>在线订阅会访问第三方服务，部分频道可能受地区限制。</small>
      </section>
    </div>
  )
}
