import { createEditor, setEditorContent, getEditorContent } from './editor.js';
import { setupPreview } from './preview.js';

// State
let currentFilePath = null;
let isModified = false;
let editorView = null;
let preview = null;

// DOM elements
const editorPane = document.getElementById('editor-pane');
const previewContent = document.getElementById('preview-content');
const fileNameEl = document.getElementById('file-name');
const modifiedIndicator = document.getElementById('modified-indicator');
const statusText = document.getElementById('status-text');

// Create editor
editorView = createEditor(editorPane, (content) => {
  // On content change
  if (preview) {
    preview.debouncedUpdate();
  }
  setModified(true);
});

// Setup preview
preview = setupPreview(previewContent, () => getEditorContent(editorView));

// Divider drag to resize
const divider = document.getElementById('divider');
const mainContainer = document.querySelector('.main-container');

let isDragging = false;

divider.addEventListener('mousedown', (e) => {
  isDragging = true;
  divider.classList.add('dragging');
  document.body.style.cursor = 'col-resize';
  document.body.style.userSelect = 'none';
  e.preventDefault();
});

document.addEventListener('mousemove', (e) => {
  if (!isDragging) return;
  const containerRect = mainContainer.getBoundingClientRect();
  const ratio = (e.clientX - containerRect.left) / containerRect.width;
  const clamped = Math.max(0.2, Math.min(0.8, ratio));
  editorPane.style.flex = `0 0 ${clamped * 100}%`;
  document.getElementById('preview-pane').style.flex = `0 0 ${(1 - clamped) * 100 - 0.3}%`;
});

document.addEventListener('mouseup', () => {
  if (isDragging) {
    isDragging = false;
    divider.classList.remove('dragging');
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
  }
});

// Scroll sync (proportional)
const previewPane = document.getElementById('preview-pane');
let syncingScroll = false;

function setupScrollSync() {
  const editorScroller = editorPane.querySelector('.cm-scroller');
  if (!editorScroller) {
    requestAnimationFrame(setupScrollSync);
    return;
  }

  editorScroller.addEventListener('scroll', () => {
    if (syncingScroll) return;
    syncingScroll = true;
    const ratio = editorScroller.scrollTop / (editorScroller.scrollHeight - editorScroller.clientHeight || 1);
    previewPane.scrollTop = ratio * (previewPane.scrollHeight - previewPane.clientHeight);
    requestAnimationFrame(() => { syncingScroll = false; });
  });

  previewPane.addEventListener('scroll', () => {
    if (syncingScroll) return;
    syncingScroll = true;
    const ratio = previewPane.scrollTop / (previewPane.scrollHeight - previewPane.clientHeight || 1);
    editorScroller.scrollTop = ratio * (editorScroller.scrollHeight - editorScroller.clientHeight);
    requestAnimationFrame(() => { syncingScroll = false; });
  });
}

setupScrollSync();

// UI helpers
function setModified(modified) {
  isModified = modified;
  modifiedIndicator.classList.toggle('hidden', !modified);
  window.electronAPI.setDirtyState(modified);
}

function updateFileName(filePath) {
  if (filePath) {
    const name = filePath.split(/[/\\]/).pop();
    fileNameEl.textContent = name;
  } else {
    fileNameEl.textContent = '未命名';
  }

  window.electronAPI.setWindowTitle(filePath);
}

function setStatus(text) {
  statusText.textContent = text;
  setTimeout(() => { statusText.textContent = '就绪'; }, 2000);
}

function showOperationError(action, error) {
  setStatus(`${action}失败`);
  console.error(`${action}失败`, error);
}

function confirmDiscardChanges(actionText) {
  if (!isModified) {
    return true;
  }

  return confirm(`当前文档已修改但未保存，确定要${actionText}吗？`);
}

// File operations
async function newFile() {
  if (!confirmDiscardChanges('新建文件')) {
    return;
  }

  currentFilePath = null;
  setEditorContent(editorView, '');
  preview.update();
  updateFileName(null);
  setModified(false);
  setStatus('已新建文件');
}

