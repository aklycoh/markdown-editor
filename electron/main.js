const { app, BrowserWindow, dialog, ipcMain, Menu } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('path');
const fs = require('fs');

let mainWindow;
let isDocumentModified = false;
let allowWindowClose = false;

function showOperationError(title, error) {
  dialog.showErrorBox(title, error.message || String(error));
}

function createWindow() {
  allowWindowClose = false;
  isDocumentModified = false;

  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    },
    title: 'Markdown Editor'
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'src', 'index.html'));
  mainWindow.on('close', async (event) => {
    if (allowWindowClose || !isDocumentModified) {
      return;
    }

    event.preventDefault();
    const result = await dialog.showMessageBox(mainWindow, {
      type: 'warning',
      buttons: ['取消', '不保存并退出'],
      defaultId: 0,
      cancelId: 0,
      title: '未保存的更改',
      message: '当前文档已修改但未保存，确定要退出吗？',
      detail: '继续退出会丢失当前未保存的内容。'
    });

    if (result.response === 1) {
      allowWindowClose = true;
      mainWindow.close();
    }
  });

  const menu = Menu.buildFromTemplate([
    {
      label: '文件',
      submenu: [
        {
          label: '新建',
          accelerator: 'CmdOrCtrl+N',
          click: () => mainWindow.webContents.send('menu-new')
        },
        {
          label: '打开',
          accelerator: 'CmdOrCtrl+O',
          click: () => mainWindow.webContents.send('menu-open')
        },
        {
          label: '保存',
          accelerator: 'CmdOrCtrl+S',
          click: () => mainWindow.webContents.send('menu-save')
        },
        {
          label: '另存为',
          accelerator: 'CmdOrCtrl+Shift+S',
          click: () => mainWindow.webContents.send('menu-save-as')
        },
        {
          label: '关闭文档',
          accelerator: 'CmdOrCtrl+W',
          click: () => mainWindow.webContents.send('menu-close')
        },
        { type: 'separator' },
        {
          label: '导出 PDF',
          accelerator: 'CmdOrCtrl+P',
          click: () => mainWindow.webContents.send('menu-export-pdf')
        },
        { type: 'separator' },
        { label: '退出', role: 'quit' }
      ]
    },
    {
      label: '编辑',
      submenu: [
        { label: '撤销', role: 'undo' },
        { label: '重做', role: 'redo' },
        { type: 'separator' },
        { label: '剪切', role: 'cut' },
        { label: '复制', role: 'copy' },
        { label: '粘贴', role: 'paste' },
        { label: '全选', role: 'selectAll' }
      ]
    },
    {
      label: '视图',
      submenu: [
        { label: '切换开发者工具', role: 'toggleDevTools' },
        { label: '全屏', role: 'togglefullscreen' }
      ]
    },
    {
      label: '帮助',
      submenu: [
        {
          label: 'Markdown 语法参考',
          accelerator: 'F1',
          click: () => mainWindow.webContents.send('menu-help-syntax')
        },
        { type: 'separator' },
        {
          label: '关于',
          click: () => {
            const { dialog: d } = require('electron');
            d.showMessageBox(mainWindow, {
              type: 'info',
              title: '关于 Markdown Editor',
              message: 'Markdown Editor v1.0.0',
              detail: '一款轻量级的 Markdown 编辑器\n支持语法高亮、自动补全和实时预览'
            });
          }
        }
      ]
    }
  ]);
  Menu.setApplicationMenu(menu);
}

async function handleOpenFile() {
  try {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile'],
      filters: [
        { name: 'Markdown', extensions: ['md', 'markdown', 'txt'] },
        { name: '所有文件', extensions: ['*'] }
      ]
    });

    if (result.canceled || result.filePaths.length === 0) {
      return { success: false, canceled: true };
    }

    const filePath = result.filePaths[0];
    const content = fs.readFileSync(filePath, 'utf-8');
    mainWindow.webContents.send('file-opened', { filePath, content });
    return { success: true, filePath };
  } catch (err) {
    showOperationError('打开文件失败', err);
    return { success: false, error: err.message };
  }
}

ipcMain.handle('open-file', handleOpenFile);
ipcMain.on('set-dirty-state', (event, modified) => {
  isDocumentModified = Boolean(modified);
});
ipcMain.on('set-window-title', (event, filePath) => {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }

  if (filePath) {
    mainWindow.setTitle(`Markdown Editor - ${path.basename(filePath)}`);
  } else {
    mainWindow.setTitle('Markdown Editor');
  }
});

