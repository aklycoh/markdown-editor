const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  openFile: () => ipcRenderer.invoke('open-file'),
  saveFile: (data) => ipcRenderer.invoke('save-file', data),
  saveFileAs: (data) => ipcRenderer.invoke('save-file-as', data),
  setDirtyState: (modified) => ipcRenderer.send('set-dirty-state', modified),
  setWindowTitle: (filePath) => ipcRenderer.send('set-window-title', filePath),
  onFileOpened: (callback) => ipcRenderer.on('file-opened', (event, data) => callback(data)),
  onMenuNew: (callback) => ipcRenderer.on('menu-new', () => callback()),
  onMenuOpen: (callback) => ipcRenderer.on('menu-open', () => callback()),
  onMenuSave: (callback) => ipcRenderer.on('menu-save', () => callback()),
  onMenuSaveAs: (callback) => ipcRenderer.on('menu-save-as', () => callback()),
  onMenuClose: (callback) => ipcRenderer.on('menu-close', () => callback()),
  onMenuHelpSyntax: (callback) => ipcRenderer.on('menu-help-syntax', () => callback())
});