async function openFile() {
  if (!confirmDiscardChanges('打开其他文件')) {
    return;
  }

  const result = await window.electronAPI.openFile();
  if (result && result.error) {
    showOperationError('打开文件', result.error);
  }
}

async function saveFile() {
  const content = getEditorContent(editorView);
  const result = await window.electronAPI.saveFile({ filePath: currentFilePath, content });
  if (result.success) {
    currentFilePath = result.filePath;
    updateFileName(result.filePath);
    setModified(false);
    setStatus('已保存');
  } else if (result && result.error) {
    showOperationError('保存文件', result.error);
  }
}

async function saveFileAs() {
  const content = getEditorContent(editorView);
  const result = await window.electronAPI.saveFileAs({ content });
  if (result.success) {
    currentFilePath = result.filePath;
    updateFileName(result.filePath);
    setModified(false);
    setStatus('已保存');
  } else if (result && result.error) {
    showOperationError('另存为', result.error);
  }
}

async function closeFile() {
  if (isModified) {
    const confirmed = confirm('当前文档已修改但未保存，确定要关闭吗？');
    if (!confirmed) return;
  }
  currentFilePath = null;
  setEditorContent(editorView, '');
  preview.update();
  updateFileName(null);
  setModified(false);
  setStatus('已关闭文档');
  editorView.dispatch({ selection: { anchor: 0 } });
  editorView.focus();
}

async function exportPDF() {
  const html = previewContent.innerHTML;
  if (!html || !html.trim()) {
    setStatus('没有可导出的内容');
    return;
  }
  setStatus('正在导出 PDF...');
  const result = await window.electronAPI.exportPDF({ html });
  if (result.success) {
    setStatus('PDF 已导出');
  } else if (result.error) {
    showOperationError('导出 PDF', result.error);
  } else {
    setStatus('就绪');
  }
}

function showSyntaxHelp() {
  // Remove existing dialog if any
  const existing = document.getElementById('syntax-help-overlay');
  if (existing) { existing.remove(); return; }

  const overlay = document.createElement('div');
  overlay.id = 'syntax-help-overlay';
  overlay.className = 'help-overlay';
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.remove();
  });

  const dialog = document.createElement('div');
  dialog.className = 'help-dialog';
  dialog.innerHTML = `
    <div class="help-header">
      <h2>Markdown 语法参考</h2>
      <button class="help-close-btn" title="关闭">&times;</button>
    </div>
    <div class="help-body">
      <table>
        <thead><tr><th>语法</th><th>效果</th><th>说明</th></tr></thead>
        <tbody>
          <tr><td><code># 标题</code></td><td><strong>标题</strong></td><td>一级标题，## 二级，### 三级，以此类推</td></tr>
          <tr><td><code>**粗体**</code></td><td><strong>粗体</strong></td><td>加粗文本</td></tr>
          <tr><td><code>*斜体*</code></td><td><em>斜体</em></td><td>斜体文本</td></tr>
          <tr><td><code>~~删除线~~</code></td><td><s>删除线</s></td><td>删除线文本</td></tr>
          <tr><td><code>[链接](url)</code></td><td><a href="#">链接</a></td><td>超链接</td></tr>
          <tr><td><code>![图片](url)</code></td><td>🖼 图片</td><td>插入图片</td></tr>
          <tr><td><code>\`行内代码\`</code></td><td><code>代码</code></td><td>行内代码</td></tr>
          <tr><td><code>\`\`\`代码块\`\`\`</code></td><td><pre>代码块</pre></td><td>三个反引号包裹，可指定语言</td></tr>
          <tr><td><code>> 引用</code></td><td>引用块</td><td>块引用文本</td></tr>
          <tr><td><code>- 列表项</code></td><td>• 列表项</td><td>无序列表，也可用 * 或 +</td></tr>
          <tr><td><code>1. 列表项</code></td><td>1. 列表项</td><td>有序列表</td></tr>
          <tr><td><code>- [ ] 任务</code></td><td>☐ 任务</td><td>未完成任务</td></tr>
          <tr><td><code>- [x] 任务</code></td><td>☑ 任务</td><td>已完成任务</td></tr>
          <tr><td><code>---</code></td><td>——————</td><td>水平分割线</td></tr>
          <tr><td><code>| 列1 | 列2 |</code></td><td>表格</td><td>表格，用 | 分隔列，--- 分隔表头</td></tr>
        </tbody>
      </table>

      <h3>表格示例</h3>
      <pre><code>| 列1   | 列2   | 列3   |
| ----- | ----- | ----- |
| 内容A | 内容B | 内容C |</code></pre>

      <h3>代码块示例</h3>
      <pre><code>\`\`\`javascript
function hello() {
  console.log("Hello!");
}
\`\`\`</code></pre>

      <h3>快捷键</h3>
      <table>
        <thead><tr><th>快捷键</th><th>功能</th></tr></thead>
        <tbody>
          <tr><td><kbd>Ctrl+N</kbd></td><td>新建文件</td></tr>
          <tr><td><kbd>Ctrl+O</kbd></td><td>打开文件</td></tr>
          <tr><td><kbd>Ctrl+S</kbd></td><td>保存文件</td></tr>
          <tr><td><kbd>Ctrl+Shift+S</kbd></td><td>另存为</td></tr>
          <tr><td><kbd>Ctrl+W</kbd></td><td>关闭文档</td></tr>
          <tr><td><kbd>F1</kbd></td><td>语法参考</td></tr>
        </tbody>
      </table>
    </div>
  `;

  dialog.querySelector('.help-close-btn').addEventListener('click', () => overlay.remove());
  overlay.appendChild(dialog);
  document.body.appendChild(overlay);

  // ESC to close
  const escHandler = (e) => {
    if (e.key === 'Escape') { overlay.remove(); document.removeEventListener('keydown', escHandler); }
  };
  document.addEventListener('keydown', escHandler);
}

