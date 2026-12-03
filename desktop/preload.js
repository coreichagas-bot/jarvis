const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('jarvisDesktop', {
  openApp: n => ipcRenderer.invoke('openApp', n),
  listApps: () => ipcRenderer.invoke('listApps'),
  openExternal: u => ipcRenderer.invoke('openExternal', u),
  saveRecording: (buf, ext) => ipcRenderer.invoke('saveRecording', buf, ext),
  showFile: f => ipcRenderer.invoke('showFile', f),
  screenshot: save => ipcRenderer.invoke('screenshot', save),
  sysInfo: () => ipcRenderer.invoke('sysInfo'),
  cleanTemp: () => ipcRenderer.invoke('cleanTemp'),
  killProcess: (pid, name) => ipcRenderer.invoke('killProcess', pid, name),
  powerPlan: () => ipcRenderer.invoke('powerPlan'),
  autoStart: on => ipcRenderer.invoke('autoStart', on),
  notion: o => ipcRenderer.invoke('notion', o),
  volume: d => ipcRenderer.invoke('volume', d),
  media: k => ipcRenderer.invoke('media', k),
  openInChrome: u => ipcRenderer.invoke('openInChrome', u),
  saveFile: (text, name) => ipcRenderer.invoke('saveFile', text, name),
  ytSearch: q => ipcRenderer.invoke('ytSearch', q),
  onSummon: cb => ipcRenderer.on('summon', cb)
});
