"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => FolderPinPlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian6 = require("obsidian");

// src/model.ts
var SORT_ORDERS = ["name-asc", "name-desc", "mtime-desc", "mtime-asc", "ctime-desc", "ctime-asc"];
var record = (v) => v !== null && typeof v === "object" && !Array.isArray(v) ? v : {};
var paths = (v) => Array.isArray(v) ? [...new Set(v.filter((p) => typeof p === "string" && p.length > 0 && p !== "/" && !p.split("/").some((s) => !s || s === "." || s === "..")))] : [];
var zoneKey = (path) => "@" + (path != null ? path : "");
var containsPath = (folder, path) => !folder || path === folder || path.startsWith(folder + "/");
function normalizeData(raw) {
  var _a, _b, _c;
  const input = record(raw);
  const pins = paths(input.pinnedFolders);
  const browseFolder = (_a = paths([input.browseFolderPath])[0]) != null ? _a : null;
  const active = typeof input.activeFolderPath === "string" && pins.includes(input.activeFolderPath) ? input.activeFolderPath : browseFolder && input.activeFolderPath === null ? null : (_b = pins[0]) != null ? _b : null;
  const sortOrder = SORT_ORDERS.includes(input.sortOrder) ? input.sortOrder : input.sortOrder === "desc" ? "name-desc" : "name-asc";
  const data = {
    version: 5,
    pinnedFolders: pins,
    activeFolderPath: active,
    sortOrder,
    activeSubfolderPath: null,
    showSubfolderBar: input.showSubfolderBar !== false,
    recentMoveFolders: (Array.isArray(input.recentMoveFolders) ? [...new Set(input.recentMoveFolders.flatMap((path) => path === "/" ? [path] : paths([path])))] : []).slice(0, 5),
    showParentFolders: input.showParentFolders !== false,
    layout: input.layout === "vertical" ? "vertical" : "horizontal",
    navigationHeight: typeof input.navigationHeight === "number" && Number.isFinite(input.navigationHeight) ? Math.max(20, Math.min(60, input.navigationHeight)) : 36,
    subfolderOrders: /* @__PURE__ */ Object.create(null),
    language: input.language === "zh" || input.language === "en" ? input.language : "auto",
    autoReveal: input.autoReveal === true,
    zones: /* @__PURE__ */ Object.create(null),
    redirectBreadcrumbs: input.redirectBreadcrumbs !== false,
    browseFolderPath: browseFolder
  };
  const subfolder = paths([input.activeSubfolderPath])[0];
  if (data.showSubfolderBar && active && subfolder && directChild(active, subfolder)) data.activeSubfolderPath = subfolder;
  for (const parent of pins) {
    data.subfolderOrders[zoneKey(parent)] = paths(record(input.subfolderOrders)[zoneKey(parent)]).filter((p) => directChild(parent, p));
  }
  const savedRoots = Object.keys(record(input.zones)).filter((k) => k.startsWith("@")).map((k) => k.slice(1)).filter((p) => paths([p]).length && (pins.some((parent) => containsPath(parent, p)) || !!browseFolder && containsPath(browseFolder, p)));
  for (const path of [null, .../* @__PURE__ */ new Set([...pins, ...browseFolder ? [browseFolder] : [], ...savedRoots])]) {
    const saved = record(record(input.zones)[zoneKey(path)]);
    data.zones[zoneKey(path)] = {
      expanded: paths((_c = saved.expanded) != null ? _c : input.expandedFolders).filter((p) => containsPath(path, p) && p !== path),
      scrollTop: typeof saved.scrollTop === "number" && Number.isFinite(saved.scrollTop) ? Math.max(0, saved.scrollTop) : 0
    };
  }
  return data;
}
function browsingPath(data) {
  var _a, _b;
  return (_b = data.browseFolderPath) != null ? _b : data.showSubfolderBar ? (_a = data.activeSubfolderPath) != null ? _a : data.activeFolderPath : data.activeFolderPath;
}
function directChild(parent, path) {
  return path.startsWith(parent + "/") && !path.slice(parent.length + 1).includes("/");
}
function getZone(data, path = browsingPath(data)) {
  var _a;
  return (_a = data.zones[zoneKey(path)]) != null ? _a : data.zones[zoneKey(path)] = { expanded: [], scrollTop: 0 };
}
function revealZone(pins, current, file) {
  if (current !== null && containsPath(current, file)) return current;
  if (!pins.length) return null;
  return pins.filter((p) => containsPath(p, file)).sort((a, b) => b.length - a.length)[0];
}
function ancestorPaths(file, root) {
  const parents = [];
  let path = file.slice(0, file.lastIndexOf("/"));
  if (!file.includes("/")) return parents;
  while (path && path !== root && containsPath(root, path)) {
    parents.unshift(path);
    const index = path.lastIndexOf("/");
    if (index < 0) break;
    path = path.slice(0, index);
  }
  return parents;
}
function remapData(data, oldPath, newPath) {
  const remap = (p) => containsPath(oldPath, p) ? newPath + p.slice(oldPath.length) : p;
  data.pinnedFolders = [...new Set(data.pinnedFolders.map(remap))];
  data.recentMoveFolders = [...new Set(data.recentMoveFolders.map(remap))];
  if (data.activeFolderPath) data.activeFolderPath = remap(data.activeFolderPath);
  if (data.activeSubfolderPath) data.activeSubfolderPath = remap(data.activeSubfolderPath);
  if (data.browseFolderPath) data.browseFolderPath = remap(data.browseFolderPath);
  const orders = /* @__PURE__ */ Object.create(null);
  for (const [key, order] of Object.entries(data.subfolderOrders)) {
    const parent = remap(key.slice(1));
    orders[zoneKey(parent)] = order.map(remap).filter((p) => directChild(parent, p));
  }
  data.subfolderOrders = orders;
  if (data.activeSubfolderPath && (!data.activeFolderPath || !directChild(data.activeFolderPath, data.activeSubfolderPath))) data.activeSubfolderPath = null;
  const zones = /* @__PURE__ */ Object.create(null);
  for (const [key, state] of Object.entries(data.zones)) {
    const root = remap(key.slice(1)) || null;
    zones[zoneKey(root)] = { ...state, expanded: state.expanded.map(remap).filter((p) => containsPath(root, p) && p !== root) };
  }
  data.zones = zones;
}
function removePath(data, path) {
  var _a, _b;
  if (data.browseFolderPath && containsPath(path, data.browseFolderPath)) data.browseFolderPath = null;
  const oldIndex = data.pinnedFolders.indexOf((_a = data.activeFolderPath) != null ? _a : "");
  data.recentMoveFolders = data.recentMoveFolders.filter((p) => !containsPath(path, p));
  data.pinnedFolders = data.pinnedFolders.filter((p) => !containsPath(path, p));
  if (data.activeFolderPath && containsPath(path, data.activeFolderPath))
    data.activeFolderPath = (_b = data.pinnedFolders[Math.min(oldIndex, data.pinnedFolders.length - 1)]) != null ? _b : null;
  if (data.activeSubfolderPath && (containsPath(path, data.activeSubfolderPath) || !data.activeFolderPath || !directChild(data.activeFolderPath, data.activeSubfolderPath))) data.activeSubfolderPath = null;
  for (const [key, order] of Object.entries(data.subfolderOrders)) {
    if (containsPath(path, key.slice(1))) delete data.subfolderOrders[key];
    else data.subfolderOrders[key] = order.filter((p) => !containsPath(path, p));
  }
  for (const [key, zone] of Object.entries(data.zones)) {
    if (containsPath(path, key.slice(1))) delete data.zones[key];
    else zone.expanded = zone.expanded.filter((p) => !containsPath(path, p));
  }
}
function comparator(order, locale) {
  const collator = new Intl.Collator(locale, { numeric: true, sensitivity: "base" });
  const nameCompare = (a, b) => collator.compare(a.name, b.name) || a.name.localeCompare(b.name);
  return (a, b) => {
    var _a, _b;
    if (a.folder !== b.folder) return a.folder ? -1 : 1;
    if (a.folder || order.startsWith("name")) return nameCompare(a, b) * (order === "name-desc" ? -1 : 1);
    const field = order.startsWith("mtime") ? "mtime" : "ctime";
    const diff = ((_a = a[field]) != null ? _a : 0) - ((_b = b[field]) != null ? _b : 0);
    return (order.endsWith("desc") ? -diff : diff) || nameCompare(a, b);
  };
}
function validName(name) {
  return !!name && name === name.trim() && !/[<>:"/\\|?*]/.test(name) && ![...name].some((character) => character.charCodeAt(0) < 32) && !/[. ]$/.test(name) && name !== "." && name !== ".." && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name);
}
function entryPath(parent, name, extension = "") {
  const suffix = extension && !name.toLowerCase().endsWith("." + extension.toLowerCase()) ? "." + extension : "";
  return (parent && parent !== "/" ? parent + "/" : "") + name + suffix;
}
function revealScroll(scroll, viewport, start, width) {
  if (viewport <= 0) return scroll;
  if (start < scroll) return Math.max(0, start);
  if (start + width > scroll + viewport) return Math.max(0, start + Math.min(width, viewport) - viewport);
  return scroll;
}

// src/i18n.ts
var en = {
  redirectBreadcrumbs: "Locate header paths in Folder Pin View",
  redirectBreadcrumbsDesc: "Click a note header folder path to browse it here. Unpinned folders are shown temporarily. Turn off to use the native file explorer.",
  unpinnedLocation: "Browsing an unpinned folder",
  layout: "Folder layout",
  layoutDesc: "Arrange folder shortcuts in horizontal rows or two vertical columns above the note list.",
  horizontal: "Horizontal rows",
  vertical: "Vertical columns",
  toggleLayout: "Toggle folder layout",
  noSubfolders: "No subfolders",
  resizeNavigation: "Resize folder area",
  resizeNavigationHint: "Drag to resize \xB7 Arrow keys to adjust \xB7 Double-click to reset",
  searchFolder: "Search current folder",
  searchUnavailable: "Enable the Search core plugin to search this folder.",
  searchNoFolder: "Select a folder to search.",
  nativeDragUnavailable: "Native file dragging is unavailable in this Obsidian version.",
  selectionMode: "Select multiple items",
  selectionCount: "Selected",
  selectionDone: "Done",
  openSelected: "Open selected files in new tabs",
  showParentFolders: "Show subfolders in the parent list",
  showParentFoldersDesc: "Turn off to hide folders already available in the subfolder shortcuts.",
  returnToPins: "Back to pins",
  returnToRoot: "Back to vault",
  parentNotesEmpty: "Open a folder from the subfolder shortcuts.",
  subfolders: "Subfolders",
  showSubfolderBar: "Show subfolder shortcuts",
  showSubfolderBarDesc: "Show direct subfolder shortcuts. Drag to an edge to reorder, or onto a folder to move. Click the parent to return to its full contents.",
  moveSelected: "Move selected items",
  chooseFolder: "Choose a destination folder",
  moveProgress: "Items moved",
  moveItem: "Move to",
  moveTo: "Move to",
  sameFolder: "Already in this folder",
  reorderFolders: "Reorder subfolder shortcuts",
  title: "Folder Pin View",
  newNote: "New note",
  newFolder: "New folder",
  sort: "Change sort order",
  autoReveal: "Auto-reveal active file",
  expand: "Expand all",
  collapse: "Collapse all",
  pin: "Pin folder",
  unpin: "Unpin folder",
  rename: "Rename",
  delete: "Delete",
  deleteSelected: "Delete selected",
  openTab: "Open in new tab",
  empty: "This folder is empty",
  pinHint: "Right-click a folder in the file explorer to pin it here.",
  untitled: "Untitled",
  untitledFolder: "Untitled folder",
  invalidName: "Enter a valid name without path separators or reserved characters.",
  exists: "An item with this name already exists.",
  missing: "This file or folder no longer exists.",
  invalidMove: "A folder cannot be moved into itself or one of its subfolders.",
  operationFailed: "Operation failed",
  saveFailed: "Could not save Folder Pin View settings.",
  editHint: "Enter to save \xB7 Esc to cancel",
  language: "Language",
  followApp: "Follow Obsidian",
  languageDesc: "Applies to this plugin. Native dialogs follow Obsidian.",
  autoRevealDesc: "Follow the active note within pinned folders. Notes outside them leave this view unchanged.",
  openView: "Open folder regions",
  reveal: "Reveal active file",
  regions: "Folder regions",
  files: "Files",
  vault: "Vault",
  "name-asc": "File name (A\u2013Z)",
  "name-desc": "File name (Z\u2013A)",
  "mtime-desc": "Modified time (new to old)",
  "mtime-asc": "Modified time (old to new)",
  "ctime-desc": "Created time (new to old)",
  "ctime-asc": "Created time (old to new)"
};
var zh = {
  redirectBreadcrumbs: "\u70B9\u51FB\u7B14\u8BB0\u8DEF\u5F84\u65F6\u5728\u6587\u4EF6\u533A\u4E2D\u5B9A\u4F4D",
  redirectBreadcrumbsDesc: "\u70B9\u51FB\u7B14\u8BB0\u9876\u90E8\u7684\u6587\u4EF6\u5939\u8DEF\u5F84\uFF0C\u5728\u6587\u4EF6\u533A\u4E2D\u6D4F\u89C8\u3002\u672A\u56FA\u5B9A\u76EE\u5F55\u4E34\u65F6\u663E\u793A\uFF1B\u5173\u95ED\u540E\u4F7F\u7528\u539F\u751F\u6587\u4EF6\u5217\u8868\u3002",
  unpinnedLocation: "\u5F53\u524D\u76EE\u5F55\u672A\u56FA\u5B9A",
  layout: "\u6587\u4EF6\u5939\u5E03\u5C40",
  layoutDesc: "\u5C06\u6587\u4EF6\u5939\u5FEB\u6377\u5165\u53E3\u6392\u5217\u4E3A\u6A2A\u5411\u4E24\u6392\uFF0C\u6216\u7B14\u8BB0\u5217\u8868\u4E0A\u65B9\u7684\u7AD6\u5411\u4E24\u5217\u3002",
  horizontal: "\u6A2A\u7248\uFF08\u4E24\u6392\uFF09",
  vertical: "\u7AD6\u7248\uFF08\u4E24\u5217\uFF09",
  toggleLayout: "\u5207\u6362\u6587\u4EF6\u5939\u5E03\u5C40",
  noSubfolders: "\u6682\u65E0\u5B50\u6587\u4EF6\u5939",
  resizeNavigation: "\u8C03\u6574\u6587\u4EF6\u5939\u533A\u57DF\u9AD8\u5EA6",
  resizeNavigationHint: "\u62D6\u52A8\u8C03\u6574 \xB7 \u65B9\u5411\u952E\u5FAE\u8C03 \xB7 \u53CC\u51FB\u6062\u590D\u9ED8\u8BA4",
  searchFolder: "\u641C\u7D22\u5F53\u524D\u6587\u4EF6\u5939",
  searchUnavailable: "\u8BF7\u542F\u7528\u201C\u641C\u7D22\u201D\u6838\u5FC3\u63D2\u4EF6\u540E\u641C\u7D22\u6B64\u6587\u4EF6\u5939\u3002",
  searchNoFolder: "\u8BF7\u9009\u62E9\u8981\u641C\u7D22\u7684\u6587\u4EF6\u5939\u3002",
  nativeDragUnavailable: "\u5F53\u524D Obsidian \u7248\u672C\u65E0\u6CD5\u4F7F\u7528\u539F\u751F\u6587\u4EF6\u62D6\u653E\u3002",
  selectionMode: "\u591A\u9009\u6A21\u5F0F",
  selectionCount: "\u5DF2\u9009",
  selectionDone: "\u5B8C\u6210",
  openSelected: "\u5728\u65B0\u6807\u7B7E\u9875\u6253\u5F00\u6240\u9009\u6587\u4EF6",
  showParentFolders: "\u5728\u4E00\u7EA7\u5185\u5BB9\u533A\u663E\u793A\u5B50\u6587\u4EF6\u5939",
  showParentFoldersDesc: "\u5173\u95ED\u540E\uFF0C\u5185\u5BB9\u533A\u9690\u85CF\u5DF2\u6709\u4E8C\u7EA7\u5FEB\u6377\u5165\u53E3\u7684\u6587\u4EF6\u5939\u3002",
  returnToPins: "\u8FD4\u56DE\u7F6E\u9876",
  returnToRoot: "\u8FD4\u56DE\u5E93\u6839\u76EE\u5F55",
  parentNotesEmpty: "\u4ECE\u4E8C\u7EA7\u9009\u533A\u6253\u5F00\u5B50\u6587\u4EF6\u5939\u3002",
  subfolders: "\u5B50\u6587\u4EF6\u5939\u5207\u6362",
  showSubfolderBar: "\u663E\u793A\u5B50\u6587\u4EF6\u5939\u5FEB\u6377\u680F",
  showSubfolderBarDesc: "\u663E\u793A\u76F4\u63A5\u5B50\u6587\u4EF6\u5939\u5165\u53E3\u3002\u62D6\u5230\u5165\u53E3\u8FB9\u7F18\u8C03\u6574\u987A\u5E8F\uFF0C\u62D6\u5230\u6587\u4EF6\u5939\u4E2D\u592E\u79FB\u5165\u3002\u70B9\u51FB\u6BCD\u6587\u4EF6\u5939\u8FD4\u56DE\u5176\u5B8C\u6574\u5185\u5BB9\u3002",
  moveSelected: "\u79FB\u52A8\u6240\u9009\u9879\u76EE",
  chooseFolder: "\u9009\u62E9\u76EE\u6807\u6587\u4EF6\u5939",
  moveProgress: "\u5DF2\u79FB\u52A8\u9879\u76EE",
  moveItem: "\u79FB\u52A8\u5230",
  moveTo: "\u79FB\u52A8\u5230",
  sameFolder: "\u5DF2\u5728\u6B64\u6587\u4EF6\u5939\u4E2D",
  reorderFolders: "\u8C03\u6574\u5B50\u6587\u4EF6\u5939\u987A\u5E8F",
  title: "\u6587\u4EF6\u533A",
  newNote: "\u65B0\u5EFA\u7B14\u8BB0",
  newFolder: "\u65B0\u5EFA\u6587\u4EF6\u5939",
  sort: "\u66F4\u6539\u6392\u5E8F\u65B9\u5F0F",
  autoReveal: "\u81EA\u52A8\u663E\u793A\u5F53\u524D\u6587\u4EF6",
  expand: "\u5168\u90E8\u5C55\u5F00",
  collapse: "\u5168\u90E8\u6298\u53E0",
  pin: "\u56FA\u5B9A\u6587\u4EF6\u5939",
  unpin: "\u53D6\u6D88\u56FA\u5B9A",
  rename: "\u91CD\u547D\u540D",
  delete: "\u5220\u9664",
  deleteSelected: "\u5220\u9664\u6240\u9009\u9879\u76EE",
  openTab: "\u5728\u65B0\u6807\u7B7E\u9875\u4E2D\u6253\u5F00",
  empty: "\u6B64\u6587\u4EF6\u5939\u4E3A\u7A7A",
  pinHint: "\u5728\u6587\u4EF6\u5217\u8868\u4E2D\u53F3\u952E\u6587\u4EF6\u5939\uFF0C\u5373\u53EF\u5C06\u5B83\u56FA\u5B9A\u5230\u8FD9\u91CC\u3002",
  untitled: "\u672A\u547D\u540D",
  untitledFolder: "\u672A\u547D\u540D\u6587\u4EF6\u5939",
  invalidName: "\u8BF7\u8F93\u5165\u6709\u6548\u540D\u79F0\uFF0C\u4E0D\u5305\u542B\u8DEF\u5F84\u5206\u9694\u7B26\u6216\u4FDD\u7559\u5B57\u7B26\u3002",
  exists: "\u5DF2\u5B58\u5728\u540C\u540D\u6587\u4EF6\u6216\u6587\u4EF6\u5939\u3002",
  missing: "\u6B64\u6587\u4EF6\u6216\u6587\u4EF6\u5939\u5DF2\u4E0D\u5B58\u5728\u3002",
  invalidMove: "\u4E0D\u80FD\u5C06\u6587\u4EF6\u5939\u79FB\u5165\u81EA\u8EAB\u6216\u5176\u5B50\u6587\u4EF6\u5939\u3002",
  operationFailed: "\u64CD\u4F5C\u5931\u8D25",
  saveFailed: "\u65E0\u6CD5\u4FDD\u5B58\u6587\u4EF6\u533A\u8BBE\u7F6E\u3002",
  editHint: "Enter \u4FDD\u5B58 \xB7 Esc \u53D6\u6D88",
  language: "\u754C\u9762\u8BED\u8A00",
  followApp: "\u8DDF\u968F Obsidian",
  languageDesc: "\u9002\u7528\u4E8E\u672C\u63D2\u4EF6\uFF1B\u539F\u751F\u5BF9\u8BDD\u6846\u8DDF\u968F Obsidian \u7684\u8BED\u8A00\u3002",
  autoRevealDesc: "\u5728\u5DF2\u56FA\u5B9A\u7684\u6587\u4EF6\u533A\u5185\u8DDF\u968F\u5F53\u524D\u7B14\u8BB0\uFF1B\u5176\u4ED6\u4F4D\u7F6E\u7684\u7B14\u8BB0\u4E0D\u4F1A\u6539\u53D8\u6B64\u89C6\u56FE\u3002",
  openView: "\u6253\u5F00\u6587\u4EF6\u533A",
  reveal: "\u663E\u793A\u5F53\u524D\u6587\u4EF6",
  regions: "\u6587\u4EF6\u533A\u5207\u6362",
  files: "\u6587\u4EF6\u5217\u8868",
  vault: "\u4ED3\u5E93",
  "name-asc": "\u6587\u4EF6\u540D\uFF08A\u2013Z\uFF09",
  "name-desc": "\u6587\u4EF6\u540D\uFF08Z\u2013A\uFF09",
  "mtime-desc": "\u4FEE\u6539\u65F6\u95F4\uFF08\u4ECE\u65B0\u5230\u65E7\uFF09",
  "mtime-asc": "\u4FEE\u6539\u65F6\u95F4\uFF08\u4ECE\u65E7\u5230\u65B0\uFF09",
  "ctime-desc": "\u521B\u5EFA\u65F6\u95F4\uFF08\u4ECE\u65B0\u5230\u65E7\uFF09",
  "ctime-asc": "\u521B\u5EFA\u65F6\u95F4\uFF08\u4ECE\u65E7\u5230\u65B0\uFF09"
};
function resolveLanguage(language, appLanguage) {
  return language === "auto" ? appLanguage.toLowerCase().startsWith("zh") ? "zh" : "en" : language;
}
function translate(language, key) {
  return (language === "zh" ? zh : en)[key];
}

// src/view.ts
var import_obsidian4 = require("obsidian");

// src/create.ts
var reservations = /* @__PURE__ */ new WeakMap();
async function createUntitled(vault, parent, folder, name) {
  let pending = reservations.get(vault);
  if (!pending) reservations.set(vault, pending = /* @__PURE__ */ new Set());
  for (let suffix = 0; ; suffix++) {
    if (vault.getAbstractFileByPath(parent.path) !== parent) throw new Error("Parent folder no longer exists.");
    const path = entryPath(parent.path, name + (suffix ? ` ${suffix}` : ""), folder ? "" : "md");
    if (pending.has(path) || vault.getAbstractFileByPath(path)) continue;
    pending.add(path);
    try {
      return folder ? await vault.createFolder(path) : await vault.create(path, "");
    } catch (error) {
      if (!vault.getAbstractFileByPath(path)) throw error;
    } finally {
      pending.delete(path);
    }
  }
}

// src/move.ts
var import_obsidian = require("obsidian");
function planMove(vault, paths2, target) {
  if (vault.getAbstractFileByPath(target.path) !== target) return { moves: [], error: "missing" };
  const selected = [...new Set(paths2)];
  const roots = selected.filter((path) => !selected.some((other) => other !== path && containsPath(other, path)));
  const moves = [];
  const destinations = /* @__PURE__ */ new Set();
  for (const path of roots) {
    const file = vault.getAbstractFileByPath(path);
    if (!file) return { moves: [], error: "missing" };
    if (file instanceof import_obsidian.TFolder && containsPath(file.path, target.path)) return { moves: [], error: "invalidMove" };
    if (file.parent === target) continue;
    const destination = entryPath(target.path, file.name);
    const key = destination.normalize("NFC").toLocaleLowerCase();
    if (destinations.has(key) || target.children.some((child) => child.name.normalize("NFC").toLocaleLowerCase() === file.name.normalize("NFC").toLocaleLowerCase()))
      return { moves: [], error: "exists" };
    destinations.add(key);
    moves.push({ file, from: path, path: destination });
  }
  return { moves };
}

// src/move-picker.ts
var import_obsidian2 = require("obsidian");
var MoveFolderModal = class extends import_obsidian2.FuzzySuggestModal {
  constructor(app, paths2, rootLabel, placeholder, choose, recent = []) {
    super(app);
    this.paths = paths2;
    this.rootLabel = rootLabel;
    this.choose = choose;
    this.recent = recent;
    this.setPlaceholder(placeholder);
  }
  getItems() {
    const rank = new Map(this.recent.map((path, index) => [path, index]));
    return [.../* @__PURE__ */ new Set([this.app.vault.getRoot(), ...this.app.vault.getAllLoadedFiles()])].filter((file) => file instanceof import_obsidian2.TFolder).filter((folder) => {
      const plan = planMove(this.app.vault, this.paths, folder);
      return !plan.error && plan.moves.length > 0;
    }).sort((a, b) => {
      var _a, _b;
      return ((_a = rank.get(a.path)) != null ? _a : Infinity) - ((_b = rank.get(b.path)) != null ? _b : Infinity) || a.path.localeCompare(b.path, void 0, { numeric: true });
    });
  }
  getItemText(folder) {
    return folder.isRoot() ? this.rootLabel : folder.path;
  }
  onChooseItem(folder) {
    this.choose(folder);
  }
};

// src/native.ts
var import_obsidian3 = require("obsidian");
var FILE_MENU_SOURCE = "file-explorer-context-menu";
function revealNativeFolder(app, folder) {
  var _a;
  if (app.vault.getAbstractFileByPath(folder.path) !== folder) return false;
  const explorer = (_a = app.internalPlugins) == null ? void 0 : _a.getEnabledPluginById("file-explorer");
  if (typeof (explorer == null ? void 0 : explorer.revealInFolder) !== "function") return false;
  try {
    explorer.revealInFolder(folder);
    return true;
  } catch (e) {
    return false;
  }
}
function nativeDragPaths(app) {
  var _a;
  const payload = (_a = app.dragManager) == null ? void 0 : _a.draggable;
  if (!payload) return null;
  const files = payload.type === "files" && Array.isArray(payload.files) ? payload.files : payload.type === "file" || payload.type === "folder" ? [payload.file] : [];
  if (!files.length || !files.every((file) => (file instanceof import_obsidian3.TFile || file instanceof import_obsidian3.TFolder) && !(file instanceof import_obsidian3.TFolder && file.isRoot()) && app.vault.getAbstractFileByPath(file.path) === file)) return null;
  return [...new Set(files.map((file) => file.path))];
}
function startNativeDrag(app, event, files, elements) {
  var _a;
  const manager = app.dragManager;
  if (!event.dataTransfer || !files.length || !manager || typeof manager.onDragStart !== "function" || typeof manager.onDragEnd !== "function" || typeof manager.dragFiles !== "function" || typeof manager.dragFile !== "function" || typeof manager.dragFolder !== "function") return null;
  const first = files[0];
  const payload = files.length > 1 ? manager.dragFiles(event, files) : first instanceof import_obsidian3.TFile ? manager.dragFile(event, first) : manager.dragFolder(event, first);
  if (!payload) return null;
  try {
    (_a = manager.updateSource) == null ? void 0 : _a.call(manager, elements, "is-being-dragged");
    manager.onDragStart(event, payload);
  } catch (error) {
    if (manager.draggable === payload) manager.onDragEnd();
    throw error;
  }
  return () => {
    if (manager.draggable === payload) manager.onDragEnd();
  };
}
function searchAvailable(app) {
  const plugins = app.internalPlugins;
  return !!plugins && typeof plugins.getEnabledPluginById === "function" && !!plugins.getEnabledPluginById("global-search");
}
function folderSearchQuery(path) {
  const escaped = path.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  return `path:/^${escaped}\\// ()`;
}
async function openFolderSearch(app, path) {
  const query = folderSearchQuery(path);
  const leaf = await app.workspace.ensureSideLeaf("search", "left", { active: true, reveal: true, state: { query } });
  const input = leaf.view.containerEl.querySelector(".search-row input");
  if (input && input.value === query) {
    input.focus();
    input.setSelectionRange(query.length - 1, query.length - 1);
  }
}

// src/view.ts
var VIEW_TYPE = "folder-pin-view";
var nextLabelId = 0;
var FolderPinView = class extends import_obsidian4.ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.dropRows = [];
    this.resizeState = null;
    this.hoverParent = null;
    this.hoverFolder = null;
    this.dragPreviewParent = null;
    this.dragScroll = null;
    this.subfolderSignature = "";
    this.subfolderDrag = null;
    this.moving = false;
    this.containerLabels = [];
    this.pinSignature = "";
    this.rows = /* @__PURE__ */ new Map();
    this.visible = [];
    this.focusedPath = null;
    this.selectedPaths = /* @__PURE__ */ new Set();
    this.selectionAnchor = null;
    this.selectionMode = false;
    this.renderedZone = null;
    this.lastActive = null;
    this.dragPath = null;
    this.fileDrag = null;
    this.endNativeDrag = null;
    this.editor = null;
    this.creationId = 0;
    this.navigationId = 0;
    this.openingPath = null;
    this.deletingPaths = /* @__PURE__ */ new Set();
    this.closed = false;
    this.lastLanguage = "";
    this.t = (key) => this.plugin.t(key);
    this.onResolutionChange = () => {
      this.watchResolution();
      this.refreshGuides();
    };
  }
  get data() {
    return this.plugin.data;
  }
  getViewType() {
    return VIEW_TYPE;
  }
  getDisplayText() {
    return this.t("title");
  }
  getIcon() {
    return "pin";
  }
  async onOpen() {
    this.closed = false;
    this.contentEl.empty();
    this.contentEl.addClass("fpv-root");
    this.toolbar = this.contentEl.createDiv({ cls: "nav-header fpv-toolbar", attr: { role: "toolbar" } });
    this.navigationEl = this.contentEl.createDiv({ cls: "fpv-navigation" });
    const parentColumn = this.navigationEl.createDiv({ cls: "fpv-column" });
    this.pinBar = parentColumn.createDiv({ cls: "fpv-bar", attr: { role: "tablist" } });
    this.subfolderColumn = this.navigationEl.createDiv({ cls: "fpv-column fpv-child-column" });
    this.subfolderBar = this.subfolderColumn.createDiv({ cls: "fpv-bar fpv-subfolder-bar", attr: { role: "tablist" } });
    this.childEmpty = this.subfolderColumn.createDiv({ cls: "fpv-child-empty" });
    this.separator = this.contentEl.createDiv({ cls: "fpv-separator", attr: {
      role: "separator",
      tabindex: "0",
      "aria-orientation": "horizontal",
      "aria-valuemin": "20",
      "aria-valuemax": "60"
    } });
    this.setupResize();
    this.selectionBar = this.contentEl.createDiv({ cls: "fpv-selection-bar", attr: { hidden: "" } });
    this.selectionLabel = this.selectionBar.createSpan({ attr: { role: "status", "aria-live": "polite" } });
    this.selectionDone = this.selectionBar.createEl("button", { attr: { type: "button" } });
    this.selectionDone.addEventListener("click", () => this.toggleSelectionMode(false));
    this.location = this.contentEl.createDiv("fpv-location");
    this.locationPath = this.location.createSpan();
    this.locationBack = this.location.createEl("button", { attr: { type: "button" } });
    this.locationBack.addEventListener("click", () => {
      var _a;
      const pin = (_a = this.data.activeFolderPath) != null ? _a : this.data.pinnedFolders[0];
      if (pin) this.selectRegion(pin);
      else this.browseFolder(this.app.vault.getRoot());
    });
    this.tree = this.contentEl.createDiv({ cls: "fpv-tree", attr: { role: "tree", tabindex: "0" } });
    this.dragHint = this.contentEl.createDiv({ cls: "fpv-drag-hint", attr: { hidden: "", role: "status", "aria-live": "polite" } });
    this.containerLabels = [];
    for (const [container, key] of [[this.toolbar, "title"], [this.pinBar, "regions"], [this.subfolderBar, "subfolders"], [this.tree, "files"]]) {
      const id = `fpv-label-${++nextLabelId}`;
      const label = this.contentEl.createSpan({ attr: { id, hidden: "" } });
      container.setAttribute("aria-labelledby", id);
      this.containerLabels.push({ el: label, key });
    }
    this.registerDomEvent(this.tree, "scroll", () => {
      this.captureScroll();
      this.plugin.persist();
    });
    this.registerDomEvent(this.tree, "keydown", (event) => this.onTreeKey(event));
    this.registerDomEvent(this.tree, "dragover", (event) => {
      this.scrollDuringDrag(this.tree, event);
      if (!event.target.closest(".fpv-folder")) this.cancelFolderHover();
    });
    this.attachMoveTarget(this.tree, () => this.rootFolder(), void 0, true);
    this.registerDomEvent(this.tree, "dragleave", (event) => {
      if (!event.relatedTarget || !this.tree.contains(event.relatedTarget)) this.stopDragScroll();
    });
    this.registerDomEvent(this.tree, "contextmenu", (event) => {
      if (event.target === this.tree || event.target.closest(".fpv-empty")) {
        event.preventDefault();
        const menu = this.creationMenu(new import_obsidian4.Menu(), this.rootPath());
        const folder = this.rootFolder();
        if (folder) this.plugin.extendFileMenu(menu, folder);
        this.selectionMenu(menu).showAtMouseEvent(event);
      }
    });
    this.registerDomEvent(this.pinBar, "wheel", (event) => {
      if (this.data.layout === "vertical") return;
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || this.pinBar.scrollWidth <= this.pinBar.clientWidth) return;
      const old = this.pinBar.scrollLeft;
      this.pinBar.scrollLeft += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? this.pinBar.clientWidth : 1);
      if (old !== this.pinBar.scrollLeft) event.preventDefault();
    }, { passive: false });
    this.registerDomEvent(this.pinBar, "scroll", () => this.updateOverflow());
    this.registerDomEvent(this.subfolderBar, "wheel", (event) => {
      if (this.data.layout === "vertical") return;
      const bar = this.subfolderBar;
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || bar.scrollWidth <= bar.clientWidth) return;
      const old = bar.scrollLeft;
      bar.scrollLeft += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? bar.clientWidth : 1);
      if (old !== bar.scrollLeft) event.preventDefault();
    }, { passive: false });
    this.registerDomEvent(this.subfolderBar, "scroll", () => this.updateOverflow());
    for (const bar of [this.pinBar, this.subfolderBar]) {
      this.registerDomEvent(bar, "dragover", (event) => this.scrollDuringDrag(bar, event));
      this.registerDomEvent(bar, "dragleave", (event) => {
        if (!event.relatedTarget || !bar.contains(event.relatedTarget)) this.stopDragScroll();
      });
    }
    this.registerDomEvent(this.contentEl.doc, "dragend", () => this.clearFileDrag());
    this.registerDomEvent(this.contentEl.doc, "drop", () => this.clearFileDrag());
    this.registerDomEvent(this.contentEl.doc, "keydown", (event) => {
      if (event.key === "Escape") this.clearFileDrag();
    });
    this.registerDomEvent(this.contentEl.win, "blur", () => this.clearFileDrag());
    this.registerDomEvent(this.contentEl.win, "resize", () => this.refreshGuides());
    this.watchResolution();
    this.localize();
    if (this.data.autoReveal) this.revealActive();
  }
  async onClose() {
    var _a;
    this.creationId++;
    this.captureScroll();
    this.closed = true;
    this.finishResize(false);
    this.clearFileDrag();
    if (this.frame !== void 0) this.contentEl.win.cancelAnimationFrame(this.frame);
    if (this.guideFrame !== void 0) this.contentEl.win.cancelAnimationFrame(this.guideFrame);
    (_a = this.resolutionQuery) == null ? void 0 : _a.removeEventListener("change", this.onResolutionChange);
    this.cancelEditor();
    this.plugin.flushSave();
  }
  onResize() {
    this.schedulePinReveal();
    this.refreshGuides();
  }
  localize() {
    if (!this.tree) return;
    this.lastLanguage = this.plugin.language;
    this.containerLabels.forEach(({ el, key }) => el.setText(this.t(key)));
    this.childEmpty.setText(this.t("noSubfolders"));
    this.separator.setAttribute("aria-label", this.t("resizeNavigation"));
    this.separator.title = this.t("resizeNavigationHint");
    this.buildToolbar();
    this.sync();
  }
  sync() {
    var _a;
    if (!this.tree || this.closed) return;
    if (this.lastLanguage !== this.plugin.language) {
      this.localize();
      return;
    }
    this.validateSubfolder();
    if (this.data.browseFolderPath && !(this.app.vault.getAbstractFileByPath(this.data.browseFolderPath) instanceof import_obsidian4.TFolder)) this.data.browseFolderPath = null;
    if (this.renderedZone !== zoneKey(browsingPath(this.data)) && !((_a = this.editor) == null ? void 0 : _a.busy)) {
      this.creationId++;
      this.cancelEditor();
    }
    this.renderPins();
    this.renderTree(false);
  }
  refreshLayout() {
    if (!this.navigationEl || this.closed) return;
    this.finishResize(false);
    this.clearFileDrag();
    this.applyLayout();
    this.schedulePinReveal();
    this.refreshGuides();
  }
  applyLayout() {
    const vertical = this.data.layout === "vertical";
    this.contentEl.toggleClass("fpv-vertical", vertical);
    this.contentEl.style.setProperty("--fpv-navigation-height", `${this.data.navigationHeight}%`);
    this.navigationEl.hidden = !this.data.pinnedFolders.length;
    this.navigationEl.toggleClass("fpv-single-column", !this.data.showSubfolderBar);
    this.subfolderColumn.hidden = !this.data.showSubfolderBar || !vertical && this.subfolderBar.hidden;
    this.childEmpty.hidden = !this.subfolderBar.hidden;
    this.separator.hidden = !vertical || this.navigationEl.hidden;
    this.separator.setAttribute("aria-valuenow", String(Math.round(this.data.navigationHeight)));
    this.separator.setAttribute("aria-valuetext", `${Math.round(this.data.navigationHeight)}%`);
    for (const bar of [this.pinBar, this.subfolderBar]) bar.setAttribute("aria-orientation", vertical ? "vertical" : "horizontal");
    this.updateOverflow();
  }
  setNavigationHeight(height) {
    this.data.navigationHeight = Math.max(20, Math.min(60, height));
    this.plugin.views().forEach((view) => view.applyLayout());
  }
  setupResize() {
    this.registerDomEvent(this.separator, "pointerdown", (event) => {
      if (this.resizeState || event.button !== 0 || this.data.layout !== "vertical") return;
      const height = this.contentEl.getBoundingClientRect().height;
      if (!height) return;
      event.preventDefault();
      this.separator.focus({ preventScroll: true });
      this.resizeState = { pointer: event.pointerId, startY: event.clientY, startHeight: this.data.navigationHeight, height };
      this.separator.setPointerCapture(event.pointerId);
      this.contentEl.addClass("fpv-resizing");
    });
    this.registerDomEvent(this.separator, "pointermove", (event) => {
      const state = this.resizeState;
      if (state && state.pointer === event.pointerId)
        this.setNavigationHeight(state.startHeight + (event.clientY - state.startY) / state.height * 100);
    });
    this.registerDomEvent(this.separator, "pointerup", (event) => {
      var _a;
      if (((_a = this.resizeState) == null ? void 0 : _a.pointer) === event.pointerId) this.finishResize(true);
    });
    this.registerDomEvent(this.separator, "pointercancel", () => this.finishResize(false));
    this.registerDomEvent(this.separator, "lostpointercapture", () => this.finishResize(true));
    this.registerDomEvent(this.separator, "keydown", (event) => {
      if (event.key === "Escape" && this.resizeState) {
        this.finishResize(false);
        return;
      }
      const step = event.shiftKey ? 5 : 2;
      const value = event.key === "ArrowUp" ? this.data.navigationHeight - step : event.key === "ArrowDown" ? this.data.navigationHeight + step : event.key === "Home" ? 20 : event.key === "End" ? 60 : null;
      if (value === null) return;
      event.preventDefault();
      this.setNavigationHeight(value);
      this.plugin.persist();
    });
    this.registerDomEvent(this.separator, "dblclick", () => {
      this.setNavigationHeight(36);
      this.plugin.persist();
    });
  }
  finishResize(commit) {
    var _a, _b;
    const state = this.resizeState;
    if (!state) return;
    this.resizeState = null;
    if (!commit) this.setNavigationHeight(state.startHeight);
    if ((_b = (_a = this.separator).hasPointerCapture) == null ? void 0 : _b.call(_a, state.pointer)) this.separator.releasePointerCapture(state.pointer);
    this.contentEl.removeClass("fpv-resizing");
    this.plugin.persist();
  }
  tool(icon, key, handler) {
    const button = this.toolbar.createEl("button", { cls: "clickable-icon nav-action-button fpv-tool", attr: { type: "button" } });
    (0, import_obsidian4.setIcon)(button, icon);
    (0, import_obsidian4.setTooltip)(button, this.t(key));
    button.addEventListener("click", handler);
    return button;
  }
  buildToolbar() {
    this.toolbar.empty();
    this.tool("square-pen", "newNote", () => {
      void this.startCreate(false, this.rootPath());
    });
    this.tool("folder-plus", "newFolder", () => {
      void this.startCreate(true, this.rootPath());
    });
    const sort = this.tool("arrow-up-narrow-wide", "sort", () => {
      const menu = new import_obsidian4.Menu();
      SORT_ORDERS.forEach((order, index) => {
        if (index === 2 || index === 4) menu.addSeparator();
        menu.addItem((item) => item.setTitle(this.t(order)).setChecked(this.data.sortOrder === order).onClick(() => {
          this.data.sortOrder = order;
          this.plugin.persist();
          this.plugin.views().forEach((view) => view.renderTree());
        }));
      });
      const rect = sort.getBoundingClientRect();
      menu.showAtPosition({ x: rect.left, y: rect.bottom });
    });
    this.followButton = this.tool("gallery-vertical", "autoReveal", () => {
      this.data.autoReveal = !this.data.autoReveal;
      this.plugin.persist();
      this.plugin.views().forEach((view) => {
        view.updateToolbar();
        if (this.data.autoReveal) view.revealActive();
      });
    });
    this.collapseButton = this.tool("chevrons-up-down", "expand", () => this.toggleAll());
    this.searchButton = this.tool("search", "searchFolder", () => {
      void this.searchFolder();
    });
    this.updateToolbar();
  }
  updateToolbar() {
    if (!this.collapseButton) return;
    this.followButton.toggleClass("is-active", this.data.autoReveal);
    this.followButton.setAttribute("aria-pressed", String(this.data.autoReveal));
    const hasExpanded = getZone(this.data).expanded.length > 0;
    (0, import_obsidian4.setIcon)(this.collapseButton, hasExpanded ? "chevrons-down-up" : "chevrons-up-down");
    (0, import_obsidian4.setTooltip)(this.collapseButton, this.t(hasExpanded ? "collapse" : "expand"));
    const path = this.rootPath();
    this.searchButton.disabled = !path || !this.rootFolder();
    const temporary = this.data.browseFolderPath;
    this.location.hidden = !temporary;
    this.locationPath.setText(temporary != null ? temporary : "");
    this.locationPath.title = temporary != null ? temporary : "";
    this.locationBack.setText(this.t(this.data.pinnedFolders.length ? "returnToPins" : "returnToRoot"));
    (0, import_obsidian4.setTooltip)(this.searchButton, path ? `${this.t("searchFolder")}: ${path}` : this.t("searchNoFolder"));
    this.updateSelectionBar();
  }
  async searchFolder() {
    const folder = this.rootFolder();
    if (!folder || folder.isRoot()) {
      new import_obsidian4.Notice(this.t("searchNoFolder"));
      return;
    }
    if (!searchAvailable(this.app)) {
      new import_obsidian4.Notice(this.t("searchUnavailable"));
      return;
    }
    try {
      await openFolderSearch(this.app, folder.path);
    } catch (error) {
      this.reportError(error);
    }
  }
  toggleSelectionMode(enabled = !this.selectionMode) {
    this.selectionMode = enabled;
    this.selectedPaths.clear();
    this.selectionAnchor = null;
    this.updateSelection();
    this.tree.focus({ preventScroll: true });
  }
  updateSelectionBar() {
    if (!this.selectionBar) return;
    this.selectionBar.hidden = !this.selectionMode && this.selectedPaths.size < 2;
    this.selectionLabel.setText(`${this.selectionMode ? this.t("selectionMode") + " \xB7 " : ""}${this.t("selectionCount")} ${this.selectedPaths.size}`);
    this.selectionDone.setText(this.t("selectionDone"));
  }
  selectionMenu(menu) {
    menu.addSeparator();
    return menu.addItem((item) => item.setTitle(this.t("selectionMode")).setIcon("list-checks").setChecked(this.selectionMode).onClick(() => this.toggleSelectionMode()));
  }
  needsRefresh(file) {
    var _a;
    const root = this.rootPath();
    const parent = (_a = this.dragPreviewParent) != null ? _a : this.data.activeFolderPath;
    return containsPath(root, file.path) || this.data.showSubfolderBar && file instanceof import_obsidian4.TFolder && !!parent && directChild(parent, file.path);
  }
  rootPath() {
    var _a;
    return (_a = browsingPath(this.data)) != null ? _a : "";
  }
  rootFolder() {
    const root = this.rootPath() ? this.app.vault.getAbstractFileByPath(this.rootPath()) : this.app.vault.getRoot();
    return root instanceof import_obsidian4.TFolder ? root : null;
  }
  renderPins() {
    var _a;
    const signature = JSON.stringify([this.data.pinnedFolders, this.plugin.language]);
    if (signature !== this.pinSignature) {
      const scroll = this.pinBar.scrollLeft;
      const scrollTop = this.pinBar.scrollTop;
      const hadFocus = this.pinBar.contains(this.contentEl.doc.activeElement);
      this.pinBar.empty();
      this.pinSignature = signature;
      this.data.pinnedFolders.forEach((path) => {
        const button = this.pinBar.createEl("button", {
          cls: "fpv-pin",
          text: path.split("/").pop() || path,
          attr: { type: "button", role: "tab", draggable: "true", "data-path": path, "aria-label": path }
        });
        (0, import_obsidian4.setTooltip)(button, path);
        button.addEventListener("click", () => this.selectRegion(path));
        button.addEventListener("contextmenu", (event) => {
          event.preventDefault();
          new import_obsidian4.Menu().addItem((item) => item.setTitle(this.t("unpin")).setIcon("pin-off").onClick(() => {
            void this.plugin.setPinned(path, false);
          })).showAtMouseEvent(event);
        });
        button.addEventListener("keydown", (event) => {
          var _a2, _b, _c;
          const pins = this.data.pinnedFolders;
          let index = pins.indexOf(path);
          const vertical = this.data.layout === "vertical";
          if (vertical && event.key === "ArrowRight") {
            (_b = (_a2 = this.subfolderBar.querySelector(".is-active")) != null ? _a2 : this.subfolderBar.querySelector(".fpv-pin")) == null ? void 0 : _b.focus();
            event.preventDefault();
            return;
          }
          if (event.key === (vertical ? "ArrowUp" : "ArrowLeft")) index = (index + pins.length - 1) % pins.length;
          else if (event.key === (vertical ? "ArrowDown" : "ArrowRight")) index = (index + 1) % pins.length;
          else if (event.key === "Home") index = 0;
          else if (event.key === "End") index = pins.length - 1;
          else return;
          event.preventDefault();
          this.selectRegion(pins[index]);
          (_c = this.activePin()) == null ? void 0 : _c.focus({ preventScroll: true });
        });
        button.addEventListener("dragstart", (event) => {
          var _a2;
          if (this.editor || this.moving) {
            event.preventDefault();
            return;
          }
          this.clearFileDrag();
          this.subfolderDrag = null;
          this.dragPath = path;
          button.addClass("is-dragging");
          (_a2 = event.dataTransfer) == null ? void 0 : _a2.setData("text/plain", path);
          if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
        });
        button.addEventListener("dragend", () => {
          this.stopDragScroll();
          this.dragPath = null;
          this.pinBar.querySelectorAll(".is-dragging, .drag-over").forEach((el) => el.classList.remove("is-dragging", "drag-over"));
        });
        button.addEventListener("dragover", (event) => {
          if (this.moveDragPaths()) return;
          if (!this.dragPath || this.dragPath === path) return;
          event.preventDefault();
          button.addClass("drag-over");
        });
        button.addEventListener("dragleave", () => button.removeClass("drag-over"));
        button.addEventListener("drop", (event) => {
          var _a2;
          if (this.moveDragPaths()) return;
          if (!this.dragPath) return;
          event.preventDefault();
          const from = this.data.pinnedFolders.indexOf((_a2 = this.dragPath) != null ? _a2 : "");
          const to = this.data.pinnedFolders.indexOf(path);
          this.dragPath = null;
          button.removeClass("drag-over");
          if (from < 0 || to < 0 || from === to) return;
          const [moved] = this.data.pinnedFolders.splice(from, 1);
          this.data.pinnedFolders.splice(to, 0, moved);
          this.plugin.persist();
          this.plugin.views().forEach((view) => view.renderPins());
        });
        this.attachMoveTarget(button, () => this.app.vault.getAbstractFileByPath(path), path);
      });
      this.pinBar.scrollLeft = scroll;
      this.pinBar.scrollTop = scrollTop;
      this.updatePinSelection();
      if (hadFocus) (_a = this.activePin()) == null ? void 0 : _a.focus({ preventScroll: true });
    } else this.updatePinSelection();
    this.pinBar.hidden = this.data.pinnedFolders.length === 0;
    this.renderSubfolders();
    this.schedulePinReveal();
  }
  validateSubfolder() {
    var _a;
    const path = this.data.activeSubfolderPath;
    if (path && (!this.data.showSubfolderBar || !this.data.activeFolderPath || !directChild(this.data.activeFolderPath, path) || !(this.app.vault.getAbstractFileByPath(path) instanceof import_obsidian4.TFolder))) {
      this.captureScroll();
      this.data.activeSubfolderPath = null;
      this.creationId++;
      if (!((_a = this.editor) == null ? void 0 : _a.busy)) this.cancelEditor();
      this.selectedPaths.clear();
      this.selectionMode = false;
      this.selectionAnchor = null;
      this.focusedPath = null;
      this.plugin.persist();
    }
  }
  renderSubfolders() {
    var _a, _b, _c, _d;
    this.childEmpty.setText(this.t(this.data.browseFolderPath && !this.data.activeFolderPath ? "unpinnedLocation" : "noSubfolders"));
    const parent = (_a = this.dragPreviewParent) != null ? _a : this.data.activeFolderPath;
    const folder = parent ? this.app.vault.getAbstractFileByPath(parent) : null;
    const children = folder instanceof import_obsidian4.TFolder ? folder.children.filter((file) => file instanceof import_obsidian4.TFolder) : [];
    const names = comparator("name-asc", this.plugin.language === "zh" ? "zh-CN" : "en");
    const paths2 = children.sort((a, b) => names({ name: a.name, folder: true }, { name: b.name, folder: true })).map((file) => file.path);
    const saved = parent ? (_b = this.data.subfolderOrders[zoneKey(parent)]) != null ? _b : [] : [];
    const currentPaths = new Set(paths2);
    const savedPaths = new Set(saved);
    const order = [...saved.filter((path) => currentPaths.has(path)), ...paths2.filter((path) => !savedPaths.has(path))];
    const signature = JSON.stringify([parent, this.data.showSubfolderBar, order, this.plugin.language]);
    if (signature !== this.subfolderSignature) {
      const sameParent = this.subfolderBar.dataset.parent === (parent != null ? parent : "");
      const scroll = sameParent ? this.subfolderBar.scrollLeft : 0;
      const scrollTop = sameParent ? this.subfolderBar.scrollTop : 0;
      const hadFocus = this.subfolderBar.contains(this.contentEl.doc.activeElement);
      const focusedTab = hadFocus && sameParent ? this.contentEl.doc.activeElement.dataset.path : null;
      const source = this.subfolderDrag && this.fileDrag ? this.subfolderBar.querySelector(".is-dragging") : null;
      for (const child of Array.from(this.subfolderBar.children)) if (child !== source) child.remove();
      if (source) {
        source.addClass("fpv-drag-source");
        source.removeClass("is-active");
        source.setAttribute("aria-hidden", "true");
        source.tabIndex = -1;
      }
      this.subfolderBar.dataset.parent = parent != null ? parent : "";
      this.subfolderSignature = signature;
      if (this.data.showSubfolderBar && parent) for (const path of order) {
        const button = this.subfolderBar.createEl("button", {
          cls: "fpv-pin fpv-subfolder",
          text: path.split("/").pop(),
          attr: { type: "button", role: "tab", draggable: "true", "data-path": path }
        });
        (0, import_obsidian4.setTooltip)(button, path);
        button.addEventListener("click", () => this.selectSubfolder(path));
        button.addEventListener("contextmenu", (event) => {
          event.preventDefault();
          event.stopPropagation();
          const folder2 = this.app.vault.getAbstractFileByPath(path);
          if (folder2 instanceof import_obsidian4.TFolder) this.fileMenu(folder2, false).showAtMouseEvent(event);
        });
        button.addEventListener("keydown", (event) => {
          var _a2, _b2, _c2;
          let index = order.indexOf(path);
          const vertical = this.data.layout === "vertical";
          if (vertical && event.key === "ArrowLeft") {
            event.preventDefault();
            (_a2 = this.activePin()) == null ? void 0 : _a2.focus();
            return;
          }
          if (event.key === (vertical ? "ArrowUp" : "ArrowLeft")) index = (index + order.length - 1) % order.length;
          else if (event.key === (vertical ? "ArrowDown" : "ArrowRight")) index = (index + 1) % order.length;
          else if (event.key === "Home") index = 0;
          else if (event.key === "End") index = order.length - 1;
          else if (event.key === "Escape") {
            event.preventDefault();
            this.selectRegion(parent);
            (_b2 = this.activePin()) == null ? void 0 : _b2.focus();
            return;
          } else return;
          event.preventDefault();
          this.selectSubfolder(order[index]);
          (_c2 = this.subfolderBar.querySelector(".is-active")) == null ? void 0 : _c2.focus({ preventScroll: true });
        });
        button.addEventListener("dragstart", (event) => {
          if (this.editor || this.moving || !event.dataTransfer) {
            event.preventDefault();
            return;
          }
          this.clearFileDrag();
          this.subfolderDrag = { parent, path };
          this.beginFileDrag(event, [path], [button]);
        });
        button.addEventListener("dragend", () => this.clearFileDrag());
        button.addEventListener("dragover", (event) => {
          const edge = this.subfolderDropEdge(event, button, parent, path);
          button.removeClass("fpv-insert-before", "fpv-insert-after");
          if (!edge) return;
          event.preventDefault();
          event.stopImmediatePropagation();
          this.cancelDragHover();
          this.cancelFolderHover();
          button.removeClass("fpv-drop-target", "fpv-drop-invalid");
          button.addClass(`fpv-insert-${edge}`);
          if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
          this.showDragHint(event, this.t("reorderFolders"));
          this.scrollDuringDrag(this.subfolderBar, event);
        });
        button.addEventListener("drop", (event) => {
          const edge = this.subfolderDropEdge(event, button, parent, path);
          if (!edge) return;
          const source2 = this.subfolderDragSource();
          event.preventDefault();
          event.stopImmediatePropagation();
          const next = order.filter((entry) => entry !== source2.path);
          const to = next.indexOf(path);
          if (to < 0 || !order.includes(source2.path)) return;
          next.splice(to + (edge === "after" ? 1 : 0), 0, source2.path);
          this.plugin.views().forEach((view) => view.clearFileDrag());
          this.data.subfolderOrders[zoneKey(parent)] = next;
          this.plugin.persist();
          this.plugin.views().forEach((view) => view.renderPins());
        });
        this.attachMoveTarget(button, () => this.app.vault.getAbstractFileByPath(path));
      }
      this.subfolderBar.scrollLeft = scroll;
      this.subfolderBar.scrollTop = scrollTop;
      if (hadFocus && !source) (_d = (_c = Array.from(this.subfolderBar.querySelectorAll(".fpv-pin")).find((button) => button.dataset.path === (focusedTab != null ? focusedTab : this.data.activeSubfolderPath))) != null ? _c : this.activePin()) == null ? void 0 : _d.focus({ preventScroll: true });
    }
    this.subfolderBar.hidden = !this.data.showSubfolderBar || !order.length && !this.subfolderBar.querySelector(".fpv-drag-source");
    this.subfolderBar.querySelectorAll(".fpv-pin:not(.fpv-drag-source)").forEach((button, index) => {
      const active = button.dataset.path === this.data.activeSubfolderPath;
      button.toggleClass("is-active", active);
      button.setAttribute("aria-selected", String(active));
      button.tabIndex = active || !this.data.activeSubfolderPath && index === 0 ? 0 : -1;
    });
    this.applyLayout();
  }
  selectSubfolder(path) {
    var _a;
    if (((_a = this.editor) == null ? void 0 : _a.busy) || this.moving || !this.data.showSubfolderBar || !this.data.activeFolderPath || !directChild(this.data.activeFolderPath, path) || !(this.app.vault.getAbstractFileByPath(path) instanceof import_obsidian4.TFolder)) return;
    this.plugin.views().forEach((view) => view.navigationId++);
    this.creationId++;
    this.captureScroll();
    this.cancelEditor();
    this.data.browseFolderPath = null;
    this.data.activeSubfolderPath = path;
    this.focusedPath = null;
    this.selectedPaths.clear();
    this.selectionAnchor = null;
    this.selectionMode = false;
    this.plugin.persist();
    this.plugin.refreshViews();
  }
  updatePinSelection() {
    this.pinBar.querySelectorAll(".fpv-pin").forEach((button) => {
      const selected = button.dataset.path === this.data.activeFolderPath;
      button.toggleClass("is-active", selected);
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
    });
  }
  activePin() {
    return this.pinBar.querySelector(".fpv-pin.is-active");
  }
  schedulePinReveal() {
    if (!this.pinBar || this.closed) return;
    if (this.frame !== void 0) this.contentEl.win.cancelAnimationFrame(this.frame);
    this.frame = this.contentEl.win.requestAnimationFrame(() => {
      this.frame = void 0;
      for (const container of [this.pinBar, this.subfolderBar]) {
        const button = container.querySelector(".is-active");
        if (!button || container.hidden) continue;
        const bar = container.getBoundingClientRect();
        const rect = button.getBoundingClientRect();
        if (this.data.layout === "vertical") {
          const start = rect.top - bar.top + container.scrollTop;
          container.scrollTop = revealScroll(container.scrollTop, container.clientHeight, start - 4, rect.height + 8);
        } else {
          const start = rect.left - bar.left + container.scrollLeft;
          container.scrollLeft = revealScroll(container.scrollLeft, container.clientWidth, start - 8, rect.width + 16);
        }
      }
      this.updateOverflow();
    });
  }
  updateOverflow() {
    for (const bar of [this.pinBar, this.subfolderBar]) {
      const vertical = this.data.layout === "vertical";
      const scroll = vertical ? bar.scrollTop : bar.scrollLeft;
      const viewport = vertical ? bar.clientHeight : bar.clientWidth;
      const size = vertical ? bar.scrollHeight : bar.scrollWidth;
      bar.toggleClass("has-before", scroll > 1);
      bar.toggleClass("has-after", scroll + viewport < size - 1);
    }
  }
  selectRegion(path) {
    var _a;
    if (((_a = this.editor) == null ? void 0 : _a.busy) || !this.data.pinnedFolders.includes(path)) return;
    this.plugin.views().forEach((view) => view.navigationId++);
    this.creationId++;
    this.captureScroll();
    this.cancelEditor();
    this.data.browseFolderPath = null;
    this.data.activeFolderPath = path;
    this.data.activeSubfolderPath = null;
    this.focusedPath = null;
    this.selectedPaths.clear();
    this.selectionMode = false;
    this.selectionAnchor = null;
    this.plugin.persist();
    this.plugin.refreshViews();
  }
  canBrowseFolder() {
    var _a;
    return !!this.tree && !this.closed && !this.moving && !((_a = this.editor) == null ? void 0 : _a.busy);
  }
  browseFolder(folder) {
    var _a;
    if (!this.canBrowseFolder() || this.app.vault.getAbstractFileByPath(folder.path) !== folder) return false;
    const path = folder.isRoot() ? null : folder.path;
    const parent = path ? this.data.pinnedFolders.includes(path) ? path : (_a = revealZone(this.data.pinnedFolders, this.data.activeFolderPath, path)) != null ? _a : null : null;
    this.plugin.views().forEach((view) => {
      view.captureScroll();
      view.creationId++;
      view.navigationId++;
      view.cancelEditor();
      view.clearFileDrag();
      view.focusedPath = null;
      view.selectedPaths.clear();
      view.selectionAnchor = null;
      view.selectionMode = false;
    });
    this.data.activeFolderPath = parent;
    this.data.activeSubfolderPath = path && parent && path !== parent && this.data.showSubfolderBar ? parent + "/" + path.slice(parent.length + 1).split("/")[0] : null;
    this.data.browseFolderPath = path !== parent && path !== this.data.activeSubfolderPath ? path : null;
    const active = this.app.workspace.getActiveFile();
    if (active && containsPath(path, active.path)) {
      const zone = getZone(this.data);
      zone.expanded = [.../* @__PURE__ */ new Set([...zone.expanded, ...ancestorPaths(active.path, path)])];
      this.focusedPath = active.path;
    }
    this.plugin.persist();
    this.plugin.refreshViews();
    const row = this.focusedPath ? this.rows.get(this.focusedPath) : null;
    if (row) this.revealRow(row);
    this.schedulePinReveal();
    return true;
  }
  captureScroll() {
    if (!this.tree || this.renderedZone === null) return;
    const zone = this.data.zones[this.renderedZone];
    if (zone) zone.scrollTop = this.tree.scrollTop;
  }
  hidesParentFolders() {
    return !this.data.showParentFolders && this.data.showSubfolderBar && !!this.data.activeFolderPath && !this.data.browseFolderPath && !this.data.activeSubfolderPath;
  }
  containingSubfolder(parent, path) {
    if (!parent || path === parent || !containsPath(parent, path)) return null;
    const child = parent + "/" + path.slice(parent.length + 1).split("/")[0];
    return this.app.vault.getAbstractFileByPath(child) instanceof import_obsidian4.TFolder ? child : null;
  }
  renderTree(capture = true, editingPath) {
    var _a, _b, _c;
    if (!this.tree || this.closed || this.editor) return;
    this.validateSubfolder();
    this.renderSubfolders();
    if (capture) this.captureScroll();
    const hadFocus = this.tree.contains(this.contentEl.doc.activeElement);
    const previousIndex = this.visible.findIndex((file) => file.path === this.focusedPath);
    this.tree.empty();
    this.rows.clear();
    this.visible = [];
    this.renderedZone = zoneKey(browsingPath(this.data));
    const root = this.rootFolder();
    const hideFolders = this.hidesParentFolders();
    if (root) this.drawChildren(root, 0, new Set(getZone(this.data).expanded), hideFolders, editingPath);
    if (!this.visible.length) this.tree.createDiv({ cls: "fpv-empty", text: root ? this.t(hideFolders && root.children.some((file) => file instanceof import_obsidian4.TFolder) ? "parentNotesEmpty" : "empty") : this.t("missing") });
    const visiblePaths = new Set(this.visible.map((file) => file.path));
    this.selectedPaths = new Set([...this.selectedPaths].filter((path) => visiblePaths.has(path)));
    if (this.selectionAnchor && !visiblePaths.has(this.selectionAnchor)) this.selectionAnchor = null;
    if (!this.data.pinnedFolders.length) this.tree.createDiv({ cls: "fpv-empty fpv-hint", text: this.t("pinHint") });
    this.tree.scrollTop = getZone(this.data).scrollTop;
    if (!this.focusedPath || !this.rows.has(this.focusedPath)) {
      const active = (_a = this.app.workspace.getActiveFile()) == null ? void 0 : _a.path;
      this.focusedPath = active && this.rows.has(active) ? active : (_c = (_b = this.visible[Math.max(0, Math.min(previousIndex, this.visible.length - 1))]) == null ? void 0 : _b.path) != null ? _c : null;
    }
    this.updateHighlight();
    this.updateSelection();
    this.updateTabStops();
    if (hadFocus) this.focusRow(this.focusedPath, false);
    this.updateToolbar();
    this.refreshGuides();
  }
  drawChildren(root, depth, expanded, hideRootFolders = false, editingPath) {
    const compare = comparator(this.data.sortOrder, this.plugin.language === "zh" ? "zh-CN" : "en");
    const sortInfo = (file) => ({
      name: file.name,
      folder: file instanceof import_obsidian4.TFolder,
      mtime: file instanceof import_obsidian4.TFile ? file.stat.mtime : 0,
      ctime: file instanceof import_obsidian4.TFile ? file.stat.ctime : 0
    });
    const stack = [];
    const pushChildren = (folder, level) => {
      const children = hideRootFolders && folder === root ? folder.children.filter((file) => !(file instanceof import_obsidian4.TFolder) || file.path === editingPath) : folder.children;
      const sorted = [...children].sort((a, b) => compare(sortInfo(a), sortInfo(b)));
      for (let index = sorted.length - 1; index >= 0; index--)
        stack.push({ file: sorted[index], depth: level, index, count: sorted.length });
    };
    pushChildren(root, depth);
    while (stack.length) {
      const { file, depth: level, index, count } = stack.pop();
      this.drawRow(file, level, index, count, expanded.has(file.path));
      if (file instanceof import_obsidian4.TFolder && expanded.has(file.path)) pushChildren(file, level + 1);
    }
  }
  drawRow(file, depth, index, count, expanded) {
    const folder = file instanceof import_obsidian4.TFolder;
    const row = this.tree.createDiv({
      cls: "tree-item-self fpv-row" + (folder ? " fpv-folder" : " fpv-file"),
      attr: {
        role: "treeitem",
        tabindex: "-1",
        draggable: "true",
        "data-path": file.path,
        "aria-level": String(depth + 1),
        "aria-posinset": String(index + 1),
        "aria-setsize": String(count)
      }
    });
    row.style.setProperty("--fpv-depth", String(depth));
    this.drawGuides(row, depth);
    const arrow = row.createSpan({ cls: "fpv-arrow", attr: { "aria-hidden": "true" } });
    if (folder) {
      (0, import_obsidian4.setIcon)(arrow, "chevron-right");
      row.setAttribute("aria-expanded", String(expanded));
      arrow.addEventListener("click", (event) => {
        event.stopPropagation();
        if (this.editor) return;
        this.focusedPath = file.path;
        row.focus({ preventScroll: true });
        this.toggleFolder(file.path);
      });
    }
    row.createSpan({ cls: "fpv-name", text: file instanceof import_obsidian4.TFile && file.extension.toLowerCase() === "md" ? file.basename : file.name });
    (0, import_obsidian4.setTooltip)(row, file.path);
    this.rows.set(file.path, row);
    this.visible.push(file);
    row.addEventListener("dragstart", (event) => {
      if (this.editor || this.moving || !event.dataTransfer) {
        event.preventDefault();
        return;
      }
      this.clearFileDrag();
      const paths2 = this.selectedPaths.has(file.path) ? [...this.selectedPaths] : [file.path];
      const elements = paths2.map((path) => this.rows.get(path)).filter((el) => !!el);
      this.beginFileDrag(event, paths2, elements);
    });
    row.addEventListener("dragend", () => this.clearFileDrag());
    if (folder) this.attachMoveTarget(row, () => this.app.vault.getAbstractFileByPath(file.path));
    else this.attachMoveTarget(row, () => file.parent, void 0, true);
    row.addEventListener("focus", () => {
      this.focusedPath = file.path;
      this.updateTabStops();
    });
    row.addEventListener("click", (event) => {
      if (this.editor) return;
      this.focusedPath = file.path;
      if (event.shiftKey) {
        this.selectRange(file.path, event.ctrlKey || event.metaKey);
        row.focus({ preventScroll: true });
        return;
      }
      if (this.selectionMode) {
        this.toggleSelection(file.path);
        row.focus({ preventScroll: true });
        return;
      }
      if (event.ctrlKey || event.metaKey) {
        if (file instanceof import_obsidian4.TFile) {
          this.selectOnly(file.path);
          void this.openFile(file, true);
        } else {
          this.selectionMode = true;
          this.toggleSelection(file.path);
          row.focus({ preventScroll: true });
        }
        return;
      }
      this.selectOnly(file.path);
      if (folder) {
        row.focus({ preventScroll: true });
        this.toggleFolder(file.path);
      } else if (file instanceof import_obsidian4.TFile) void this.openFile(file);
    });
    row.addEventListener("auxclick", (event) => {
      if (event.button === 1 && file instanceof import_obsidian4.TFile) {
        event.preventDefault();
        void this.openFile(file, true);
      }
    });
    row.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!this.selectedPaths.has(file.path)) this.selectOnly(file.path);
      this.focusedPath = file.path;
      row.focus({ preventScroll: true });
      this.fileMenu(file).showAtMouseEvent(event);
    });
  }
  drawGuides(row, depth) {
    for (let level = 0; level < depth; level++) {
      const guide = row.createSpan({ cls: "fpv-guide", attr: { "aria-hidden": "true" } });
      guide.style.setProperty("--fpv-guide-level", String(level));
    }
  }
  watchResolution() {
    var _a;
    (_a = this.resolutionQuery) == null ? void 0 : _a.removeEventListener("change", this.onResolutionChange);
    if (typeof this.contentEl.win.matchMedia !== "function") return;
    this.resolutionQuery = this.contentEl.win.matchMedia(`(resolution: ${this.contentEl.win.devicePixelRatio}dppx)`);
    this.resolutionQuery.addEventListener("change", this.onResolutionChange);
  }
  refreshGuides() {
    if (this.closed || !this.tree) return;
    if (this.guideFrame !== void 0) this.contentEl.win.cancelAnimationFrame(this.guideFrame);
    this.guideFrame = this.contentEl.win.requestAnimationFrame(() => {
      this.guideFrame = void 0;
      const guides = this.tree.querySelectorAll(".fpv-guide");
      if (!guides.length) return;
      const first = this.tree.querySelector('.fpv-row[aria-level="1"]');
      const nested = this.tree.querySelector('.fpv-row[aria-level="2"]');
      const visible = this.tree.querySelector(".fpv-row:not([hidden]), .fpv-editor-row");
      if (!first || !visible || !visible.getBoundingClientRect().width) return;
      const win = this.contentEl.win;
      const padding = parseFloat(win.getComputedStyle(first).paddingLeft);
      const indent = nested ? parseFloat(win.getComputedStyle(nested).paddingLeft) - padding : 20;
      if (!Number.isFinite(padding) || !Number.isFinite(indent)) return;
      const ratio = win.devicePixelRatio || 1, origin = visible.getBoundingClientRect().left;
      this.tree.style.setProperty("--fpv-guide-width", `${1 / ratio}px`);
      for (const guide of Array.from(guides)) {
        const level = Number(guide.style.getPropertyValue("--fpv-guide-level"));
        guide.style.left = `${Math.round((origin + padding + 7 + level * indent) * ratio) / ratio - origin}px`;
      }
    });
  }
  beginFileDrag(event, paths2, elements) {
    if (!event.dataTransfer) return;
    this.fileDrag = paths2;
    event.dataTransfer.setData("application/x-folder-pin-view", paths2[0]);
    event.dataTransfer.effectAllowed = "move";
    const files = paths2.map((path) => this.app.vault.getAbstractFileByPath(path)).filter((entry) => entry !== null);
    try {
      this.endNativeDrag = startNativeDrag(this.app, event, files, elements);
    } catch (error) {
      this.clearFileDrag();
      event.preventDefault();
      this.reportError(error);
      return;
    }
    if (!this.endNativeDrag) new import_obsidian4.Notice(this.t("nativeDragUnavailable"));
    elements.forEach((el) => el.addClass("is-dragging"));
  }
  subfolderDragSource() {
    var _a, _b;
    return (_b = (_a = this.plugin.views().find((view) => view.subfolderDrag && view.fileDrag)) == null ? void 0 : _a.subfolderDrag) != null ? _b : null;
  }
  subfolderDropEdge(event, button, parent, path) {
    const source = this.subfolderDragSource();
    if (!source || source.parent !== parent || source.path === path) return null;
    const rect = button.getBoundingClientRect();
    const vertical = this.data.layout === "vertical";
    const size = vertical ? rect.height : rect.width;
    if (size <= 0) return null;
    const position = vertical ? event.clientY - rect.top : event.clientX - rect.left;
    const edge = Math.min(vertical ? 8 : 20, size * 0.25);
    return position < edge ? "before" : position > size - edge ? "after" : null;
  }
  showDragHint(event, text) {
    if (this.dragHint.textContent !== text) this.dragHint.setText(text);
    this.dragHint.hidden = false;
    this.dragHint.style.left = `${Math.max(8, Math.min(event.clientX + 14, this.contentEl.win.innerWidth - this.dragHint.offsetWidth - 8))}px`;
    this.dragHint.style.top = `${Math.max(8, Math.min(event.clientY + 18, this.contentEl.win.innerHeight - this.dragHint.offsetHeight - 8))}px`;
  }
  clearDropRows() {
    for (const row of this.dropRows) row.removeClass("fpv-drop-group", "fpv-drop-first", "fpv-drop-last");
    this.dropRows = [];
  }
  highlightDropFolder(folder) {
    var _a;
    const start = this.rows.get(folder.path);
    if (!start) return;
    for (let row = start; (row == null ? void 0 : row.dataset.path) && containsPath(folder.path, row.dataset.path); row = row.nextElementSibling) {
      this.dropRows.push(row);
      row.addClass("fpv-drop-group");
    }
    start.addClass("fpv-drop-first");
    (_a = this.dropRows[this.dropRows.length - 1]) == null ? void 0 : _a.addClass("fpv-drop-last");
  }
  clearFileDrag() {
    var _a, _b;
    this.dropPreview = void 0;
    this.clearDropRows();
    this.cancelDragHover();
    this.cancelFolderHover();
    this.stopDragScroll();
    (_a = this.endNativeDrag) == null ? void 0 : _a.call(this);
    this.endNativeDrag = null;
    this.fileDrag = null;
    this.subfolderDrag = null;
    this.dragPath = null;
    if (this.dragHint) this.dragHint.hidden = true;
    this.contentEl.querySelectorAll(".fpv-drop-target, .fpv-drop-invalid, .is-dragging, .fpv-insert-before, .fpv-insert-after, .drag-over").forEach((el) => el.classList.remove("fpv-drop-target", "fpv-drop-invalid", "is-dragging", "fpv-insert-before", "fpv-insert-after", "drag-over"));
    const retainedSource = (_b = this.subfolderBar) == null ? void 0 : _b.querySelector(".fpv-drag-source");
    if (retainedSource) {
      retainedSource.remove();
      this.subfolderSignature = "";
    }
    if (this.dragPreviewParent !== null) {
      this.dragPreviewParent = null;
      this.pinBar.querySelectorAll(".is-drag-preview").forEach((el) => el.classList.remove("is-drag-preview"));
      if (!this.closed) this.renderSubfolders();
    } else if (retainedSource && !this.closed) this.renderSubfolders();
  }
  moveDragPaths() {
    var _a;
    if (this.closed || this.moving || this.editor || this.dragPath) return null;
    return (_a = this.fileDrag) != null ? _a : nativeDragPaths(this.app);
  }
  cancelDragHover() {
    if (this.hoverTimer !== void 0) this.contentEl.win.clearTimeout(this.hoverTimer);
    this.hoverTimer = void 0;
    this.hoverParent = null;
  }
  cancelFolderHover() {
    if (this.folderHoverTimer !== void 0) this.contentEl.win.clearTimeout(this.folderHoverTimer);
    this.folderHoverTimer = void 0;
    this.hoverFolder = null;
  }
  previewFolder(folder) {
    if (this.hoverFolder === folder.path) return;
    this.cancelFolderHover();
    const row = this.rows.get(folder.path);
    if (!row || row.getAttribute("aria-expanded") === "true") return;
    this.hoverFolder = folder.path;
    this.folderHoverTimer = this.contentEl.win.setTimeout(() => {
      this.folderHoverTimer = void 0;
      this.hoverFolder = null;
      const paths2 = this.moveDragPaths();
      if (!paths2 || this.rows.get(folder.path) !== row) return;
      const plan = planMove(this.app.vault, paths2, folder);
      if (plan.error || !plan.moves.length) return;
      const zone = getZone(this.data);
      zone.expanded = [.../* @__PURE__ */ new Set([...zone.expanded, folder.path])];
      const next = row.nextSibling, previousLength = this.visible.length;
      this.drawChildren(folder, Number(row.style.getPropertyValue("--fpv-depth")) + 1, new Set(zone.expanded));
      for (const file of this.visible.slice(previousLength)) this.tree.insertBefore(this.rows.get(file.path), next);
      const byPath = new Map(this.visible.map((file) => [file.path, file]));
      this.visible = Array.from(this.tree.querySelectorAll(".fpv-row")).map((el) => byPath.get(el.dataset.path));
      row.setAttribute("aria-expanded", "true");
      if (this.dropRows[0] === row) {
        this.clearDropRows();
        this.highlightDropFolder(folder);
      }
      this.updateHighlight();
      this.updateSelection();
      this.updateTabStops();
      this.updateToolbar();
      this.refreshGuides();
      this.plugin.persist();
    }, 550);
  }
  previewParent(path) {
    var _a;
    if (this.hoverParent === path) return;
    if (!this.data.showSubfolderBar || ((_a = this.dragPreviewParent) != null ? _a : this.data.activeFolderPath) === path) {
      this.cancelDragHover();
      return;
    }
    this.cancelDragHover();
    this.hoverParent = path;
    this.hoverTimer = this.contentEl.win.setTimeout(() => {
      this.hoverTimer = void 0;
      this.hoverParent = null;
      if (!this.moveDragPaths() || !this.data.pinnedFolders.includes(path) || !(this.app.vault.getAbstractFileByPath(path) instanceof import_obsidian4.TFolder)) return;
      this.dragPreviewParent = path === this.data.activeFolderPath ? null : path;
      this.pinBar.querySelectorAll(".fpv-pin").forEach((button) => button.toggleClass("is-drag-preview", button.dataset.path === this.dragPreviewParent));
      this.renderSubfolders();
    }, 550);
  }
  stopDragScroll() {
    this.dragScroll = null;
    if (this.dragScrollFrame !== void 0) this.contentEl.win.cancelAnimationFrame(this.dragScrollFrame);
    this.dragScrollFrame = void 0;
  }
  scrollDuringDrag(bar, event) {
    if (!this.moveDragPaths() && !this.dragPath && !this.subfolderDrag) return;
    this.dragScroll = { bar, x: event.clientX, y: event.clientY };
    if (this.dragScrollFrame !== void 0) return;
    const tick = () => {
      this.dragScrollFrame = void 0;
      const state = this.dragScroll;
      if (!state || this.closed) return;
      const vertical = state.bar === this.tree || this.data.layout === "vertical";
      const rect = state.bar.getBoundingClientRect();
      const position = vertical ? state.y : state.x;
      const start = vertical ? rect.top : rect.left;
      const end = vertical ? rect.bottom : rect.right;
      const edge = Math.min(28, (end - start) / 3);
      const delta = edge > 0 && position < start + edge ? -Math.ceil((start + edge - position) / edge * 10) : edge > 0 && position > end - edge ? Math.ceil((position - end + edge) / edge * 10) : 0;
      if (!delta) return;
      if (vertical) state.bar.scrollTop += delta;
      else state.bar.scrollLeft += delta;
      this.updateOverflow();
      this.dragScrollFrame = this.contentEl.win.requestAnimationFrame(tick);
    };
    this.dragScrollFrame = this.contentEl.win.requestAnimationFrame(tick);
  }
  attachMoveTarget(element, getTarget, parentPath, content = false) {
    const accepts = (event, paths2) => {
      var _a;
      return !content || !this.editor && (element !== this.tree || event.target === this.tree || ((_a = event.target) == null ? void 0 : _a.closest(".fpv-empty"))) && paths2.every((path) => this.app.vault.getAbstractFileByPath(path) instanceof import_obsidian4.TFile);
    };
    element.addEventListener("dragover", (event) => {
      var _a;
      const paths2 = this.moveDragPaths();
      if (!paths2 || !accepts(event, paths2)) return;
      event.preventDefault();
      event.stopPropagation();
      if (content) this.cancelFolderHover();
      if (element !== this.tree) this.tree.removeClass("fpv-drop-target", "fpv-drop-invalid");
      const target = getTarget();
      const key = JSON.stringify([this.plugin.vaultRevision, paths2]);
      if (target instanceof import_obsidian4.TFolder && (((_a = this.dropPreview) == null ? void 0 : _a.key) !== key || this.dropPreview.target !== target)) {
        this.dropPreview = { key, target, plan: planMove(this.app.vault, paths2, target) };
      }
      const plan = target instanceof import_obsidian4.TFolder ? this.dropPreview.plan : null;
      const valid = !!plan && !plan.error && plan.moves.length > 0;
      const folderRow = target instanceof import_obsidian4.TFolder ? this.rows.get(target.path) : void 0;
      if (!valid || !folderRow || this.dropRows[0] !== folderRow || !element.classList.contains("fpv-row")) {
        this.clearDropRows();
        if (valid && target instanceof import_obsidian4.TFolder && element.classList.contains("fpv-row")) this.highlightDropFolder(target);
      }
      element.toggleClass("fpv-drop-target", valid && !this.dropRows.length && (!content || element === this.tree));
      element.toggleClass("fpv-drop-invalid", !content && (!plan || !!plan.error));
      if (event.dataTransfer) event.dataTransfer.dropEffect = plan && !plan.error && plan.moves.length ? "move" : "none";
      this.showDragHint(event, !plan ? this.t("missing") : plan.error ? this.t(plan.error) : !plan.moves.length ? this.t("sameFolder") : `${this.t("moveTo")}: ${target.path}`);
      if (parentPath) this.previewParent(parentPath);
      if (!content && element.classList.contains("fpv-row") && target instanceof import_obsidian4.TFolder && plan && !plan.error && plan.moves.length) this.previewFolder(target);
      const bar = element.closest(".fpv-bar");
      this.scrollDuringDrag(bar != null ? bar : this.tree, event);
    });
    element.addEventListener("dragleave", (event) => {
      if (event.relatedTarget && element.contains(event.relatedTarget)) return;
      if (this.hoverParent === parentPath) this.cancelDragHover();
      if (this.hoverFolder === element.dataset.path) this.cancelFolderHover();
      element.removeClass("fpv-drop-target", "fpv-drop-invalid", "fpv-insert-before", "fpv-insert-after");
      const next = event.relatedTarget;
      if (!next || !this.dropRows.some((row) => row.contains(next))) this.clearDropRows();
      this.dragHint.hidden = true;
    });
    element.addEventListener("drop", (event) => {
      const paths2 = this.moveDragPaths();
      if (!paths2 || !accepts(event, paths2)) return;
      event.preventDefault();
      event.stopPropagation();
      const target = getTarget();
      const destinationRegion = this.dragPreviewParent;
      this.plugin.views().forEach((view) => view.clearFileDrag());
      if (!(target instanceof import_obsidian4.TFolder)) {
        this.reportError(this.t("missing"));
        return;
      }
      void this.moveToFolder(paths2, target, destinationRegion);
    });
  }
  async moveToFolder(paths2, target, preferredRegion = null) {
    var _a;
    if (this.moving || this.closed) return;
    const plan = planMove(this.app.vault, paths2, target);
    if (plan.error) {
      this.reportError(this.t(plan.error));
      return;
    }
    if (!plan.moves.length) return;
    this.moving = true;
    this.plugin.beginMoveBatch();
    const navigationId = this.navigationId;
    const originParent = this.data.activeFolderPath ? this.app.vault.getAbstractFileByPath(this.data.activeFolderPath) : null;
    let completed = 0;
    try {
      for (const move of plan.moves) {
        const { file, from } = move;
        if (this.app.vault.getAbstractFileByPath(from) !== file) throw new Error(this.t("missing"));
        const current = planMove(this.app.vault, [from], target);
        if (current.error) throw new Error(this.t(current.error));
        if (!current.moves.length) {
          move.path = file.path;
          continue;
        }
        move.path = current.moves[0].path;
        await this.app.fileManager.renameFile(file, move.path);
        completed++;
        this.plugin.recordMoveDestination(target.path);
      }
      if (this.closed || this.navigationId !== navigationId || this.data.activeFolderPath !== ((_a = originParent == null ? void 0 : originParent.path) != null ? _a : null)) return;
      const region = this.data.pinnedFolders.includes(target.path) ? target.path : preferredRegion && this.data.pinnedFolders.includes(preferredRegion) && containsPath(preferredRegion, target.path) ? preferredRegion : this.data.activeFolderPath;
      if (this.data.pinnedFolders.includes(target.path) || region !== this.data.activeFolderPath) {
        this.captureScroll();
        this.data.browseFolderPath = null;
      }
      if (region !== this.data.activeFolderPath) {
        this.captureScroll();
        this.data.activeFolderPath = region;
        this.data.activeSubfolderPath = null;
      }
      const child = region && directChild(region, target.path) ? target.path : !this.data.showParentFolders && !this.data.browseFolderPath ? this.containingSubfolder(region, target.path) : null;
      if (this.data.showSubfolderBar && child) {
        this.captureScroll();
        this.data.activeSubfolderPath = child;
      } else if (!containsPath(browsingPath(this.data), target.path)) {
        this.captureScroll();
        this.data.activeSubfolderPath = null;
      }
      const root = browsingPath(this.data);
      if (containsPath(root, target.path)) {
        const zone = getZone(this.data);
        zone.expanded = [.../* @__PURE__ */ new Set([...zone.expanded, ...ancestorPaths(plan.moves[0].path, root), ...target.path !== root ? [target.path] : []])];
        this.focusedPath = plan.moves[0].path;
        this.selectedPaths = new Set(plan.moves.map((move) => move.path));
        this.selectionAnchor = plan.moves[0].path;
      }
      this.plugin.persist();
    } catch (error) {
      this.reportError(this.t("moveProgress") + `: ${completed}/${plan.moves.length}. ` + (error instanceof Error ? error.message : String(error)));
    } finally {
      this.moving = false;
      this.plugin.endMoveBatch();
      const row = this.rows.get(plan.moves[0].path);
      if (row && this.navigationId === navigationId) this.revealRow(row);
    }
  }
  toggleFolder(path, open) {
    const zone = getZone(this.data);
    const expanded = new Set(zone.expanded);
    if (open != null ? open : !expanded.has(path)) expanded.add(path);
    else expanded.delete(path);
    zone.expanded = [...expanded];
    this.plugin.persist();
    this.renderTree();
  }
  toggleAll() {
    if (this.editor) return;
    const zone = getZone(this.data);
    if (zone.expanded.length) zone.expanded = [];
    else {
      const root = this.rootFolder();
      const stack = root ? [...root.children] : [];
      while (stack.length) {
        const file = stack.pop();
        if (file instanceof import_obsidian4.TFolder) {
          zone.expanded.push(file.path);
          for (const child of file.children) stack.push(child);
        }
      }
    }
    this.plugin.persist();
    this.renderTree();
  }
  activeFileChanged() {
    var _a, _b;
    if (!this.tree || this.closed) return;
    const current = (_b = (_a = this.app.workspace.getActiveFile()) == null ? void 0 : _a.path) != null ? _b : null;
    this.updateHighlight();
    if (!current || current === this.lastActive) return;
    if (current !== this.openingPath) this.creationId++;
    this.lastActive = current;
    if (this.data.autoReveal && !this.editor) this.revealActive();
  }
  revealActive() {
    const file = this.app.workspace.getActiveFile();
    if (!file || this.editor || this.closed) return;
    const inTemporaryFolder = !!this.data.browseFolderPath && containsPath(this.data.browseFolderPath, file.path);
    const target = inTemporaryFolder ? this.data.activeFolderPath : revealZone(this.data.pinnedFolders, this.data.activeFolderPath, file.path);
    if (target === void 0) return;
    const previous = browsingPath(this.data);
    this.captureScroll();
    if (!inTemporaryFolder) this.data.browseFolderPath = null;
    if (target !== this.data.activeFolderPath) this.data.activeSubfolderPath = null;
    this.data.activeFolderPath = target;
    if (this.data.activeSubfolderPath && !containsPath(this.data.activeSubfolderPath, file.path)) this.data.activeSubfolderPath = null;
    if (this.hidesParentFolders()) {
      this.data.activeSubfolderPath = this.containingSubfolder(target, file.path);
    }
    const root = browsingPath(this.data);
    const switched = root !== previous;
    if (switched) this.plugin.views().forEach((view) => view.navigationId++);
    const zone = getZone(this.data);
    const expanded = new Set(zone.expanded);
    const size = expanded.size;
    ancestorPaths(file.path, root).forEach((path) => expanded.add(path));
    zone.expanded = [...expanded];
    if (switched || size !== expanded.size || this.renderedZone !== zoneKey(root)) {
      this.renderPins();
      this.renderTree(!switched);
    }
    if (switched) this.plugin.views().forEach((view) => {
      if (view !== this) view.sync();
    });
    this.updateHighlight();
    const row = this.rows.get(file.path);
    if (row) this.revealRow(row);
    this.lastActive = file.path;
    this.plugin.persist();
  }
  updateHighlight() {
    var _a;
    const path = (_a = this.app.workspace.getActiveFile()) == null ? void 0 : _a.path;
    this.rows.forEach((row, rowPath) => {
      row.toggleClass("is-active", rowPath === path);
    });
  }
  updateTabStops() {
    this.tree.tabIndex = this.rows.size ? -1 : 0;
    this.rows.forEach((row, path) => {
      row.tabIndex = path === this.focusedPath ? 0 : -1;
    });
  }
  revealRow(row) {
    const viewport = this.tree.getBoundingClientRect();
    const rect = row.getBoundingClientRect();
    if (rect.top < viewport.top) this.tree.scrollTop -= viewport.top - rect.top;
    else if (rect.bottom > viewport.bottom) this.tree.scrollTop += rect.bottom - viewport.bottom;
    this.captureScroll();
  }
  focusRow(path, reveal = true) {
    this.focusedPath = path;
    this.updateTabStops();
    const row = path ? this.rows.get(path) : null;
    (row != null ? row : this.tree).focus({ preventScroll: true });
    if (row && reveal) this.revealRow(row);
  }
  updateSelection() {
    this.rows.forEach((row, path) => {
      const selected = this.selectedPaths.has(path);
      row.toggleClass("is-selected", selected);
      row.setAttribute("aria-selected", String(selected));
    });
    this.updateSelectionBar();
  }
  selectOnly(path) {
    this.selectedPaths = /* @__PURE__ */ new Set([path]);
    this.selectionAnchor = path;
    this.updateSelection();
  }
  toggleSelection(path) {
    if (this.selectedPaths.has(path)) this.selectedPaths.delete(path);
    else this.selectedPaths.add(path);
    this.selectionAnchor = path;
    this.updateSelection();
  }
  selectRange(path, add = false) {
    const end = this.visible.findIndex((file) => file.path === path);
    const start = this.visible.findIndex((file) => file.path === this.selectionAnchor);
    if (start < 0 || end < 0) {
      this.selectOnly(path);
      return;
    }
    const selected = add ? new Set(this.selectedPaths) : /* @__PURE__ */ new Set();
    for (let index = Math.min(start, end); index <= Math.max(start, end); index++) selected.add(this.visible[index].path);
    this.selectedPaths = selected;
    this.updateSelection();
  }
  onTreeKey(event) {
    var _a;
    if (this.editor || event.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      this.toggleSelectionMode(false);
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") {
      event.preventDefault();
      this.selectionMode = true;
      this.selectedPaths = new Set(this.visible.map((file2) => file2.path));
      this.updateSelection();
      return;
    }
    const index = this.visible.findIndex((file2) => file2.path === this.focusedPath);
    const file = this.visible[index];
    if (!file) return;
    let target;
    switch (event.key) {
      case "ArrowDown":
        target = this.visible[Math.min(index + 1, this.visible.length - 1)];
        break;
      case "ArrowUp":
        target = this.visible[Math.max(index - 1, 0)];
        break;
      case "Home":
        target = this.visible[0];
        break;
      case "End":
        target = this.visible[this.visible.length - 1];
        break;
      case "ArrowRight":
        if (file instanceof import_obsidian4.TFolder) {
          if (!getZone(this.data).expanded.includes(file.path)) this.toggleFolder(file.path, true);
          else if (((_a = this.visible[index + 1]) == null ? void 0 : _a.parent) === file) target = this.visible[index + 1];
        }
        break;
      case "ArrowLeft":
        if (file instanceof import_obsidian4.TFolder && getZone(this.data).expanded.includes(file.path)) this.toggleFolder(file.path, false);
        else if (file.parent && this.rows.has(file.parent.path)) target = file.parent;
        break;
      case "Enter":
        if (this.selectionMode && !(event.ctrlKey || event.metaKey)) this.toggleSelection(file.path);
        else if (file instanceof import_obsidian4.TFile) void this.openFile(file, event.ctrlKey || event.metaKey);
        else this.toggleFolder(file.path);
        break;
      case " ":
        if (this.selectionMode) this.toggleSelection(file.path);
        else return;
        break;
      case "F2":
        this.startRename(file);
        break;
      case "ContextMenu":
        this.showKeyboardMenu(file);
        break;
      case "F10":
        if (event.shiftKey) this.showKeyboardMenu(file);
        else return;
        break;
      default:
        return;
    }
    event.preventDefault();
    if (target) {
      if (event.shiftKey) this.selectRange(target.path, event.ctrlKey || event.metaKey);
      else if (!this.selectionMode) this.selectOnly(target.path);
      this.focusRow(target.path);
    }
  }
  showKeyboardMenu(file) {
    var _a;
    const rect = (_a = this.rows.get(file.path)) == null ? void 0 : _a.getBoundingClientRect();
    if (!this.selectedPaths.has(file.path)) this.selectOnly(file.path);
    if (rect) this.fileMenu(file).showAtPosition({ x: rect.left + 24, y: rect.bottom });
  }
  async openFile(file, newTab = false) {
    try {
      await this.app.workspace.getLeaf(newTab ? "tab" : false).openFile(file);
    } catch (error) {
      this.reportError(error);
    }
  }
  creationMenu(menu, parent) {
    return menu.addItem((item) => item.setTitle(this.t("newNote")).setSection("action").setIcon("square-pen").onClick(() => {
      void this.startCreate(false, parent);
    })).addItem((item) => item.setTitle(this.t("newFolder")).setSection("action").setIcon("folder-plus").onClick(() => {
      void this.startCreate(true, parent);
    }));
  }
  fileMenu(file, contextSelection = true) {
    const menu = new import_obsidian4.Menu();
    const selected = contextSelection && this.selectedPaths.size > 1 && this.selectedPaths.has(file.path);
    if (selected) {
      const paths2 = [...this.selectedPaths];
      const filePaths = paths2.filter((path) => this.app.vault.getAbstractFileByPath(path) instanceof import_obsidian4.TFile);
      if (filePaths.length) menu.addItem((item) => item.setTitle(`${this.t("openSelected")} (${filePaths.length})`).setIcon("files").onClick(() => {
        void this.openSelected(filePaths);
      }));
      menu.addItem((item) => item.setTitle(this.t("moveSelected") + ` (${paths2.length})\u2026`).setIcon("folder-input").onClick(() => {
        new MoveFolderModal(
          this.app,
          paths2,
          this.t("vault"),
          this.t("chooseFolder"),
          (target) => {
            void this.moveToFolder(paths2, target);
          },
          this.data.recentMoveFolders
        ).open();
      }));
      menu.addItem((item) => item.setTitle(this.t("deleteSelected") + ` (${this.selectedPaths.size})`).setIcon("trash-2").setWarning(true).onClick(() => {
        void this.deleteSelected(paths2);
      }));
      const files = paths2.map((path) => this.app.vault.getAbstractFileByPath(path)).filter((item) => item !== null);
      this.app.workspace.trigger("files-menu", menu, files, FILE_MENU_SOURCE);
      return this.selectionMenu(menu);
    }
    if (file instanceof import_obsidian4.TFolder) {
      this.creationMenu(menu, file.path);
      this.plugin.extendFileMenu(menu, file);
      menu.addSeparator();
      const pinned = this.data.pinnedFolders.includes(file.path);
      menu.addItem((item) => item.setTitle(this.t(pinned ? "unpin" : "pin")).setIcon(pinned ? "pin-off" : "pin").onClick(() => {
        void this.plugin.setPinned(file.path, !pinned);
      }));
    } else if (file instanceof import_obsidian4.TFile) {
      menu.addItem((item) => item.setTitle(this.t("openTab")).setIcon("file-plus").onClick(() => {
        void this.openFile(file, true);
      }));
    }
    menu.addSeparator();
    menu.addItem((item) => item.setTitle(this.t("moveItem") + "\u2026").setIcon("folder-input").onClick(() => {
      new MoveFolderModal(
        this.app,
        [file.path],
        this.t("vault"),
        this.t("chooseFolder"),
        (target) => {
          void this.moveToFolder([file.path], target);
        },
        this.data.recentMoveFolders
      ).open();
    }));
    menu.addItem((item) => item.setTitle(this.t("rename")).setIcon("pencil").onClick(() => this.startRename(file)));
    menu.addItem((item) => item.setTitle(this.t("delete")).setIcon("trash-2").setWarning(true).onClick(() => {
      void this.deleteFile(file);
    }));
    if (!(file instanceof import_obsidian4.TFolder)) this.plugin.extendFileMenu(menu, file);
    return contextSelection ? this.selectionMenu(menu) : menu;
  }
  async openSelected(paths2) {
    for (const path of paths2) {
      const file = this.app.vault.getAbstractFileByPath(path);
      if (file instanceof import_obsidian4.TFile) await this.openFile(file, true);
    }
  }
  async deleteFile(file) {
    if (this.deletingPaths.has(file.path)) return;
    this.deletingPaths.add(file.path);
    try {
      if (this.app.vault.getAbstractFileByPath(file.path) !== file) throw new Error(this.t("missing"));
      await this.app.fileManager.promptForDeletion(file);
    } catch (error) {
      this.reportError(error);
    } finally {
      this.deletingPaths.delete(file.path);
    }
  }
  async deleteSelected(paths2 = [...this.selectedPaths]) {
    for (const path of paths2) {
      if (paths2.some((other) => other !== path && containsPath(other, path))) continue;
      const file = this.app.vault.getAbstractFileByPath(path);
      if (file) await this.deleteFile(file);
    }
  }
  reportError(error) {
    new import_obsidian4.Notice(this.t("operationFailed") + ": " + (error instanceof Error ? error.message : String(error)));
  }
  async startCreate(folder, parentPath) {
    var _a;
    if (this.closed || ((_a = this.editor) == null ? void 0 : _a.busy)) return;
    this.cancelEditor();
    if ((this.hidesParentFolders() || !containsPath(browsingPath(this.data), parentPath)) && this.data.activeFolderPath && directChild(this.data.activeFolderPath, parentPath))
      this.selectSubfolder(parentPath);
    this.renderTree();
    const parent = !parentPath || parentPath === "/" ? this.app.vault.getRoot() : this.app.vault.getAbstractFileByPath(parentPath);
    if (!(parent instanceof import_obsidian4.TFolder)) {
      this.reportError(this.t("missing"));
      return;
    }
    if (!containsPath(browsingPath(this.data), parent.path === "/" ? "" : parent.path)) return;
    const id = ++this.creationId;
    const region = browsingPath(this.data);
    try {
      const created = await createUntitled(this.app.vault, parent, folder, this.t(folder ? "untitledFolder" : "untitled"));
      if (this.closed || id !== this.creationId || region !== browsingPath(this.data)) return;
      if (this.app.vault.getAbstractFileByPath(created.path) !== created || !containsPath(region, created.path)) return;
      const zone = getZone(this.data);
      zone.expanded = [.../* @__PURE__ */ new Set([...zone.expanded, ...ancestorPaths(created.path, region)])];
      this.focusedPath = created.path;
      this.renderTree();
      const row = this.rows.get(created.path);
      if (row) this.revealRow(row);
      this.plugin.persist();
      if (created instanceof import_obsidian4.TFile) {
        const leaf = this.app.workspace.getLeaf(false);
        this.openingPath = created.path;
        try {
          await leaf.openFile(created, {
            active: true,
            state: { mode: "source" },
            eState: { rename: "all" }
          });
          if (id === this.creationId && this.app.workspace.getActiveFile() === created) {
            leaf.setEphemeralState({ rename: "all" });
          }
        } finally {
          this.openingPath = null;
        }
      } else this.startRename(created);
    } catch (error) {
      this.reportError(error);
    }
  }
  startRename(file) {
    var _a;
    if ((_a = this.editor) == null ? void 0 : _a.busy) return;
    this.creationId++;
    this.cancelEditor();
    if (!this.rows.has(file.path) && this.data.activeFolderPath && directChild(this.data.activeFolderPath, file.path)) {
      this.captureScroll();
      this.data.activeSubfolderPath = null;
      this.data.browseFolderPath = null;
      this.plugin.persist();
    }
    this.renderTree(true, file.path);
    const row = this.rows.get(file.path);
    if (!row) return;
    const host = this.tree.createDiv("fpv-editor-row");
    host.style.setProperty("--fpv-depth", row.style.getPropertyValue("--fpv-depth"));
    this.drawGuides(host, Number(row.style.getPropertyValue("--fpv-depth")));
    row.after(host);
    row.hidden = true;
    const initial = file instanceof import_obsidian4.TFile && file.extension ? file.basename : file.name;
    this.beginEditor(host, initial, async (value) => {
      var _a2, _b;
      if (this.app.vault.getAbstractFileByPath(file.path) !== file) throw new Error(this.t("missing"));
      const path = entryPath((_b = (_a2 = file.parent) == null ? void 0 : _a2.path) != null ? _b : "", value, file instanceof import_obsidian4.TFile ? file.extension : "");
      if (path === file.path) return;
      const existing = this.app.vault.getAbstractFileByPath(path);
      if (existing && existing !== file) throw new Error(this.t("exists"));
      await this.app.fileManager.renameFile(file, path);
      this.focusedPath = path;
    });
    this.refreshGuides();
  }
  beginEditor(host, initial, action) {
    const input = host.createEl("input", {
      cls: "fpv-input",
      type: "text",
      value: initial,
      attr: { "aria-label": this.t("rename"), spellcheck: "false" }
    });
    this.tree.querySelectorAll(".fpv-empty").forEach((el) => {
      el.hidden = true;
    });
    const error = host.createDiv({ cls: "fpv-input-message", text: this.t("editHint"), attr: { role: "status", "aria-live": "polite" } });
    const editor = { el: host, input, busy: false, commit: async () => {
      if (editor.busy || this.editor !== editor) return;
      const value = input.value.trim();
      if (!validName(value)) {
        error.setText(this.t("invalidName"));
        input.setAttribute("aria-invalid", "true");
        input.focus();
        return;
      }
      editor.busy = true;
      input.disabled = true;
      try {
        await action(value);
        if (this.editor !== editor || this.closed) return;
        this.editor = null;
        host.remove();
        this.renderTree();
        const row = this.focusedPath ? this.rows.get(this.focusedPath) : null;
        if (row) this.revealRow(row);
        this.focusRow(this.focusedPath, false);
        this.plugin.persist();
      } catch (failure) {
        if (this.editor !== editor || this.closed) return;
        editor.busy = false;
        input.disabled = false;
        error.setText(this.t("operationFailed") + ": " + (failure instanceof Error ? failure.message : String(failure)));
        input.setAttribute("aria-invalid", "true");
        input.focus();
      }
    } };
    this.editor = editor;
    input.addEventListener("keydown", (event) => {
      event.stopPropagation();
      if (event.isComposing || composing) return;
      if (event.key === "Enter") {
        event.preventDefault();
        void editor.commit();
      } else if (event.key === "Escape" && !editor.busy) {
        event.preventDefault();
        this.cancelEditor();
        this.renderTree();
        this.focusRow(this.focusedPath, false);
      }
    });
    let composing = false;
    input.addEventListener("compositionstart", () => {
      composing = true;
    });
    input.addEventListener("compositionend", () => {
      composing = false;
    });
    input.addEventListener("input", () => {
      input.removeAttribute("aria-invalid");
      error.setText(this.t("editHint"));
    });
    input.focus({ preventScroll: true });
    input.select();
    this.revealRow(host);
  }
  cancelEditor() {
    if (!this.editor) return;
    this.editor.el.remove();
    this.editor = null;
  }
};

