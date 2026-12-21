const { contextBridge, ipcRenderer } = require('electron')
const api = {}
for (const channel of ['config', 'file', 'browse', 'channels', 'player', 'media']) {
  api[channel] = async (...args) => {
    const result = await ipcRenderer.invoke(channel, ...args)
    if (result.error) throw Error(result.error)
    return result.value
  }
}
contextBridge.exposeInMainWorld('tv', api)