ipcMain.handle('save-file', async (event, { filePath, content }) => {
  try {
    if (filePath) {
      fs.writeFileSync(filePath, content, 'utf-8');
      isDocumentModified = false;
      mainWindow.setTitle(`Markdown Editor - ${path.basename(filePath)}`);
      return { success: true, filePath };
    }
    // No path, trigger save-as
    const result = await dialog.showSaveDialog(mainWindow, {
      filters: [
        { name: 'Markdown', extensions: ['md'] },
        { name: '所有文件', extensions: ['*'] }
      ]
    });
    if (!result.canceled) {
      fs.writeFileSync(result.filePath, content, 'utf-8');
      isDocumentModified = false;
      mainWindow.setTitle(`Markdown Editor - ${path.basename(result.filePath)}`);
      return { success: true, filePath: result.filePath };
    }
    return { success: false };
  } catch (err) {
    showOperationError('保存文件失败', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('save-file-as', async (event, { content }) => {
  try {
    const result = await dialog.showSaveDialog(mainWindow, {
      filters: [
        { name: 'Markdown', extensions: ['md'] },
        { name: '所有文件', extensions: ['*'] }
      ]
    });
    if (!result.canceled) {
      fs.writeFileSync(result.filePath, content, 'utf-8');
      isDocumentModified = false;
      mainWindow.setTitle(`Markdown Editor - ${path.basename(result.filePath)}`);
      return { success: true, filePath: result.filePath };
    }
    return { success: false };
  } catch (err) {
    showOperationError('另存为失败', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('export-pdf', async (event, { html }) => {
  try {
    const result = await dialog.showSaveDialog(mainWindow, {
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
      defaultPath: 'document.pdf'
    });
    if (result.canceled) {
      return { success: false };
    }

    const pdfWindow = new BrowserWindow({
      width: 800,
      height: 600,
      show: false,
      webPreferences: { contextIsolation: true, nodeIntegration: false }
    });

    const fullHtml = `<!DOCTYPE html>
<html><head><meta charset="UTF-8"><style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; color: #1a1a1a; padding: 32px 48px; line-height: 1.7; font-size: 15px; }
  h1, h2, h3, h4, h5, h6 { margin: 1.2em 0 0.6em; font-weight: 600; line-height: 1.3; }
  h1 { font-size: 2em; border-bottom: 1px solid #ddd; padding-bottom: 0.3em; }
  h2 { font-size: 1.5em; border-bottom: 1px solid #ddd; padding-bottom: 0.3em; }
  h3 { font-size: 1.25em; }
  p { margin: 0.8em 0; }
  a { color: #0366d6; text-decoration: none; }
  code { background: #f0f0f0; padding: 2px 6px; border-radius: 4px; font-family: Consolas, monospace; font-size: 0.9em; }
  pre { background: #f6f6f6; border: 1px solid #ddd; border-radius: 6px; padding: 16px; overflow-x: auto; margin: 1em 0; }
  pre code { background: none; padding: 0; font-size: 13px; }
  blockquote { border-left: 3px solid #999; padding: 0.5em 1em; margin: 1em 0; color: #555; background: #f9f9f9; }
  ul, ol { padding-left: 2em; margin: 0.8em 0; }
  li { margin: 0.3em 0; }
  table { width: 100%; border-collapse: collapse; margin: 1em 0; }
  th, td { border: 1px solid #ddd; padding: 8px 12px; text-align: left; }
  th { background: #f0f0f0; font-weight: 600; }
  tr:nth-child(even) { background: #fafafa; }
  hr { border: none; border-top: 1px solid #ddd; margin: 1.5em 0; }
  img { max-width: 100%; }
</style></head><body>${html}</body></html>`;

    await pdfWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(fullHtml));
    const pdfData = await pdfWindow.webContents.printToPDF({
      printBackground: true,
      margins: { top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 }
    });
    pdfWindow.destroy();

    fs.writeFileSync(result.filePath, pdfData);
    return { success: true, filePath: result.filePath };
  } catch (err) {
    showOperationError('导出 PDF 失败', err);
    return { success: false, error: err.message };
  }
});

// Auto-updater setup
function setupAutoUpdater() {
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('update-available', (info) => {
    dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: '发现新版本',
      message: `发现新版本 v${info.version}，正在后台下载...`,
      buttons: ['确定']
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: '更新就绪',
      message: `新版本 v${info.version} 已下载完成，重启应用即可完成更新。`,
      buttons: ['稍后重启', '立即重启'],
      defaultId: 1
    }).then((result) => {
      if (result.response === 1) {
        allowWindowClose = true;
        autoUpdater.quitAndInstall();
      }
    });
  });

  autoUpdater.on('error', (err) => {
    console.error('Auto-updater error:', err);
  });

  autoUpdater.checkForUpdatesAndNotify();
}

app.whenReady().then(() => {
  createWindow();
  setupAutoUpdater();
});

app.on('window-all-closed', () => {
  app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
