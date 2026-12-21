const fs = require('node:fs/promises')
const path = require('node:path')
const { parseConfig, web } = require('./sources.cjs')

function presetStore(directory, fetchConfig) {
  async function manifest() {
    const entries = JSON.parse(await fs.readFile(path.join(directory, 'presets.json'), 'utf8'))
    const ids = new Set()
    if (!Array.isArray(entries) || !entries.length) throw Error('预设列表为空')
    for (const item of entries) {
      const { id, name, url, file } = item
      if (!/^[a-z][a-z0-9-]*$/.test(id || '') || ids.has(id) || typeof name !== 'string' || !name.trim())
        throw Error('预设名称或编号有误')
      if (!!url === !!file || (url ? !web(url) : !/^[a-z0-9_-]+\.json$/i.test(file)))
        throw Error(name + ' 的地址或文件名有误')
      ids.add(id)
    }
    return entries
  }
  return {
    async presets() {
      return (await manifest()).map(({ id, name, url, file }) => ({
        id,
        name,
        source: url ? new URL(url).hostname : file,
      }))
    },
    async importPreset(id) {
      const item = (await manifest()).find((x) => x.id === id)
      if (!item) throw Error('找不到所选预设，请重新打开选择窗口')
      const data = item.url
        ? await fetchConfig(item.url)
        : parseConfig(await fs.readFile(path.join(directory, item.file), 'utf8'))
      if (!data.sites.length && !data.lives.length) throw Error('预设中没有可用的点播或直播配置')
      return { ...data, preset: item.name, file: item.file }
    },
  }
}
module.exports = { presetStore }
