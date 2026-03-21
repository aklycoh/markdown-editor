# Markdown Editor

一款基于 Electron 的轻量级 Markdown 编辑器，支持语法高亮、自动补全和实时预览。

## 功能

- **Markdown 语法高亮** — 基于 CodeMirror 6，支持代码块内嵌语言高亮
- **实时预览** — 右侧面板同步渲染，基于 markdown-it
- **自动补全** — 输入 `#`、`[`、`!` 等字符触发 Markdown 语法提示
- **文件操作** — 新建、打开、保存、另存为、关闭
- **导出 PDF** — 将预览内容导出为排版精美的 PDF 文件
- **未保存提醒** — 关闭窗口或切换文件时提示保存
- **可调分割线** — 拖动中间分割线调整编辑区和预览区比例
- **滚动同步** — 编辑区与预览区按比例同步滚动
- **语法帮助** — 按 F1 查看 Markdown 语法参考
- **自动更新** — 启动时自动检测新版本，后台下载并提示安装
- **暗色主题** — Catppuccin Mocha 配色方案

## 快捷键

| 快捷键 | 功能 |
| --- | --- |
| Ctrl+N | 新建文件 |
| Ctrl+O | 打开文件 |
| Ctrl+S | 保存文件 |
| Ctrl+Shift+S | 另存为 |
| Ctrl+P | 导出 PDF |
| Ctrl+W | 关闭文档 |
| F1 | 语法参考 |

## 技术栈

- [Electron](https://www.electronjs.org/) — 桌面应用框架
- [CodeMirror 6](https://codemirror.net/) — 代码编辑器
- [markdown-it](https://github.com/markdown-it/markdown-it) — Markdown 渲染
- [esbuild](https://esbuild.github.io/) — 前端打包
- [electron-builder](https://www.electron.build/) — 应用打包
- [electron-updater](https://www.electron.build/auto-update) — 自动更新

## 开发

### 环境准备

```bash
npm install
```

### 本地运行

```bash
npm start       # 自动打包前端 bundle 并启动应用
```

### 项目结构

```
electron/
  main.js         — 主进程（窗口、菜单、文件 I/O、自动更新）
  preload.js      — IPC 桥接层
src/
  index.html      — 页面结构
  style.css       — 全局样式
  app.js          — 渲染进程入口（状态管理、UI 交互）
  editor.js       — CodeMirror 编辑器配置
  autocomplete.js — Markdown 自动补全
  preview.js      — 实时预览渲染
build/
  icon.png        — 应用图标（256x256）
  icon.ico        — Windows 图标
build.js          — esbuild 打包脚本
scripts/
  generate-icon.js — 图标生成脚本
  png-to-ico.js    — PNG 转 ICO 脚本
```

## 发布新版本

### 1. 修改版本号

编辑 `package.json` 中的 `version` 字段：

```json
"version": "1.1.0"
```

### 2. 打包安装包

```bash
npm run dist:win
```

打包完成后 `dist/` 目录下会生成：
- `Markdown Editor Setup x.x.x.exe` — Windows 安装包
- `latest.yml` — 版本元数据（自动更新必需）
- `Markdown Editor Setup x.x.x.exe.blockmap` — 增量更新映射

### 3. 发布到 GitHub Releases

```bash
gh release create v1.1.0 \
  "dist/Markdown Editor Setup 1.1.0.exe" \
  "dist/latest.yml" \
  "dist/Markdown Editor Setup 1.1.0.exe.blockmap" \
  --title "v1.1.0" \
  --notes "更新说明..."
```

发布后，已安装旧版本的用户启动应用时会自动检测到新版本、后台下载并提示重启安装。

## 许可证

ISC
