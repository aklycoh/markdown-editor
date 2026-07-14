const { app, BrowserWindow, dialog, ipcMain, Menu, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { pathToFileURL } = require('url');
const { createDraftStore } = require('./draft-store');
const {
  atomicWriteFile,
  decodeDocument,
  defaultDocumentFormat,
  encodeDocument,
  normalizeFormat
} = require('./file-utils');

if (process.env.MARKDOWN_EDITOR_SMOKE_USER_DATA) {
  app.setPath('userData', process.env.MARKDOWN_EDITOR_SMOKE_USER_DATA);
}

let mainWindow;
let isDocumentModified = false;
let allowWindowClose = false;
let cachedAutoUpdater;
let draftStore;
let documentWatcher;
let watchedFilePath;
let watchNotificationTimer;

function showOperationError(title, error) {
  dialog.showErrorBox(title, error.message || String(error));
}

function getAutoUpdater() {
  if (cachedAutoUpdater !== undefined) {
    return cachedAutoUpdater;
  }

  try {
    cachedAutoUpdater = require('electron-updater').autoUpdater;
  } catch (error) {
    console.warn('electron-updater is unavailable:', error.message);
    cachedAutoUpdater = null;
  }

  return cachedAutoUpdater;
}

function documentBaseUrl(filePath) {
  if (!filePath) {
    return null;
  }

  return pathToFileURL(`${path.dirname(filePath)}${path.sep}`).href;
}

function ensureMarkdownExtension(filePath) {
  return path.extname(filePath) ? filePath : `${filePath}.md`;
}

function isSafeExternalUrl(url) {
  try {
    return ['http:', 'https:', 'mailto:'].includes(new URL(url).protocol);
  } catch {
    return false;
  }
}

function openExternalUrl(url) {
  if (!isSafeExternalUrl(url)) {
    return false;
  }

  shell.openExternal(url).catch((error) => {
    console.error('Failed to open external URL:', error);
  });
  return true;
}

function stopDocumentWatcher() {
  clearTimeout(watchNotificationTimer);
  watchNotificationTimer = null;
  if (documentWatcher) {
    documentWatcher.close();
    documentWatcher = null;
  }
  watchedFilePath = null;
}

function watchDocument(filePath) {
  stopDocumentWatcher();
  watchedFilePath = filePath;
  try {
    documentWatcher = fs.watch(filePath, { persistent: false }, () => {
      clearTimeout(watchNotificationTimer);
      watchNotificationTimer = setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed() && watchedFilePath === filePath) {
          mainWindow.webContents.send('file-changed-externally', { filePath });
        }
      }, 250);
    });
    documentWatcher.on('error', (error) => {
      console.warn('Document watcher stopped:', error.message);
      stopDocumentWatcher();
    });
  } catch (error) {
    console.warn('Unable to watch document:', error.message);
    stopDocumentWatcher();
  }
}

async function openDocument(filePath) {
  const buffer = await fs.promises.readFile(filePath);
  const { content, format } = decodeDocument(buffer);
  mainWindow.webContents.send('file-opened', {
    filePath,
    content,
    format,
    baseUrl: documentBaseUrl(filePath)
  });
  watchDocument(filePath);
  return { success: true, filePath, format };
}

async function saveDocument(filePath, content, format) {
  const normalizedFormat = normalizeFormat(format);
  const buffer = encodeDocument(content, normalizedFormat);
  stopDocumentWatcher();
  await atomicWriteFile(filePath, buffer);
  watchDocument(filePath);
  isDocumentModified = false;
  mainWindow.setTitle(`Markdown Editor - ${path.basename(filePath)}`);
  return {
    success: true,
    filePath,
    format: normalizedFormat,
    baseUrl: documentBaseUrl(filePath)
  };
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
      nodeIntegration: false,
      sandbox: true
    },
    title: 'Markdown Editor'
  });

  if (process.env.MARKDOWN_EDITOR_SMOKE_TEST === '1') {
    mainWindow.webContents.once('did-fail-load', (event, errorCode, errorDescription) => {
      console.error(`Smoke test load failed (${errorCode}): ${errorDescription}`);
      app.exit(1);
    });
    mainWindow.webContents.once('did-finish-load', async () => {
      try {
        const ready = await mainWindow.webContents.executeJavaScript(
          'Boolean(window.electronAPI && document.querySelector(".cm-editor") && document.getElementById("preview-content"))'
        );
        app.exit(ready ? 0 : 1);
      } catch (error) {
        console.error('Smoke test renderer check failed:', error);
        app.exit(1);
      }
    });
  }

  mainWindow.loadFile(path.join(__dirname, '..', 'src', 'index.html'));
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    openExternalUrl(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url !== mainWindow.webContents.getURL()) {
      event.preventDefault();
      openExternalUrl(url);
    }
  });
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
      await draftStore.clear().catch((error) => {
        console.warn('Failed to clear discarded recovery draft:', error.message);
      });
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
              message: `Markdown Editor v${app.getVersion()}`,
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

    return await openDocument(result.filePaths[0]);
  } catch (err) {
    showOperationError('打开文件失败', err);
    return { success: false, error: err.message };
  }
}

