<div align="center">

# Folder Pin View

**把常用文件夹固定在指尖，在 Obsidian 中享受极简、顺手的双层文件工作区。**

*Pin favorite folders at your fingertips — a calm, two-tier workspace sidebar for Obsidian.*

[![Version](https://img.shields.io/badge/version-3.0.0-7c3aed?style=flat-square)](https://github.com/cimuyang/folder-pin-view/releases)
[![Obsidian](https://img.shields.io/badge/Obsidian-1.13.0%2B-6d28d9?style=flat-square)](https://obsidian.md)
[![Platform](https://img.shields.io/badge/platform-Desktop%20%26%20Mobile-475569?style=flat-square)](#)
[![License](https://img.shields.io/badge/license-MIT-10b981?style=flat-square)](LICENSE)

[简体中文](#简体中文) · [English](#english)

![Folder Pin View — 横竖双视图 / Horizontal & Vertical Layouts](assets/folder-pin-view-overview.png)

</div>

---

## 简体中文

### 核心亮点

- **双层快捷导航，横竖随心切换**：母目录与直接子目录两级直达，支持**横版两排**与可调高度的**竖版两列**；常驻 `+` 一键添加，`1–9` 快捷键切区，支持色点/图标标记、隐藏杂项子目录（如 `assets`）及轻量笔记计数。
- **四套精调风格，融入你的主题**：内置 **柔光浮层 (Soft Surface)**、**精密几何 (Linear Precision)**、**刊物细线 (Editorial Rule)** 与 **原生融合 (Obsidian Native)**，适配亮/暗双模式，自然兼容 Baseline、Minimal、Border、AnuPpuccin 等社区主题。
- **区域内极速筛选与状态记忆**：按 `/` 即刻筛选当前目录（支持中文输入法、高亮与命中计数，右侧 `↗` 一键升级为全文搜索）；支持首字母快跳、单篇笔记置顶，以及每个置顶区独立的排序、展开与滚动位置记忆。
- **顺手拖放与悬浮批量整理**：支持库内与系统文件管理器拖放；`Alt` / `Shift` 多选呼出毛玻璃悬浮操作胶囊，支持批量打开、**移入新建文件夹**、一次确认批量删除，以及防误触的同级子目录纯排序。
- **原生级体验与零遥测**：遵循 Obsidian 1.13+ 菜单分区与分组设置，支持 `Ctrl/Cmd + 悬停` 预览与顶部路径面包屑一键定位；无任何网络请求与统计，数据仅保存在本地 `data.json`。

### 常用交互

| 操作 | 效果 |
| --- | --- |
| 点击 `+` / 文件夹右键 → **固定文件夹** | 将常用目录固定到顶部快捷区 |
| 置顶区右键 → **设置标记…** | 添加柔和色点或细线图标标记 |
| 子文件夹右键 → **在快捷栏中隐藏** | 隐藏杂项子目录，可在母目录右键一键恢复 |
| 点击笔记顶部路径面包屑 | 直接在文件区定位目录并保留树上下文 |
| <kbd>/</kbd> 或搜索图标 | 区域内即时筛选；点击 `↗` 升级为 Obsidian 全文搜索 |
| <kbd>Alt</kbd> / <kbd>Shift</kbd> + 点击 · <kbd>Ctrl/Cmd</kbd> + <kbd>A</kbd> | 多选文件并呼出悬浮批量操作胶囊 |
| <kbd>Ctrl/Cmd</kbd> + 悬停 · 中键点击 | 原生页面预览 / 在新标签页打开 |

### 安装与更新

1. 前往 [Releases](https://github.com/cimuyang/folder-pin-view/releases) 下载 `folder-pin-view-3.0.0.zip`（或直接下载 `main.js`、`manifest.json`、`styles.css`）。
2. 解压到笔记库目录 `.obsidian/plugins/folder-pin-view/`，在 **设置 → 第三方插件** 中启用 **Folder Pin View**。
3. **更新方式**：先停用插件，覆盖上述三个文件并**保留 `data.json`**，重新启用即可。

---

## English

### Highlights

- **Two-Tier Navigation, Horizontal or Vertical**: Jump straight to pinned folders and their direct subfolders in **horizontal rows** or **resizable vertical columns**, complete with an always-ready `+` button, `1–9` quick-switch commands, color/icon markers, hideable utility folders (`assets`, `_templates`), and optional note counts.
- **Four Curated Styles, Theme-Friendly**: Switch between **Soft Surface**, **Linear Precision**, **Editorial Rule**, and **Obsidian Native** across light and dark modes — built on Obsidian's native sidebar tokens to blend with Baseline, Minimal, Border, AnuPpuccin, and more.
- **Instant Filtering & Per-Zone Memory**: Press `/` for IME-safe in-region filtering with match highlights and hit counts (or click `↗` to escalate to global search), plus type-ahead jump, pinned notes, and per-zone sort, expansion, and scroll memory.
- **Fluid Drag & Floating Batch Island**: Drag files, folders, or OS items straight in; `Alt`/`Shift` multi-select reveals a floating glass island for batch open, **Move to new folder**, single-prompt batch delete, and safe subfolder reordering.
- **Native Parity & Private by Default**: Uses Obsidian 1.13+ menu sections and grouped settings, `Ctrl/Cmd + hover` previews, and header breadcrumb routing. Zero network requests or telemetry — all data stays locally in `data.json`.

### Quick Interactions

| Action | Result |
| --- | --- |
| Click `+` / Folder context menu → **Pin folder** | Pin a folder to the top shortcut bar |
| Pinned folder context menu → **Set marker…** | Assign a subtle color dot or line icon |
| Subfolder context menu → **Hide from bar** | Hide noisy subfolders (restore from parent menu) |
| Click note header breadcrumbs | Reveal the folder directly inside Folder Pin View |
| <kbd>/</kbd> or toolbar search icon | Filter in-region; click `↗` for Obsidian global search |
| <kbd>Alt</kbd> / <kbd>Shift</kbd> + Click · <kbd>Ctrl/Cmd</kbd> + <kbd>A</kbd> | Multi-select with the floating batch action island |
| <kbd>Ctrl/Cmd</kbd> + Hover · Middle click | Native page preview / Open in new tab |

### Install & Update

1. Download `folder-pin-view-3.0.0.zip` from [Releases](https://github.com/cimuyang/folder-pin-view/releases) (or download `main.js`, `manifest.json`, and `styles.css` individually).
2. Extract the three files into `.obsidian/plugins/folder-pin-view/` inside your vault, then enable **Folder Pin View** under **Settings → Community plugins**.
3. **Updating**: Disable the plugin, replace the three files while **keeping `data.json`**, and re-enable.

---

## Development / 开发与验证

Requires **Node.js 24+**:

```sh
npm ci
npm run typecheck
npm test
npm run build
```

## License

[MIT](LICENSE)
