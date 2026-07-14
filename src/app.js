import {
  createEditor,
  focusEditorPosition,
  getEditorContent,
  setEditorContent
} from './editor.js';
import { setupPreview } from './preview.js';

// State
let currentFilePath = null;
let isModified = false;
let editorView = null;
let preview = null;
let documentFormat = { encoding: 'utf8', bom: true, eol: 'crlf' };
let documentBaseUrl = null;
let draftTimer = null;
let statusTimer = null;
let isProgrammaticChange = false;

// DOM elements
const editorPane = document.getElementById('editor-pane');
const previewContent = document.getElementById('preview-content');
const fileNameEl = document.getElementById('file-name');
const modifiedIndicator = document.getElementById('modified-indicator');
const statusText = document.getElementById('status-text');
const documentStats = document.getElementById('document-stats');
const cursorPosition = document.getElementById('cursor-position');
const outlinePanel = document.getElementById('outline-panel');
const outlineList = document.getElementById('outline-list');

// Create editor
editorView = createEditor(editorPane, (content) => {
  if (isProgrammaticChange) {
    return;
  }

  if (preview) {
    preview.debouncedUpdate();
  }
  setModified(true);
  scheduleDraftSave(content);
  updateOutline(content);
}, (state) => updateDocumentInfo(state));

// Setup preview
preview = setupPreview(previewContent, () => ({
  content: getEditorContent(editorView),
  baseUrl: documentBaseUrl
}));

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