ipcMain.handle('open-file', handleOpenFile);
ipcMain.handle('open-file-path', async (event, filePath) => {
  try {
    if (typeof filePath !== 'string' || !filePath) {
      return { success: false, error: '无效的文件路径' };
    }
    return await openDocument(filePath);
  } catch (err) {
    showOperationError('打开文件失败', err);
    return { success: false, error: err.message };
  }
});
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
    stopDocumentWatcher();
    mainWindow.setTitle('Markdown Editor');
  }
});

ipcMain.handle('save-file', async (event, { filePath, content, format }) => {
  try {
    if (filePath) {
      return await saveDocument(filePath, content, format);
    }
    // No path, trigger save-as
    const result = await dialog.showSaveDialog(mainWindow, {
      defaultPath: '未命名.md',
      filters: [
        { name: 'Markdown', extensions: ['md'] },
        { name: '所有文件', extensions: ['*'] }
      ]
    });
    if (!result.canceled) {
      return await saveDocument(
        ensureMarkdownExtension(result.filePath),
        content,
        format || defaultDocumentFormat()
      );
    }
    return { success: false };
  } catch (err) {
    showOperationError('保存文件失败', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('save-file-as', async (event, { content, format, filePath }) => {
  try {
    const result = await dialog.showSaveDialog(mainWindow, {
      defaultPath: filePath || '未命名.md',
      filters: [
        { name: 'Markdown', extensions: ['md'] },
        { name: '所有文件', extensions: ['*'] }
      ]
    });
    if (!result.canceled) {
      return await saveDocument(
        ensureMarkdownExtension(result.filePath),
        content,
        format || defaultDocumentFormat()
      );
    }
    return { success: false };
  } catch (err) {
    showOperationError('另存为失败', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('get-default-document-format', () => defaultDocumentFormat());
ipcMain.handle('get-document-base-url', (event, filePath) => {
  if (typeof filePath !== 'string' || !filePath) {
    return { success: false };
  }
  return { success: true, baseUrl: documentBaseUrl(filePath) };
});
ipcMain.handle('get-recovery-draft', () => draftStore.get());
ipcMain.handle('save-recovery-draft', async (event, draft) => {
  try {
    return await draftStore.save(draft);
  } catch (error) {
    console.warn('Failed to save recovery draft:', error.message);
    return { success: false, error: error.message };
  }
});
ipcMain.handle('clear-recovery-draft', async () => {
  try {
    return await draftStore.clear();
  } catch (error) {
    console.warn('Failed to clear recovery draft:', error.message);
    return { success: false, error: error.message };
  }
});
ipcMain.handle('open-external', (event, url) => ({ success: openExternalUrl(url) }));

ipcMain.handle('export-pdf', async (event, { html }) => {
  let pdfWindow;
  let temporaryHtmlPath;
  try {
    const result = await dialog.showSaveDialog(mainWindow, {
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
      defaultPath: 'document.pdf'
    });
    if (result.canceled) {
      return { success: false };
    }

    const printCss = await fs.promises.readFile(
      path.join(__dirname, '..', 'src', 'print.css'),
      'utf8'
    );
    temporaryHtmlPath = path.join(
      os.tmpdir(),
      `markdown-editor-pdf-${process.pid}-${Date.now()}.html`
    );
    const fullHtml = `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: file: http: https:; font-src data:">
<style>${printCss}</style></head><body>${html}</body></html>`;
    await atomicWriteFile(temporaryHtmlPath, Buffer.from(fullHtml, 'utf8'));

    pdfWindow = new BrowserWindow({
      width: 800,
      height: 600,
      show: false,
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
    });
    await pdfWindow.loadFile(temporaryHtmlPath);
    await pdfWindow.webContents.executeJavaScript(`Promise.race([
      Promise.all(Array.from(document.images).map((image) => image.complete
        ? Promise.resolve()
        : new Promise((resolve) => {
            image.addEventListener('load', resolve, { once: true });
            image.addEventListener('error', resolve, { once: true });
          }))),
      new Promise((resolve) => setTimeout(resolve, 5000))
    ])`);
    const pdfData = await pdfWindow.webContents.printToPDF({
      printBackground: true,
      margins: { top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 }
    });
    await atomicWriteFile(result.filePath, pdfData);
    return { success: true, filePath: result.filePath };
  } catch (err) {
    showOperationError('导出 PDF 失败', err);
    return { success: false, error: err.message };
  } finally {
    if (pdfWindow && !pdfWindow.isDestroyed()) {
      pdfWindow.destroy();
    }
    if (temporaryHtmlPath) {
      await fs.promises.rm(temporaryHtmlPath, { force: true }).catch(() => {});
    }
  }
});

// Auto-updater setup
function setupAutoUpdater() {
  if (!app.isPackaged) {
    console.info('Auto-updater disabled in development mode.');
    return;
  }

  const autoUpdater = getAutoUpdater();
  if (!autoUpdater) {
    return;
  }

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

  autoUpdater.checkForUpdatesAndNotify().catch((err) => {
    console.error('Failed to check for updates:', err);
  });
}

app.whenReady().then(() => {
  draftStore = createDraftStore(app.getPath('userData'));
  createWindow();
  setupAutoUpdater();
});

app.on('window-all-closed', () => {
  app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
