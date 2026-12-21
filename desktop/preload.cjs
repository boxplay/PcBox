const { contextBridge, ipcRenderer } = require('electron')
const api = {
  onShowPresets(callback) {
    const listener = () => callback()
    ipcRenderer.on('show-presets', listener)
    return () => ipcRenderer.removeListener('show-presets', listener)
  },
}
for (const channel of [
  'startup',
  'presets',
  'importPreset',
  'config',
  'file',
  'browse',
  'channels',
  'player',
  'media',
]) {
  api[channel] = async (...args) => {
    const result = await ipcRenderer.invoke(channel, ...args)
    if (result.error) throw Error(result.error)
    return result.value
  }
}
contextBridge.exposeInMainWorld('tv', api)