function replaceDocumentContent(content) {
  isProgrammaticChange = true;
  setEditorContent(editorView, content);
  isProgrammaticChange = false;
  preview.update();
  updateOutline(content);
  updateDocumentInfo(editorView.state);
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
  clearTimeout(statusTimer);
  statusText.textContent = text;
  statusTimer = setTimeout(() => { statusText.textContent = '就绪'; }, 2000);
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

function countWords(content) {
  const cjkCharacters = content.match(/[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g)?.length || 0;
  const words = content.match(/[\p{L}\p{N}_]+/gu)?.filter((word) => !/^[\u3400-\u9fff]+$/.test(word)).length || 0;
  return cjkCharacters + words;
}

function formatDescription(format) {
  const encoding = format.encoding === 'utf16le'
    ? 'UTF-16 LE'
    : format.encoding === 'utf16be' ? 'UTF-16 BE' : 'UTF-8';
  return `${encoding}${format.bom ? ' BOM' : ''} · ${format.eol === 'crlf' ? 'CRLF' : 'LF'}`;
}

function updateDocumentInfo(state) {
  if (!state || !documentStats || !cursorPosition) {
    return;
  }

  const content = state.doc.toString();
  const line = state.doc.lineAt(state.selection.main.head);
  const column = state.selection.main.head - line.from + 1;
  documentStats.textContent = `${countWords(content)} 字 · ${state.doc.lines} 行 · ${formatDescription(documentFormat)}`;
  cursorPosition.textContent = `行 ${line.number}，列 ${column}`;
}

function updateOutline(content) {
  outlineList.replaceChildren();
  let offset = 0;
  let headingCount = 0;

  content.split('\n').forEach((line) => {
    const match = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (match) {
      headingCount += 1;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'outline-item';
      button.textContent = match[2];
      button.style.setProperty('--outline-level', match[1].length);
      const position = offset;
      button.addEventListener('click', () => focusEditorPosition(editorView, position));
      outlineList.appendChild(button);
    }
    offset += line.length + 1;
  });

  if (headingCount === 0) {
    const empty = document.createElement('p');
    empty.className = 'outline-empty';
    empty.textContent = '当前文档没有标题';
    outlineList.appendChild(empty);
  }
}

function toggleOutline() {
  outlinePanel.classList.toggle('hidden');
  document.getElementById('btn-outline').classList.toggle('active', !outlinePanel.classList.contains('hidden'));
}

function scheduleDraftSave(content) {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(async () => {
    const result = await window.electronAPI.saveRecoveryDraft({
      content,
      filePath: currentFilePath,
      format: documentFormat
    });
    if (!result.success) {
      console.warn('草稿保存失败:', result.error);
    }
  }, 1000);
}

async function clearRecoveryDraft() {
  clearTimeout(draftTimer);
  draftTimer = null;
  await window.electronAPI.clearRecoveryDraft();
}

function applyDocument({ filePath, content, format, baseUrl, modified, status }) {
  currentFilePath = filePath || null;
  documentFormat = format || documentFormat;
  documentBaseUrl = baseUrl || null;
  replaceDocumentContent(content);
  updateFileName(currentFilePath);
  setModified(modified);
  if (status) {
    setStatus(status);
  }
}

// File operations
async function newFile() {
  if (!confirmDiscardChanges('新建文件')) {
    return;
  }

  await clearRecoveryDraft();
  documentFormat = await window.electronAPI.getDefaultDocumentFormat();
  applyDocument({
    filePath: null,
    content: '',
    format: documentFormat,
    baseUrl: null,
    modified: false,
    status: '已新建文件'
  });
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
  const result = await window.electronAPI.saveFile({
    filePath: currentFilePath,
    content,
    format: documentFormat
  });
  if (result.success) {
    currentFilePath = result.filePath;
    documentFormat = result.format;
    documentBaseUrl = result.baseUrl;
    updateFileName(result.filePath);
    setModified(false);
    updateDocumentInfo(editorView.state);
    await clearRecoveryDraft();
    setStatus('已保存');
  } else if (result && result.error) {
    showOperationError('保存文件', result.error);
  }
}

async function saveFileAs() {
  const content = getEditorContent(editorView);
  const result = await window.electronAPI.saveFileAs({
    content,
    format: documentFormat,
    filePath: currentFilePath
  });
  if (result.success) {
    currentFilePath = result.filePath;
    documentFormat = result.format;
    documentBaseUrl = result.baseUrl;
    preview.update();
    updateFileName(result.filePath);
    setModified(false);
    updateDocumentInfo(editorView.state);
    await clearRecoveryDraft();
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
  await clearRecoveryDraft();
  documentFormat = await window.electronAPI.getDefaultDocumentFormat();
  applyDocument({
    filePath: null,
    content: '',
    format: documentFormat,
    baseUrl: null,
    modified: false,
    status: '已关闭文档'
  });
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

async function restoreDraftOnStartup() {
  const draft = await window.electronAPI.getRecoveryDraft();
  if (!draft) {
    return;
  }

  const source = draft.filePath ? `“${draft.filePath.split(/[/\\]/).pop()}”` : '未命名文档';
  const savedAt = draft.savedAt ? new Date(draft.savedAt).toLocaleString() : '上次编辑时';
  const shouldRestore = confirm(`发现${source}的恢复草稿（${savedAt}），是否恢复？`);

  if (!shouldRestore) {
    await clearRecoveryDraft();
    return;
  }

  applyDocument({
    filePath: draft.filePath,
    content: draft.content,
    format: draft.format,
    baseUrl: null,
    modified: true,
    status: '已恢复未保存草稿'
  });

  if (draft.filePath) {
    const result = await window.electronAPI.getDocumentBaseUrl(draft.filePath);
    if (result.success) {
      documentBaseUrl = result.baseUrl;
      preview.update();
    }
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
          <tr><td><kbd>Ctrl+F</kbd></td><td>查找与替换</td></tr>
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
document.getElementById('btn-outline').addEventListener('click', toggleOutline);
document.getElementById('btn-outline-close').addEventListener('click', toggleOutline);

// Menu events from main process
window.electronAPI.onMenuNew(newFile);
window.electronAPI.onMenuOpen(openFile);
window.electronAPI.onMenuSave(saveFile);
window.electronAPI.onMenuSaveAs(saveFileAs);
window.electronAPI.onMenuClose(closeFile);
window.electronAPI.onMenuExportPDF(exportPDF);
window.electronAPI.onMenuHelpSyntax(showSyntaxHelp);
window.electronAPI.onFileOpened(async ({ filePath, content, format, baseUrl }) => {
  await clearRecoveryDraft();
  applyDocument({
    filePath,
    content,
    format,
    baseUrl,
    modified: false,
    status: '已打开文件'
  });
});
window.electronAPI.onFileChangedExternally(async ({ filePath }) => {
  if (filePath !== currentFilePath) {
    return;
  }

  const message = isModified
    ? '文件已被其他程序修改。重新加载会丢失当前未保存内容，是否继续？'
    : '文件已被其他程序修改，是否重新加载最新内容？';
  if (!confirm(message)) {
    return;
  }

  const result = await window.electronAPI.openFilePath(filePath);
  if (result.error) {
    showOperationError('重新加载文件', result.error);
  }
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

async function initializeApp() {
  documentFormat = await window.electronAPI.getDefaultDocumentFormat();
  applyDocument({
    filePath: null,
    content: welcomeContent,
    format: documentFormat,
    baseUrl: null,
    modified: false
  });
  await restoreDraftOnStartup();
}

initializeApp();
