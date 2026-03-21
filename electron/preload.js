const { contextBridge, ipcRenderer } = require('electron');

function onChannel(channel, callback) {
  const listener = (event, ...args) => callback(...args);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('electronAPI', {
  openFile: () => ipcRenderer.invoke('open-file'),
  saveFile: (data) => ipcRenderer.invoke('save-file', data),
  saveFileAs: (data) => ipcRenderer.invoke('save-file-as', data),
  exportPDF: (data) => ipcRenderer.invoke('export-pdf', data),
  setDirtyState: (modified) => ipcRenderer.send('set-dirty-state', modified),
  setWindowTitle: (filePath) => ipcRenderer.send('set-window-title', filePath),
  onFileOpened: (callback) => onChannel('file-opened', callback),
  onMenuNew: (callback) => onChannel('menu-new', callback),
  onMenuOpen: (callback) => onChannel('menu-open', callback),
  onMenuSave: (callback) => onChannel('menu-save', callback),
  onMenuSaveAs: (callback) => onChannel('menu-save-as', callback),
  onMenuClose: (callback) => onChannel('menu-close', callback),
  onMenuExportPDF: (callback) => onChannel('menu-export-pdf', callback),
  onMenuHelpSyntax: (callback) => onChannel('menu-help-syntax', callback)
});