// src/breadcrumbs.ts
var import_obsidian5 = require("obsidian");
function breadcrumbFolder(app, target) {
  const element = target;
  if (typeof (element == null ? void 0 : element.closest) !== "function") return null;
  const crumb = element.closest(".view-header-breadcrumb");
  const parent = crumb == null ? void 0 : crumb.parentElement;
  if (!crumb || !(parent == null ? void 0 : parent.classList.contains("view-header-title-parent")) || !parent.closest(".view-header")) return null;
  let result = null;
  app.workspace.iterateAllLeaves((leaf) => {
    const view = leaf.view;
    if (result || !(view instanceof import_obsidian5.FileView) || !view.containerEl.contains(crumb) || view.contentEl.contains(crumb)) return;
    const file = view.file;
    if (!(file instanceof import_obsidian5.TFile) || app.vault.getAbstractFileByPath(file.path) !== file || !file.parent || file.parent.isRoot()) return;
    const parts = file.parent.path.split("/");
    const crumbs = Array.from(parent.children).filter((el) => el.classList.contains("view-header-breadcrumb"));
    const index = crumbs.indexOf(crumb);
    if (index < 0 || crumbs.length !== parts.length || crumbs.some((el, i) => el.textContent !== parts[i])) return;
    const folder = app.vault.getAbstractFileByPath(parts.slice(0, index + 1).join("/"));
    if (folder instanceof import_obsidian5.TFolder) result = { folder, leaf };
  });
  return result;
}
var BreadcrumbNavigation = class {
  constructor(app, enabled, navigate) {
    this.app = app;
    this.enabled = enabled;
    this.navigate = navigate;
    this.documents = /* @__PURE__ */ new Set();
    this.onClick = (event) => {
      if (!this.enabled() || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const destination = breadcrumbFolder(this.app, event.target);
      if (!destination || !this.navigate(destination.folder, destination.leaf)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
  }
  watch(doc) {
    if (this.documents.has(doc)) return;
    this.documents.add(doc);
    doc.addEventListener("click", this.onClick, true);
  }
  unwatch(doc) {
    doc.removeEventListener("click", this.onClick, true);
    this.documents.delete(doc);
  }
  dispose() {
    for (const doc of this.documents) this.unwatch(doc);
  }
};

// src/main.ts
var FolderPinPlugin = class extends import_obsidian6.Plugin {
  constructor() {
    super(...arguments);
    this.data = normalizeData(null);
    this.writeQueue = Promise.resolve();
    this.stopping = false;
    this.ownMenus = /* @__PURE__ */ new WeakSet();
    this.breadcrumbRequest = 0;
    this.t = (key) => translate(this.language, key);
    this.moveBatches = 0;
    this.vaultRevision = 0;
    this.pendingRefresh = /* @__PURE__ */ new Set();
    this.persist = () => {
      if (this.stopping) return;
      if (this.saveTimer !== void 0) window.clearTimeout(this.saveTimer);
      this.saveTimer = window.setTimeout(() => {
        this.saveTimer = void 0;
        this.flushSave();
      }, 200);
    };
  }
  get language() {
    return resolveLanguage(this.data.language, (0, import_obsidian6.getLanguage)());
  }
  async onload() {
    this.data = normalizeData(await this.loadData());
    this.registerView(VIEW_TYPE, (leaf) => new FolderPinView(leaf, this));
    this.breadcrumbs = new BreadcrumbNavigation(
      this.app,
      () => !this.stopping && this.data.redirectBreadcrumbs,
      (folder, leaf) => this.navigateBreadcrumb(folder, leaf)
    );
    this.breadcrumbs.watch(this.app.workspace.containerEl.ownerDocument);
    this.app.workspace.iterateAllLeaves((leaf) => {
      var _a;
      return (_a = this.breadcrumbs) == null ? void 0 : _a.watch(leaf.view.containerEl.ownerDocument);
    });
    this.registerEvent(this.app.workspace.on("window-open", (_win, window2) => {
      var _a;
      return (_a = this.breadcrumbs) == null ? void 0 : _a.watch(window2.document);
    }));
    this.registerEvent(this.app.workspace.on("window-close", (_win, window2) => {
      var _a;
      return (_a = this.breadcrumbs) == null ? void 0 : _a.unwatch(window2.document);
    }));
    this.registerEvent(this.app.workspace.on("css-change", () => this.views().forEach((view) => view.refreshGuides())));
    this.ribbon = this.addRibbonIcon("pin", this.t("title"), () => {
      void this.activateView();
    });
    this.addCommand({ id: "open-view", name: this.t("openView"), callback: () => {
      void this.activateView();
    } });
    this.addCommand({ id: "reveal-active-file", name: this.t("reveal"), callback: () => {
      void this.activateView().then(() => this.views().forEach((view) => view.revealActive()));
    } });
    this.addCommand({ id: "toggle-selection-mode", name: this.t("selectionMode"), callback: () => {
      void this.activateView().then(() => {
        var _a;
        return (_a = this.views()[0]) == null ? void 0 : _a.toggleSelectionMode();
      });
    } });
    this.addCommand({ id: "toggle-folder-layout", name: this.t("toggleLayout"), callback: () => {
      this.setLayout(this.data.layout === "vertical" ? "horizontal" : "vertical");
    } });
    this.addSettingTab(new FolderPinSettings(this.app, this));
    this.registerEvent(this.app.workspace.on("file-menu", (menu, file, source) => {
      if (source === VIEW_TYPE || this.ownMenus.has(menu) || !(file instanceof import_obsidian6.TFolder) || file.isRoot()) return;
      const pinned = this.data.pinnedFolders.includes(file.path);
      menu.addItem((item) => item.setTitle(this.t(pinned ? "unpin" : "pin")).setIcon("pin").onClick(() => {
        void this.setPinned(file.path, !pinned);
      }));
    }));
    this.registerEvent(this.app.vault.on("create", (file) => {
      this.vaultRevision++;
      this.scheduleRefresh(file);
    }));
    this.registerEvent(this.app.vault.on("delete", (file) => {
      this.vaultRevision++;
      this.views().forEach((view) => view.captureScroll());
      removePath(this.data, file.path);
      this.persist();
      this.refreshViews();
    }));
    this.registerEvent(this.app.vault.on("rename", (file, oldPath) => {
      this.vaultRevision++;
      this.views().forEach((view) => view.captureScroll());
      remapData(this.data, oldPath, file.path);
      this.persist();
      if (!this.moveBatches) this.refreshViews();
    }));
    this.registerEvent(this.app.vault.on("modify", (file) => {
      if (file instanceof import_obsidian6.TFile && this.data.sortOrder.startsWith("mtime")) this.scheduleRefresh(file);
    }));
    this.registerEvent(this.app.workspace.on("file-open", () => this.views().forEach((view) => view.activeFileChanged())));
    this.registerEvent(this.app.workspace.on("active-leaf-change", () => this.views().forEach((view) => view.activeFileChanged())));
    this.app.workspace.onLayoutReady(() => {
      if (this.stopping) return;
      for (const path of [...this.data.pinnedFolders]) {
        if (!(this.app.vault.getAbstractFileByPath(path) instanceof import_obsidian6.TFolder)) removePath(this.data, path);
      }
      for (const zone of Object.values(this.data.zones))
        zone.expanded = zone.expanded.filter((path) => this.app.vault.getAbstractFileByPath(path) instanceof import_obsidian6.TFolder);
      this.refreshViews();
      if (!this.views().length) void this.activateView(false);
      this.persist();
    });
  }
  extendFileMenu(menu, file) {
    this.ownMenus.add(menu);
    this.app.workspace.trigger("file-menu", menu, file, FILE_MENU_SOURCE);
  }
  views() {
    return this.app.workspace.getLeavesOfType(VIEW_TYPE).map((leaf) => leaf.view).filter((view) => view instanceof FolderPinView);
  }
  navigateBreadcrumb(folder, source) {
    var _a;
    const views = this.views();
    const existing = this.breadcrumbOpening ? void 0 : (_a = views.find((view) => view.contentEl.ownerDocument === source.view.containerEl.ownerDocument)) != null ? _a : views[0];
    if (!this.breadcrumbOpening && views.some((view) => !view.canBrowseFolder())) return false;
    const request = ++this.breadcrumbRequest;
    const navigate = async () => {
      if (!existing) {
        if (!this.breadcrumbOpening) this.breadcrumbOpening = this.activateView(false).finally(() => {
          this.breadcrumbOpening = void 0;
        });
        await this.breadcrumbOpening;
      }
      if (request !== this.breadcrumbRequest || this.stopping) return;
      if (!this.data.redirectBreadcrumbs) {
        revealNativeFolder(this.app, folder);
        return;
      }
      const view = existing != null ? existing : this.views()[0];
      if (!view || !view.browseFolder(folder)) throw new Error(this.t("missing"));
      await this.app.workspace.revealLeaf(view.leaf);
    };
    void navigate().catch((error) => {
      if (request !== this.breadcrumbRequest || this.stopping) return;
      revealNativeFolder(this.app, folder);
      new import_obsidian6.Notice(this.t("operationFailed") + ": " + (error instanceof Error ? error.message : String(error)));
    });
    return true;
  }
  async activateView(reveal = true) {
    let leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
    if (!leaf) {
      const created = this.app.workspace.getLeftLeaf(true);
      if (!created) return;
      leaf = created;
      await leaf.setViewState({ type: VIEW_TYPE, active: reveal });
    }
    await leaf.loadIfDeferred();
    if (this.stopping) return;
    if (reveal) await this.app.workspace.revealLeaf(leaf);
  }
  async setPinned(path, pinned) {
    var _a;
    if (pinned && !(this.app.vault.getAbstractFileByPath(path) instanceof import_obsidian6.TFolder)) return;
    const index = this.data.pinnedFolders.indexOf(path);
    if (!pinned && index === -1) return;
    this.views().forEach((view) => view.captureScroll());
    this.data.browseFolderPath = null;
    if (pinned) {
      if (index === -1) this.data.pinnedFolders.push(path);
      this.data.activeFolderPath = path;
      this.data.activeSubfolderPath = null;
    } else {
      this.data.pinnedFolders.splice(index, 1);
      delete this.data.zones[zoneKey(path)];
      if (this.data.activeFolderPath === path)
        this.data.activeSubfolderPath = null;
      if (this.data.activeFolderPath === path)
        this.data.activeFolderPath = (_a = this.data.pinnedFolders[Math.min(index, this.data.pinnedFolders.length - 1)]) != null ? _a : null;
    }
    this.persist();
    this.refreshViews();
    if (pinned) await this.activateView();
  }
  beginMoveBatch() {
    this.moveBatches++;
  }
  endMoveBatch() {
    if (--this.moveBatches === 0 && !this.stopping) this.refreshViews();
  }
  refreshViews() {
    this.views().forEach((view) => view.sync());
  }
  setLayout(layout) {
    this.views().forEach((view) => view.captureScroll());
    this.data.layout = layout;
    this.persist();
    this.views().forEach((view) => view.refreshLayout());
  }
  refreshLanguage() {
    var _a;
    (_a = this.ribbon) == null ? void 0 : _a.setAttribute("aria-label", this.t("title"));
    this.views().forEach((view) => view.localize());
    this.persist();
  }
  recordMoveDestination(path) {
    this.data.recentMoveFolders = [path, ...this.data.recentMoveFolders.filter((item) => item !== path)].slice(0, 5);
    this.persist();
  }
  scheduleRefresh(file) {
    this.pendingRefresh.add(file);
    if (this.refreshTimer !== void 0) window.clearTimeout(this.refreshTimer);
    this.refreshTimer = window.setTimeout(() => {
      this.refreshTimer = void 0;
      const files = [...this.pendingRefresh];
      this.pendingRefresh.clear();
      if (!this.stopping) this.views().forEach((view) => {
        if (files.some((file2) => view.needsRefresh(file2))) view.renderTree();
      });
    }, 100);
  }
  // Serialize snapshots so a slow previous write cannot overwrite newer settings.
  flushSave() {
    if (this.saveTimer !== void 0) {
      window.clearTimeout(this.saveTimer);
      this.saveTimer = void 0;
    }
    const snapshot = JSON.parse(JSON.stringify(this.data));
    this.writeQueue = this.writeQueue.then(() => this.saveData(snapshot)).catch((error) => {
      console.error("[folder-pin-view] Settings save failed", error);
      new import_obsidian6.Notice(this.t("saveFailed"));
    });
  }
  onunload() {
    var _a;
    this.stopping = true;
    this.breadcrumbRequest++;
    (_a = this.breadcrumbs) == null ? void 0 : _a.dispose();
    if (this.refreshTimer !== void 0) window.clearTimeout(this.refreshTimer);
    this.views().forEach((view) => view.captureScroll());
    this.flushSave();
  }
};
var FolderPinSettings = class extends import_obsidian6.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  getSettingDefinitions() {
    return [
      {
        name: this.plugin.t("language"),
        desc: this.plugin.t("languageDesc"),
        control: { type: "dropdown", key: "language", options: {
          auto: this.plugin.t("followApp"),
          zh: "\u7B80\u4F53\u4E2D\u6587",
          en: "English"
        } }
      },
      {
        name: this.plugin.t("autoReveal"),
        desc: this.plugin.t("autoRevealDesc"),
        control: { type: "toggle", key: "autoReveal" }
      },
      {
        name: this.plugin.t("redirectBreadcrumbs"),
        desc: this.plugin.t("redirectBreadcrumbsDesc"),
        control: { type: "toggle", key: "redirectBreadcrumbs" }
      },
      {
        name: this.plugin.t("showSubfolderBar"),
        desc: this.plugin.t("showSubfolderBarDesc"),
        control: { type: "toggle", key: "showSubfolderBar" }
      },
      {
        name: this.plugin.t("showParentFolders"),
        desc: this.plugin.t("showParentFoldersDesc"),
        control: { type: "toggle", key: "showParentFolders" }
      },
      {
        name: this.plugin.t("layout"),
        desc: this.plugin.t("layoutDesc"),
        control: { type: "dropdown", key: "layout", options: {
          horizontal: this.plugin.t("horizontal"),
          vertical: this.plugin.t("vertical")
        } }
      }
    ];
  }
  getControlValue(key) {
    if (key === "language") return this.plugin.data.language;
    if (key === "autoReveal") return this.plugin.data.autoReveal;
    if (key === "redirectBreadcrumbs") return this.plugin.data.redirectBreadcrumbs;
    if (key === "showSubfolderBar") return this.plugin.data.showSubfolderBar;
    if (key === "showParentFolders") return this.plugin.data.showParentFolders;
    if (key === "layout") return this.plugin.data.layout;
    return void 0;
  }
  setControlValue(key, value) {
    if (key === "language") {
      this.plugin.data.language = value === "zh" || value === "en" ? value : "auto";
      this.plugin.refreshLanguage();
      this.update();
    } else if (key === "redirectBreadcrumbs") {
      this.plugin.data.redirectBreadcrumbs = value === true;
      this.plugin.persist();
    } else if (key === "layout") {
      this.plugin.setLayout(value === "vertical" ? "vertical" : "horizontal");
    } else if (key === "showParentFolders") {
      this.plugin.data.showParentFolders = value === true;
      this.plugin.persist();
      this.plugin.refreshViews();
    } else if (key === "showSubfolderBar") {
      this.plugin.views().forEach((view) => view.captureScroll());
      this.plugin.data.showSubfolderBar = value === true;
      this.plugin.data.activeSubfolderPath = null;
      this.plugin.persist();
      this.plugin.refreshViews();
    } else if (key === "autoReveal") {
      this.plugin.data.autoReveal = value === true;
      this.plugin.persist();
      this.plugin.views().forEach((view) => {
        view.updateToolbar();
        if (this.plugin.data.autoReveal) view.revealActive();
      });
    }
  }
};