// Toolbar buttons
document.getElementById('btn-new').addEventListener('click', newFile);
document.getElementById('btn-open').addEventListener('click', openFile);
document.getElementById('btn-save').addEventListener('click', saveFile);
document.getElementById('btn-export-pdf').addEventListener('click', exportPDF);
document.getElementById('btn-close').addEventListener('click', closeFile);

// Menu events from main process
window.electronAPI.onMenuNew(newFile);
window.electronAPI.onMenuOpen(openFile);
window.electronAPI.onMenuSave(saveFile);
window.electronAPI.onMenuSaveAs(saveFileAs);
window.electronAPI.onMenuClose(closeFile);
window.electronAPI.onMenuExportPDF(exportPDF);
window.electronAPI.onMenuHelpSyntax(showSyntaxHelp);
window.electronAPI.onFileOpened(({ filePath, content }) => {
  currentFilePath = filePath;
  setEditorContent(editorView, content);
  preview.update();
  updateFileName(filePath);
  setModified(false);
  setStatus('已打开文件');
});

// Set initial content with a welcome message
const welcomeContent = `# 欢迎使用 Markdown 编辑器

这是一个轻量级的 Markdown 编辑器，支持以下功能：

## 功能特性

- **语法高亮** — 编辑区 Markdown 语法着色显示
- *自动补全* — 输入 \`#\`、\`[\`、\`!\` 等触发语法提示
- 实时预览 — 右侧面板同步渲染

## 快捷键

| 快捷键 | 功能 |
| --- | --- |
| Ctrl+N | 新建文件 |
| Ctrl+O | 打开文件 |
| Ctrl+S | 保存文件 |

## 代码示例

\`\`\`javascript
function hello() {
  console.log("Hello, Markdown!");
}
\`\`\`

> 提示：拖动中间的分割线可以调整编辑区和预览区的比例。

---

开始编辑吧！
`;

setEditorContent(editorView, welcomeContent);
preview.update();
setModified(false);
