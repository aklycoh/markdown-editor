const { app, BrowserWindow, dialog, ipcMain, Menu } = require('electron');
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
    mainWindow.setTitle(`Markdown Editor - ${path.basename(filePath)}`);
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

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
