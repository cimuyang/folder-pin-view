# Folder Pin View

固定常用文件夹，在 Obsidian 中以极简、宁静的双层工作区快速切换目录、筛选笔记与拖放整理文件。

Pin favorite folders, filter notes effortlessly, and organize files with drag and drop in a calm, refined two-tier Obsidian sidebar.

**3.0.0** · Obsidian **1.13.0+** · Desktop & Mobile · [MIT](LICENSE)

![Folder Pin View — 横竖双视图 / Horizontal & Vertical Layouts](assets/folder-pin-view-overview.png)

## 亮点特性 / Highlights

| 中文 | English |
| --- | --- |
| **双层快捷导航**：母目录与直接子目录两级直达；支持**横版两排**或可调高度的**竖版两列**，支持 `1–9` 快捷键切区、色点/图标标记、隐藏杂项子目录（如 `assets`）与可选轻量笔记计数。 | **Two-tier navigation:** Instant access to pinned folders and direct subfolders in **horizontal rows** or **resizable vertical columns**, with `1–9` hotkey commands, color/icon markers, hidden subfolder rules, and optional note counts. |
| **四种视觉风格**：内置 **柔光浮层 (Soft Surface)**、**精密几何 (Linear Precision)**、**刊物细线 (Editorial Rule)** 与 **原生融合 (Obsidian Native)**，适配亮/暗双模式，克制无噪音。 | **Four appearance themes:** Switch between **Soft Surface**, **Linear Precision**, **Editorial Rule**, and **Obsidian Native**, crafted for both light and dark modes with calm visual clarity. |
| **极速筛选与浏览**：按 `/` 呼出区内外即时筛选，支持中文输入法、关键词高亮与命中计数、首字母快跳（Type-ahead）、每置顶区独立排序/展开/滚动记忆、单篇笔记置顶。 | **Fast filtering & browsing:** Press `/` for instant folder filtering with IME-safe matching, highlights, and hit counts, type-ahead jump, per-zone sort/expansion/scroll memory, and pinned notes. |
| **顺手拖放与批量整理**：支持文件、文件夹与系统文件管理器拖入；`Alt`/`Shift` 多选呼出悬浮毛玻璃操作胶囊，支持一次弹窗批量删除、**移入新建文件夹**、同级子目录纯排序防误触。 | **Fluid drag & batch cleanup:** Drag files, folders, or OS items straight in; `Alt`/`Shift` multi-select reveals a floating glass action island with single-prompt batch delete, **Move to new folder**, and safe subfolder reordering. |
| **原生融合零冲突**：遵循 Obsidian 1.13+ 原生菜单分区与分组设置；支持 `Ctrl/Cmd + 悬停` 页面预览、点击笔记顶部面包屑定位（临时浏览栏可一键固定），与白板、数据库及第三方插件无重复菜单冲突。 | **Zero-conflict native parity:** Built on Obsidian 1.13+ menu sections and grouped settings, supporting `Ctrl/Cmd + hover` previews, header breadcrumb routing with one-click pinning, and deduplicated Canvas/Bases/plugin menus. |

## 常用交互 / Quick Interactions

| 操作 / Action | 效果 / Result |
| --- | --- |
| 点击 `+` / 右键文件夹 → **固定文件夹** | 将常用目录固定到顶部文件区 / Pin a folder to the top bar |
| 置顶区右键 → **设置标记…** | 为置顶文件夹添加柔和色点或细线图标 / Assign a color dot or line icon |
| 子文件夹右键 → **在快捷栏中隐藏** | 隐藏杂项子目录，可在母目录右键一键恢复 / Hide noisy subfolders cleanly |
| 点击笔记顶部路径面包屑 | 在文件区精准定位目录并保持树上下文 / Locate header paths without leaving the sidebar |
| `/` 或点击工具栏搜索图标 | 区内筛选；右侧 `↗` 一键升级为 Obsidian 全文搜索 / Filter locally or escalate to global search |
| `Alt + 点击` / `Shift + 点击` / `Ctrl/Cmd + A` | 多选文件并呼出悬浮操作胶囊（打开 / 移动 / 删除） / Multi-select with floating action island |
| `Ctrl/Cmd + 悬停` / 中键点击 | 原生页面预览 / 在新标签页打开 / Hover preview or open in new tab |

## 安装与更新 / Install & Update

1. 从 [Releases](https://github.com/cimuyang/folder-pin-view/releases) 下载 `folder-pin-view-3.0.0.zip`（或直接下载 `main.js`、`manifest.json`、`styles.css`）。
   Download `folder-pin-view-3.0.0.zip` from [Releases](https://github.com/cimuyang/folder-pin-view/releases) (or download `main.js`, `manifest.json`, and `styles.css`).
2. 解压放入笔记库目录 `.obsidian/plugins/folder-pin-view/`，在 **设置 → 第三方插件** 中启用 **Folder Pin View**。
   Extract the three files into `.obsidian/plugins/folder-pin-view/` inside your vault and enable **Folder Pin View**.
3. 更新时先停用插件，覆盖上述三个文件并**保留 `data.json`**，再重新启用即可。
   When updating, disable the plugin, replace the three files while **keeping `data.json`**, then re-enable.

## 开发与验证 / Development & Validation

Node.js 24:

```sh
npm ci
npm run typecheck
npm test
npm run build
```

## 隐私 / Privacy

本插件不发起任何网络请求、无遥测统计，所有数据仅保存在当前笔记库的 `.obsidian/plugins/folder-pin-view/data.json` 中。

No network requests, no telemetry. All settings stay locally in your vault's `data.json`.
