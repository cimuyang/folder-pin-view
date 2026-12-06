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
var import_obsidian9 = require("obsidian");

// src/model.ts
var SORT_ORDERS = ["name-asc", "name-desc", "mtime-desc", "mtime-asc", "ctime-desc", "ctime-asc"];
var THEMES = ["tonal", "linear", "editorial", "native"];
var MARKER_COLORS = ["slate", "blue", "teal", "green", "amber", "coral", "rose", "violet"];
var MARKER_ICONS = [
  "inbox",
  "folder",
  "book-open",
  "briefcase",
  "sparkles",
  "flame",
  "layers",
  "archive",
  "compass",
  "pen-tool",
  "code-2",
  "bookmark",
  "lightbulb",
  "calendar"
];
var record = (v) => v !== null && typeof v === "object" && !Array.isArray(v) ? v : {};
var isValidPath = (p) => typeof p === "string" && p.length > 0 && p !== "/" && !p.split("/").some((s) => !s || s === "." || s === "..");
var paths = (v) => Array.isArray(v) ? [...new Set(v.filter(isValidPath))] : [];
var zoneKey = (path) => "@" + (path != null ? path : "");
var containsPath = (folder, path) => !folder || path === folder || path.startsWith(folder + "/");
var normalizeNameKey = (name) => name.normalize("NFC").toLocaleLowerCase();
var LEGACY_THEMES = {
  apple: "tonal",
  glass: "editorial"
};
function resolveTheme(raw) {
  var _a;
  if (typeof raw !== "string") return "tonal";
  if (THEMES.includes(raw)) return raw;
  return (_a = LEGACY_THEMES[raw]) != null ? _a : "tonal";
}
function parseHiddenNames(raw) {
  const seen = /* @__PURE__ */ new Set();
  const result = [];
  for (const part of raw.split(/[,，\n]/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const key = normalizeNameKey(trimmed);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}
function hiddenNameSet(data) {
  return new Set(data.hiddenSubfolderNames.map(normalizeNameKey));
}
function isSubfolderHidden(data, folderPath, nameKeys) {
  var _a;
  if (data.hiddenSubfolderPaths.includes(folderPath)) return true;
  const base = (_a = folderPath.split("/").pop()) != null ? _a : folderPath;
  const key = normalizeNameKey(base);
  return nameKeys ? nameKeys.has(key) : data.hiddenSubfolderNames.some((name) => normalizeNameKey(name) === key);
}
function normalizeData(raw) {
  var _a, _b;
  const input = record(raw);
  const pins = paths(input.pinnedFolders);
  const browseFolder = isValidPath(input.browseFolderPath) ? input.browseFolderPath : null;
  const active = typeof input.activeFolderPath === "string" && pins.includes(input.activeFolderPath) ? input.activeFolderPath : browseFolder && input.activeFolderPath === null ? null : (_a = pins[0]) != null ? _a : null;
  const sortOrder = SORT_ORDERS.includes(input.sortOrder) ? input.sortOrder : input.sortOrder === "desc" ? "name-desc" : "name-asc";
  const theme = resolveTheme(input.theme);
  const recent = [];
  const seenRecent = /* @__PURE__ */ new Set();
  if (Array.isArray(input.recentMoveFolders)) {
    for (const item of input.recentMoveFolders) {
      if ((item === "/" || isValidPath(item)) && !seenRecent.has(item)) {
        seenRecent.add(item);
        recent.push(item);
        if (recent.length >= 5) break;
      }
    }
  }
  const isV6Plus = typeof input.version === "number" && input.version >= 6;
  const hiddenNames = Array.isArray(input.hiddenSubfolderNames) ? parseHiddenNames(input.hiddenSubfolderNames.filter((item) => typeof item === "string").join(",")) : [];
  const data = {
    version: 7,
    pinnedFolders: pins,
    activeFolderPath: active,
    activeSubfolderPath: null,
    showSubfolderBar: input.showSubfolderBar !== false,
    showParentFolders: isV6Plus ? input.showParentFolders === true : false,
    showCounts: input.showCounts === true,
    recentMoveFolders: recent,
    layout: input.layout === "vertical" ? "vertical" : "horizontal",
    theme,
    navigationHeight: typeof input.navigationHeight === "number" && Number.isFinite(input.navigationHeight) ? Math.max(20, Math.min(60, input.navigationHeight)) : 36,
    subfolderOrders: /* @__PURE__ */ Object.create(null),
    folderSortOrders: /* @__PURE__ */ Object.create(null),
    pinnedNotes: /* @__PURE__ */ Object.create(null),
    pinMarkers: /* @__PURE__ */ Object.create(null),
    hiddenSubfolderPaths: paths(input.hiddenSubfolderPaths),
    hiddenSubfolderNames: hiddenNames,
    sortOrder,
    language: input.language === "zh" || input.language === "en" ? input.language : "auto",
    autoReveal: input.autoReveal === true,
    redirectBreadcrumbs: input.redirectBreadcrumbs !== false,
    browseFolderPath: browseFolder,
    zones: /* @__PURE__ */ Object.create(null)
  };
  const subfolder = isValidPath(input.activeSubfolderPath) ? input.activeSubfolderPath : null;
  if (data.showSubfolderBar && active && subfolder && directChild(active, subfolder) && !isSubfolderHidden(data, subfolder)) {
    data.activeSubfolderPath = subfolder;
  }
  for (const parent of pins) {
    data.subfolderOrders[zoneKey(parent)] = paths(record(input.subfolderOrders)[zoneKey(parent)]).filter((p) => directChild(parent, p));
  }
  for (const [key, order] of Object.entries(record(input.folderSortOrders))) {
    if (!key.startsWith("@")) continue;
    const folder = key.slice(1) || null;
    if (folder && !isValidPath(folder)) continue;
    if (SORT_ORDERS.includes(order)) data.folderSortOrders[zoneKey(folder)] = order;
  }
  for (const [key, list] of Object.entries(record(input.pinnedNotes))) {
    if (!key.startsWith("@")) continue;
    const folder = key.slice(1) || null;
    if (folder && !isValidPath(folder)) continue;
    const valid = paths(list).filter((p) => containsPath(folder, p) && p !== folder);
    if (valid.length) data.pinnedNotes[zoneKey(folder)] = valid;
  }
  for (const [path, rawMarker] of Object.entries(record(input.pinMarkers))) {
    if (!pins.includes(path)) continue;
    const m = record(rawMarker);
    const color = MARKER_COLORS.includes(m.color) ? m.color : void 0;
    const icon = MARKER_ICONS.includes(m.icon) ? m.icon : void 0;
    if (color || icon) {
      data.pinMarkers[path] = { ...icon ? { icon } : {}, ...color ? { color } : {} };
    }
  }
  const savedRoots = Object.keys(record(input.zones)).filter((k) => k.startsWith("@")).map((k) => k.slice(1)).filter((p) => isValidPath(p) && (pins.some((parent) => containsPath(parent, p)) || !!browseFolder && containsPath(browseFolder, p)));
  for (const path of [null, .../* @__PURE__ */ new Set([...pins, ...browseFolder ? [browseFolder] : [], ...savedRoots])]) {
    const saved = record(record(input.zones)[zoneKey(path)]);
    data.zones[zoneKey(path)] = {
      expanded: paths((_b = saved.expanded) != null ? _b : input.expandedFolders).filter((p) => containsPath(path, p) && p !== path),
      scrollTop: typeof saved.scrollTop === "number" && Number.isFinite(saved.scrollTop) ? Math.max(0, saved.scrollTop) : 0
    };
  }
  return data;
}
function browsingPath(data) {
  var _a, _b;
  return (_b = data.browseFolderPath) != null ? _b : data.showSubfolderBar ? (_a = data.activeSubfolderPath) != null ? _a : data.activeFolderPath : data.activeFolderPath;
}
function effectiveSortOrder(data, rootPath = browsingPath(data)) {
  var _a;
  return (_a = data.folderSortOrders[zoneKey(rootPath)]) != null ? _a : data.sortOrder;
}
function directChild(parent, path) {
  return path.startsWith(parent + "/") && !path.slice(parent.length + 1).includes("/");
}
function getZone(data, path = browsingPath(data)) {
  var _a;
  return (_a = data.zones[zoneKey(path)]) != null ? _a : data.zones[zoneKey(path)] = { expanded: [], scrollTop: 0 };
}
function unpinFolder(data, path) {
  var _a;
  const index = data.pinnedFolders.indexOf(path);
  if (index === -1) return false;
  data.browseFolderPath = null;
  data.pinnedFolders.splice(index, 1);
  const key = zoneKey(path);
  delete data.zones[key];
  delete data.subfolderOrders[key];
  delete data.folderSortOrders[key];
  delete data.pinnedNotes[key];
  delete data.pinMarkers[path];
  if (data.activeFolderPath === path) {
    data.activeSubfolderPath = null;
    data.activeFolderPath = (_a = data.pinnedFolders[Math.min(index, data.pinnedFolders.length - 1)]) != null ? _a : null;
  }
  return true;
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
  data.hiddenSubfolderPaths = [...new Set(data.hiddenSubfolderPaths.map(remap))];
  if (data.activeFolderPath) data.activeFolderPath = remap(data.activeFolderPath);
  if (data.activeSubfolderPath) data.activeSubfolderPath = remap(data.activeSubfolderPath);
  if (data.browseFolderPath) data.browseFolderPath = remap(data.browseFolderPath);
  const orders = /* @__PURE__ */ Object.create(null);
  for (const [key, order] of Object.entries(data.subfolderOrders)) {
    const parent = remap(key.slice(1));
    orders[zoneKey(parent)] = order.map(remap).filter((p) => directChild(parent, p));
  }
  data.subfolderOrders = orders;
  const sortOrders = /* @__PURE__ */ Object.create(null);
  for (const [key, order] of Object.entries(data.folderSortOrders)) {
    const root = key.slice(1) ? remap(key.slice(1)) : null;
    sortOrders[zoneKey(root)] = order;
  }
  data.folderSortOrders = sortOrders;
  const pinnedNotes = /* @__PURE__ */ Object.create(null);
  for (const [key, list] of Object.entries(data.pinnedNotes)) {
    const root = key.slice(1) ? remap(key.slice(1)) : null;
    const next = [...new Set(list.map(remap).filter((p) => containsPath(root, p) && p !== root))];
    if (next.length) pinnedNotes[zoneKey(root)] = next;
  }
  data.pinnedNotes = pinnedNotes;
  const pinMarkers = /* @__PURE__ */ Object.create(null);
  for (const [path, marker] of Object.entries(data.pinMarkers)) {
    const nextPath = remap(path);
    if (data.pinnedFolders.includes(nextPath)) pinMarkers[nextPath] = marker;
  }
  data.pinMarkers = pinMarkers;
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
  data.hiddenSubfolderPaths = data.hiddenSubfolderPaths.filter((p) => !containsPath(path, p));
  for (const key of Object.keys(data.pinMarkers)) {
    if (containsPath(path, key)) delete data.pinMarkers[key];
  }
  if (data.activeFolderPath && containsPath(path, data.activeFolderPath))
    data.activeFolderPath = (_b = data.pinnedFolders[Math.min(oldIndex, data.pinnedFolders.length - 1)]) != null ? _b : null;
  if (data.activeSubfolderPath && (containsPath(path, data.activeSubfolderPath) || !data.activeFolderPath || !directChild(data.activeFolderPath, data.activeSubfolderPath))) data.activeSubfolderPath = null;
  for (const [key, order] of Object.entries(data.subfolderOrders)) {
    if (containsPath(path, key.slice(1))) delete data.subfolderOrders[key];
    else data.subfolderOrders[key] = order.filter((p) => !containsPath(path, p));
  }
  for (const key of Object.keys(data.folderSortOrders)) {
    const root = key.slice(1);
    if (root && containsPath(path, root)) delete data.folderSortOrders[key];
  }
  for (const [key, list] of Object.entries(data.pinnedNotes)) {
    const root = key.slice(1);
    if (root && containsPath(path, root)) delete data.pinnedNotes[key];
    else {
      const next = list.filter((p) => !containsPath(path, p));
      if (next.length) data.pinnedNotes[key] = next;
      else delete data.pinnedNotes[key];
    }
  }
  for (const [key, zone] of Object.entries(data.zones)) {
    if (containsPath(path, key.slice(1))) delete data.zones[key];
    else zone.expanded = zone.expanded.filter((p) => !containsPath(path, p));
  }
}
var collatorCache = /* @__PURE__ */ new Map();
function getCollator(locale) {
  let cached = collatorCache.get(locale);
  if (!cached) {
    cached = new Intl.Collator(locale, { numeric: true, sensitivity: "base" });
    collatorCache.set(locale, cached);
  }
  return cached;
}
function comparator(order, locale) {
  const collator = getCollator(locale);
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
function sortByOrder(items, order, locale, project) {
  const compare = comparator(order, locale);
  return items.map((item) => ({ item, entry: project(item) })).sort((a, b) => compare(a.entry, b.entry)).map((wrapped) => wrapped.item);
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
  title: "Folder Pin View",
  regions: "Folder regions",
  subfolders: "Subfolders",
  files: "Files",
  vault: "Vault",
  groupAppearance: "Appearance & layout",
  groupNavigation: "Navigation & sync",
  groupGeneral: "General",
  theme: "Appearance",
  themeDesc: "Visual style for Folder Pin View.",
  themeTonal: "Soft Surface",
  themeLinear: "Linear Precision",
  themeEditorial: "Editorial Rule",
  themeNative: "Obsidian Native",
  layout: "Folder layout",
  layoutDesc: "Arrange pinned shortcuts in horizontal rows or vertical columns.",
  horizontal: "Horizontal rows",
  vertical: "Vertical columns",
  toggleLayout: "Toggle folder layout",
  showSubfolderBar: "Show subfolder shortcuts",
  showSubfolderBarDesc: "Show direct subfolder tabs for the active pinned folder.",
  showParentFolders: "Also show subfolders in list",
  showParentFoldersDesc: "When off, browse direct subfolders from the shortcut bar without duplicating them in the tree.",
  showCounts: "Show note counts",
  showCountsDesc: "Display subtle note counts beside folders.",
  autoReveal: "Auto-follow active note",
  autoRevealDesc: "Automatically switch to and highlight the active note when inside a pinned folder.",
  redirectBreadcrumbs: "Open header folder paths here",
  redirectBreadcrumbsDesc: "Open note header folder paths here instead of the native file explorer.",
  hiddenSubfolderNames: "Hidden subfolder names",
  hiddenSubfolderNamesDesc: "Comma-separated folder names omitted from the subfolder bar (e.g. assets, _templates).",
  hiddenSubfolderNamesPlaceholder: "assets, attachments, _templates",
  language: "Language",
  languageDesc: "Plugin interface language.",
  followApp: "Follow Obsidian",
  openSettings: "Appearance & settings\u2026",
  pinFolder: "Pin folder",
  pinThisFolder: "Pin this folder",
  choosePinFolder: "Choose a folder to pin\u2026",
  pin: "Pin folder",
  unpin: "Unpin folder",
  setMarker: "Set marker\u2026",
  markerTitle: "Folder marker",
  markerColor: "Color dot",
  markerIcon: "Icon",
  markerReset: "Clear",
  done: "Done",
  hideSubfolder: "Hide from bar",
  restoreHiddenSubfolders: "Restore hidden subfolders",
  pinNote: "Pin to top",
  unpinNote: "Unpin from top",
  newNote: "New note",
  newFolder: "New folder",
  sort: "Sort order",
  filterPlaceholder: "Filter files\u2026",
  searchFolder: "Search folder",
  searchInGlobal: "Search content",
  searchUnavailable: "Enable the Search core plugin to search this folder.",
  searchNoFolder: "Select a folder to search.",
  nativeDragUnavailable: "Native file dragging is unavailable in this Obsidian version.",
  viewOptions: "View options",
  expand: "Expand all",
  collapse: "Collapse all",
  resizeNavigation: "Resize folder area",
  returnToPins: "Back to pins",
  returnToRoot: "Back to vault",
  openTab: "Open in new tab",
  openRight: "Open to the right",
  openNewWindow: "Open in new window",
  openSelected: "Open in new tabs",
  duplicate: "Make a copy",
  copyPath: "Copy path",
  showInSystem: "Show in system explorer",
  moveTo: "Move to",
  moveSelected: "Move selected",
  moveToNewFolder: "Move to new folder\u2026",
  newFolderNamePlaceholder: "New folder name",
  confirmMove: "Create & move",
  chooseFolder: "Choose a destination folder",
  moveProgress: "Items moved",
  rename: "Rename",
  delete: "Delete",
  deleteSelected: "Delete selected",
  deleteConfirmTitle: "Delete selected items",
  cancel: "Cancel",
  selectedItems: "selected",
  clearSelection: "Clear selection",
  empty: "Empty folder",
  browseSubfoldersHint: "Choose a subfolder",
  untitled: "Untitled",
  untitledFolder: "Untitled folder",
  invalidName: "Enter a valid name without path separators or reserved characters.",
  exists: "An item with this name already exists.",
  missing: "This file or folder no longer exists.",
  invalidMove: "A folder cannot be moved into itself or one of its subfolders.",
  operationFailed: "Operation failed",
  saveFailed: "Could not save Folder Pin View settings.",
  openView: "Open folder regions",
  reveal: "Reveal active file",
  switchPin: "Switch to pinned folder",
  "name-asc": "File name (A\u2013Z)",
  "name-desc": "File name (Z\u2013A)",
  "mtime-desc": "Modified time (new to old)",
  "mtime-asc": "Modified time (old to new)",
  "ctime-desc": "Created time (new to old)",
  "ctime-asc": "Created time (old to new)"
};
var zh = {
  title: "\u6587\u4EF6\u533A",
  regions: "\u6587\u4EF6\u533A\u5207\u6362",
  subfolders: "\u5B50\u6587\u4EF6\u5939\u5207\u6362",
  files: "\u6587\u4EF6\u5217\u8868",
  vault: "\u4ED3\u5E93",
  groupAppearance: "\u5916\u89C2\u4E0E\u5E03\u5C40",
  groupNavigation: "\u5BFC\u822A\u4E0E\u8054\u52A8",
  groupGeneral: "\u901A\u7528",
  theme: "\u5916\u89C2\u98CE\u683C",
  themeDesc: "\u9009\u62E9\u6587\u4EF6\u533A\u7684\u89C6\u89C9\u98CE\u683C\u3002",
  themeTonal: "\u67D4\u5149\u6D6E\u5C42",
  themeLinear: "\u7CBE\u5BC6\u51E0\u4F55",
  themeEditorial: "\u520A\u7269\u7EC6\u7EBF",
  themeNative: "\u539F\u751F\u878D\u5408",
  layout: "\u6587\u4EF6\u5939\u5E03\u5C40",
  layoutDesc: "\u9009\u62E9\u6A2A\u5411\u4E24\u6392\u6216\u7AD6\u5411\u4E24\u5217\u7684\u5FEB\u6377\u5BFC\u822A\u5E03\u5C40\u3002",
  horizontal: "\u6A2A\u7248\uFF08\u4E24\u6392\uFF09",
  vertical: "\u7AD6\u7248\uFF08\u4E24\u5217\uFF09",
  toggleLayout: "\u5207\u6362\u6587\u4EF6\u5939\u5E03\u5C40",
  showSubfolderBar: "\u663E\u793A\u5B50\u6587\u4EF6\u5939\u5FEB\u6377\u680F",
  showSubfolderBarDesc: "\u5C55\u793A\u5F53\u524D\u7F6E\u9876\u6587\u4EF6\u5939\u7684\u76F4\u63A5\u5B50\u76EE\u5F55\u5165\u53E3\u3002",
  showParentFolders: "\u5217\u8868\u5185\u4ECD\u663E\u793A\u4E00\u7EA7\u5B50\u6587\u4EF6\u5939",
  showParentFoldersDesc: "\u5173\u95ED\u65F6\u4EC5\u4ECE\u4E0A\u65B9\u5B50\u6587\u4EF6\u5939\u5FEB\u6377\u680F\u8FDB\u5165\uFF0C\u907F\u514D\u4E0E\u5217\u8868\u91CD\u590D\u3002",
  showCounts: "\u663E\u793A\u7B14\u8BB0\u8BA1\u6570",
  showCountsDesc: "\u5728\u6587\u4EF6\u5939\u65C1\u663E\u793A\u8F7B\u91CF\u7684\u7B14\u8BB0\u6570\u91CF\u3002",
  autoReveal: "\u81EA\u52A8\u8DDF\u968F\u5F53\u524D\u7B14\u8BB0",
  autoRevealDesc: "\u5207\u6362\u7B14\u8BB0\u6807\u7B7E\u9875\u65F6\uFF0C\u81EA\u52A8\u5207\u6362\u5230\u5BF9\u5E94\u7F6E\u9876\u533A\u5E76\u5C55\u5F00\u5B9A\u4F4D\u3002",
  redirectBreadcrumbs: "\u63A5\u7BA1\u7B14\u8BB0\u9876\u90E8\u8DEF\u5F84\u70B9\u51FB",
  redirectBreadcrumbsDesc: "\u70B9\u51FB\u7B14\u8BB0\u9876\u90E8\u8DEF\u5F84\u65F6\u5728\u6587\u4EF6\u533A\u6D4F\u89C8\uFF0C\u800C\u975E\u539F\u751F\u5217\u8868\u3002",
  hiddenSubfolderNames: "\u5FEB\u6377\u680F\u9690\u85CF\u7684\u6587\u4EF6\u5939\u540D",
  hiddenSubfolderNamesDesc: "\u9017\u53F7\u5206\u9694\uFF0C\u8FD9\u4E9B\u540D\u79F0\u7684\u6587\u4EF6\u5939\u4E0D\u4F1A\u51FA\u73B0\u5728\u5B50\u6587\u4EF6\u5939\u5FEB\u6377\u680F\uFF08\u5982 assets, _templates\uFF09\u3002",
  hiddenSubfolderNamesPlaceholder: "assets, attachments, _templates",
  language: "\u754C\u9762\u8BED\u8A00",
  languageDesc: "\u8BBE\u7F6E\u63D2\u4EF6\u754C\u9762\u8BED\u8A00\u3002",
  followApp: "\u8DDF\u968F Obsidian",
  openSettings: "\u5916\u89C2\u4E0E\u8BBE\u7F6E\u2026",
  pinFolder: "\u56FA\u5B9A\u6587\u4EF6\u5939",
  pinThisFolder: "\u56FA\u5B9A\u6B64\u6587\u4EF6\u5939",
  choosePinFolder: "\u9009\u62E9\u8981\u56FA\u5B9A\u7684\u6587\u4EF6\u5939\u2026",
  pin: "\u56FA\u5B9A\u6587\u4EF6\u5939",
  unpin: "\u53D6\u6D88\u56FA\u5B9A",
  setMarker: "\u8BBE\u7F6E\u6807\u8BB0\u2026",
  markerTitle: "\u6587\u4EF6\u5939\u6807\u8BB0",
  markerColor: "\u8272\u70B9\u6807\u8BB0",
  markerIcon: "\u56FE\u6807",
  markerReset: "\u6E05\u9664\u6807\u8BB0",
  done: "\u5B8C\u6210",
  hideSubfolder: "\u5728\u5FEB\u6377\u680F\u4E2D\u9690\u85CF",
  restoreHiddenSubfolders: "\u6062\u590D\u9690\u85CF\u7684\u5B50\u6587\u4EF6\u5939",
  pinNote: "\u7F6E\u9876\u6B64\u7B14\u8BB0",
  unpinNote: "\u53D6\u6D88\u7F6E\u9876",
  newNote: "\u65B0\u5EFA\u7B14\u8BB0",
  newFolder: "\u65B0\u5EFA\u6587\u4EF6\u5939",
  sort: "\u6392\u5E8F\u65B9\u5F0F",
  filterPlaceholder: "\u7B5B\u9009\u6587\u4EF6\u2026",
  searchFolder: "\u7B5B\u9009 / \u641C\u7D22\u6587\u4EF6\u5939",
  searchInGlobal: "\u5168\u6587\u641C\u7D22",
  searchUnavailable: "\u8BF7\u542F\u7528\u201C\u641C\u7D22\u201D\u6838\u5FC3\u63D2\u4EF6\u540E\u641C\u7D22\u6B64\u6587\u4EF6\u5939\u3002",
  searchNoFolder: "\u8BF7\u9009\u62E9\u8981\u641C\u7D22\u7684\u6587\u4EF6\u5939\u3002",
  nativeDragUnavailable: "\u5F53\u524D Obsidian \u7248\u672C\u65E0\u6CD5\u4F7F\u7528\u539F\u751F\u6587\u4EF6\u62D6\u653E\u3002",
  viewOptions: "\u89C6\u56FE\u9009\u9879",
  expand: "\u5168\u90E8\u5C55\u5F00",
  collapse: "\u5168\u90E8\u6298\u53E0",
  resizeNavigation: "\u8C03\u6574\u6587\u4EF6\u5939\u533A\u57DF\u9AD8\u5EA6",
  returnToPins: "\u8FD4\u56DE\u7F6E\u9876",
  returnToRoot: "\u8FD4\u56DE\u5E93\u6839\u76EE\u5F55",
  openTab: "\u5728\u65B0\u6807\u7B7E\u9875\u4E2D\u6253\u5F00",
  openRight: "\u5728\u53F3\u4FA7\u6253\u5F00",
  openNewWindow: "\u5728\u65B0\u7A97\u53E3\u6253\u5F00",
  openSelected: "\u5728\u65B0\u6807\u7B7E\u9875\u6253\u5F00",
  duplicate: "\u521B\u5EFA\u526F\u672C",
  copyPath: "\u590D\u5236\u8DEF\u5F84",
  showInSystem: "\u5728\u7CFB\u7EDF\u6587\u4EF6\u5939\u4E2D\u663E\u793A",
  moveTo: "\u79FB\u52A8\u5230",
  moveSelected: "\u79FB\u52A8\u6240\u9009\u9879\u76EE",
  moveToNewFolder: "\u79FB\u5165\u65B0\u5EFA\u6587\u4EF6\u5939\u2026",
  newFolderNamePlaceholder: "\u65B0\u6587\u4EF6\u5939\u540D\u79F0",
  confirmMove: "\u521B\u5EFA\u5E76\u79FB\u52A8",
  chooseFolder: "\u9009\u62E9\u76EE\u6807\u6587\u4EF6\u5939",
  moveProgress: "\u5DF2\u79FB\u52A8\u9879\u76EE",
  rename: "\u91CD\u547D\u540D",
  delete: "\u5220\u9664",
  deleteSelected: "\u5220\u9664\u6240\u9009\u9879\u76EE",
  deleteConfirmTitle: "\u5220\u9664\u6240\u9009\u9879\u76EE",
  cancel: "\u53D6\u6D88",
  selectedItems: "\u9879\u5DF2\u9009",
  clearSelection: "\u6E05\u9664\u9009\u62E9",
  empty: "\u7A7A\u6587\u4EF6\u5939",
  browseSubfoldersHint: "\u4ECE\u5B50\u6587\u4EF6\u5939\u8FDB\u5165",
  untitled: "\u672A\u547D\u540D",
  untitledFolder: "\u672A\u547D\u540D\u6587\u4EF6\u5939",
  invalidName: "\u8BF7\u8F93\u5165\u6709\u6548\u540D\u79F0\uFF0C\u4E0D\u5305\u542B\u8DEF\u5F84\u5206\u9694\u7B26\u6216\u4FDD\u7559\u5B57\u7B26\u3002",
  exists: "\u5DF2\u5B58\u5728\u540C\u540D\u6587\u4EF6\u6216\u6587\u4EF6\u5939\u3002",
  missing: "\u6B64\u6587\u4EF6\u6216\u6587\u4EF6\u5939\u5DF2\u4E0D\u5B58\u5728\u3002",
  invalidMove: "\u4E0D\u80FD\u5C06\u6587\u4EF6\u5939\u79FB\u5165\u81EA\u8EAB\u6216\u5176\u5B50\u6587\u4EF6\u5939\u3002",
  operationFailed: "\u64CD\u4F5C\u5931\u8D25",
  saveFailed: "\u65E0\u6CD5\u4FDD\u5B58\u6587\u4EF6\u533A\u8BBE\u7F6E\u3002",
  openView: "\u6253\u5F00\u6587\u4EF6\u533A",
  reveal: "\u5B9A\u4F4D\u5F53\u524D\u7B14\u8BB0",
  switchPin: "\u5207\u6362\u5230\u7F6E\u9876\u533A",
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
var import_obsidian7 = require("obsidian");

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
function resolveMoveRoots(vault, paths2) {
  const selected = [...new Set(paths2)];
  const rootPaths = selected.filter((path) => !selected.some((other) => other !== path && containsPath(other, path)));
  const roots = [];
  for (const path of rootPaths) {
    const file = vault.getAbstractFileByPath(path);
    if (!file) return null;
    roots.push(file);
  }
  return roots;
}
function canMoveRootsTo(roots, target) {
  let hasMovable = false;
  const incomingNames = /* @__PURE__ */ new Set();
  for (const file of roots) {
    if (file instanceof import_obsidian.TFolder && containsPath(file.path, target.path)) return false;
    if (file.parent === target) continue;
    const nameKey = normalizeNameKey(file.name);
    if (incomingNames.has(nameKey)) return false;
    incomingNames.add(nameKey);
    hasMovable = true;
  }
  if (!hasMovable) return false;
  return !target.children.some((child) => incomingNames.has(normalizeNameKey(child.name)));
}
function planMove(vault, paths2, target) {
  if (vault.getAbstractFileByPath(target.path) !== target) return { moves: [], error: "missing" };
  const roots = resolveMoveRoots(vault, paths2);
  if (!roots) return { moves: [], error: "missing" };
  const moves = [];
  const destinations = /* @__PURE__ */ new Set();
  const targetNames = new Set(target.children.map((child) => normalizeNameKey(child.name)));
  for (const file of roots) {
    if (file instanceof import_obsidian.TFolder && containsPath(file.path, target.path)) return { moves: [], error: "invalidMove" };
    if (file.parent === target) continue;
    const destination = entryPath(target.path, file.name);
    const key = normalizeNameKey(destination);
    const nameKey = normalizeNameKey(file.name);
    if (destinations.has(key) || targetNames.has(nameKey)) {
      return { moves: [], error: "exists" };
    }
    destinations.add(key);
    moves.push({ file, from: file.path, path: destination });
  }
  return { moves };
}

// src/modals.ts
var import_obsidian2 = require("obsidian");
function allFolders(vault, includeRoot) {
  const withHelper = vault;
  if (typeof withHelper.getAllFolders === "function") {
    return withHelper.getAllFolders(includeRoot);
  }
  const items = includeRoot ? [vault.getRoot(), ...vault.getAllLoadedFiles()] : vault.getAllLoadedFiles();
  return [...new Set(items)].filter((file) => file instanceof import_obsidian2.TFolder && (includeRoot || !file.isRoot()));
}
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
    const roots = resolveMoveRoots(this.app.vault, this.paths);
    if (!roots || !roots.length) return [];
    const rank = new Map(this.recent.map((path, index) => [path, index]));
    return allFolders(this.app.vault, true).filter((folder) => canMoveRootsTo(roots, folder)).sort((a, b) => {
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
var PinFolderModal = class extends import_obsidian2.FuzzySuggestModal {
  constructor(app, pinned, placeholder, choose) {
    super(app);
    this.pinned = pinned;
    this.choose = choose;
    this.setPlaceholder(placeholder);
  }
  getItems() {
    const pinnedSet = new Set(this.pinned);
    return allFolders(this.app.vault, false).filter((folder) => !pinnedSet.has(folder.path)).sort((a, b) => a.path.localeCompare(b.path, void 0, { numeric: true }));
  }
  getItemText(folder) {
    return folder.path;
  }
  onChooseItem(folder) {
    this.choose(folder);
  }
};
var BatchDeleteModal = class extends import_obsidian2.Modal {
  constructor(app, files, labels, onConfirm) {
    super(app);
    this.files = files;
    this.labels = labels;
    this.onConfirm = onConfirm;
    this.confirmed = false;
  }
  onOpen() {
    this.titleEl.setText(this.labels.title);
    const body = this.contentEl.createDiv({ cls: "fpv-delete-modal" });
    body.createDiv({ cls: "fpv-delete-summary", text: `${this.files.length} ${this.labels.countLabel}` });
    const list = body.createEl("ul", { cls: "fpv-delete-list" });
    const maxPreview = 6;
    for (const file of this.files.slice(0, maxPreview)) {
      list.createEl("li", { text: file.path });
    }
    if (this.files.length > maxPreview) {
      list.createEl("li", { cls: "fpv-delete-more", text: `\u2026 +${this.files.length - maxPreview}` });
    }
    const actions = body.createDiv({ cls: "fpv-modal-actions" });
    const cancelBtn = actions.createEl("button", { text: this.labels.cancel, attr: { type: "button" } });
    const deleteBtn = actions.createEl("button", {
      cls: "mod-warning",
      text: `${this.labels.confirm} (${this.files.length})`,
      attr: { type: "button" }
    });
    const submit = () => {
      if (this.confirmed) return;
      this.confirmed = true;
      this.close();
      void this.onConfirm();
    };
    cancelBtn.addEventListener("click", () => this.close());
    deleteBtn.addEventListener("click", submit);
    body.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        submit();
      }
    });
    deleteBtn.focus();
  }
  onClose() {
    this.contentEl.empty();
  }
};
var NewFolderMoveModal = class extends import_obsidian2.Modal {
  constructor(app, parent, labels, onSubmit) {
    super(app);
    this.parent = parent;
    this.labels = labels;
    this.onSubmit = onSubmit;
    this.submitted = false;
  }
  onOpen() {
    this.titleEl.setText(this.labels.title);
    const body = this.contentEl.createDiv({ cls: "fpv-new-folder-modal" });
    const input = body.createEl("input", {
      cls: "fpv-input",
      type: "text",
      attr: { placeholder: this.labels.placeholder, spellcheck: "false" }
    });
    const error = body.createDiv({ cls: "fpv-input-message", attr: { hidden: "", role: "status", "aria-live": "polite" } });
    const actions = body.createDiv({ cls: "fpv-modal-actions" });
    const cancelBtn = actions.createEl("button", { text: this.labels.cancel, attr: { type: "button" } });
    const confirmBtn = actions.createEl("button", { cls: "mod-cta", text: this.labels.confirm, attr: { type: "button" } });
    const submit = () => {
      if (this.submitted) return;
      const name = input.value.trim();
      if (!validName(name)) {
        error.setText(this.labels.invalidName);
        error.hidden = false;
        input.setAttribute("aria-invalid", "true");
        input.focus();
        return;
      }
      const exists = this.parent.children.some((child) => normalizeNameKey(child.name) === normalizeNameKey(name));
      if (exists) {
        error.setText(this.labels.exists);
        error.hidden = false;
        input.setAttribute("aria-invalid", "true");
        input.focus();
        return;
      }
      this.submitted = true;
      this.close();
      void this.onSubmit(name);
    };
    input.addEventListener("input", () => {
      input.removeAttribute("aria-invalid");
      error.hidden = true;
      error.setText("");
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        submit();
      }
    });
    cancelBtn.addEventListener("click", () => this.close());
    confirmBtn.addEventListener("click", submit);
    input.focus();
  }
  onClose() {
    this.contentEl.empty();
  }
};
var PinMarkerModal = class extends import_obsidian2.Modal {
  constructor(app, initial, labels, onChange) {
    super(app);
    this.labels = labels;
    this.onChange = onChange;
    this.color = initial == null ? void 0 : initial.color;
    this.icon = initial == null ? void 0 : initial.icon;
  }
  onOpen() {
    this.titleEl.setText(this.labels.title);
    const body = this.contentEl.createDiv({ cls: "fpv-marker-modal" });
    body.createDiv({ cls: "fpv-marker-label", text: this.labels.color });
    const colorsRow = body.createDiv({ cls: "fpv-marker-colors" });
    const colorBtns = /* @__PURE__ */ new Map();
    for (const color of MARKER_COLORS) {
      const btn = colorsRow.createEl("button", {
        cls: "fpv-color-swatch",
        attr: { type: "button", "data-color": color, "aria-label": color }
      });
      btn.addEventListener("click", () => {
        this.color = this.color === color ? void 0 : color;
        syncState();
        emit();
      });
      colorBtns.set(color, btn);
    }
    body.createDiv({ cls: "fpv-marker-label", text: this.labels.icon });
    const iconsGrid = body.createDiv({ cls: "fpv-marker-icons" });
    const iconBtns = /* @__PURE__ */ new Map();
    for (const icon of MARKER_ICONS) {
      const btn = iconsGrid.createEl("button", {
        cls: "clickable-icon fpv-icon-swatch",
        attr: { type: "button", "data-icon-name": icon, "aria-label": icon }
      });
      (0, import_obsidian2.setIcon)(btn, icon);
      btn.addEventListener("click", () => {
        this.icon = this.icon === icon ? void 0 : icon;
        syncState();
        emit();
      });
      iconBtns.set(icon, btn);
    }
    const actions = body.createDiv({ cls: "fpv-modal-actions" });
    const resetBtn = actions.createEl("button", { text: this.labels.reset, attr: { type: "button" } });
    const doneBtn = actions.createEl("button", { cls: "mod-cta", text: this.labels.done, attr: { type: "button" } });
    const emit = () => {
      if (!this.color && !this.icon) this.onChange(null);
      else this.onChange({ ...this.icon ? { icon: this.icon } : {}, ...this.color ? { color: this.color } : {} });
    };
    const syncState = () => {
      colorBtns.forEach((btn, key) => {
        const active = this.color === key;
        btn.toggleClass("is-active", active);
        btn.setAttribute("aria-pressed", String(active));
      });
      iconBtns.forEach((btn, key) => {
        const active = this.icon === key;
        btn.toggleClass("is-active", active);
        btn.setAttribute("aria-pressed", String(active));
      });
    };
    resetBtn.addEventListener("click", () => {
      this.color = void 0;
      this.icon = void 0;
      syncState();
      emit();
    });
    doneBtn.addEventListener("click", () => this.close());
    syncState();
  }
  onClose() {
    this.contentEl.empty();
  }
};

// src/native.ts
var import_obsidian3 = require("obsidian");
var FILE_MENU_SOURCE = "file-explorer-context-menu";
function fileExplorerEnabled(app) {
  const plugins = app.internalPlugins;
  return !!plugins && typeof plugins.getEnabledPluginById === "function" && !!plugins.getEnabledPluginById("file-explorer");
}
function menuHasIcon(menu, icons) {
  const items = menu.items;
  if (!Array.isArray(items)) return false;
  const normalizedTargets = new Set(icons.map((icon) => icon.replace(/^lucide-/, "")));
  return items.some((item) => {
    if (typeof (item == null ? void 0 : item.icon) !== "string" || !item.icon) return false;
    return normalizedTargets.has(item.icon.replace(/^lucide-/, ""));
  });
}
function openPluginSettings(app, pluginId) {
  var _a;
  const setting = app.setting;
  if (!setting || typeof setting.open !== "function") return false;
  try {
    setting.open();
    (_a = setting.openTabById) == null ? void 0 : _a.call(setting, pluginId);
    return true;
  } catch (e) {
    return false;
  }
}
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
function canShowInSystemExplorer(app) {
  return typeof app.showInFolder === "function";
}
function showInSystemExplorer(app, path) {
  const fn = app.showInFolder;
  if (typeof fn !== "function") return false;
  try {
    fn.call(app, path);
    return true;
  } catch (e) {
    return false;
  }
}
function triggerHoverPreview(app, event, source, hoverParent, targetEl, file) {
  app.workspace.trigger("hover-link", {
    event,
    source,
    hoverParent,
    targetEl,
    linktext: file.path,
    sourcePath: ""
  });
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
  const payload = files.length > 1 ? manager.dragFiles(event, files) : first instanceof import_obsidian3.TFile ? manager.dragFile(event, first) : first instanceof import_obsidian3.TFolder ? manager.dragFolder(event, first) : null;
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
async function openFolderSearch(app, path, queryTerm = "") {
  const escaped = path.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  const query = queryTerm.trim() ? `path:/^${escaped}\\// ${queryTerm.trim()}` : folderSearchQuery(path);
  const leaf = await app.workspace.ensureSideLeaf("search", "left", { active: true, reveal: true, state: { query } });
  const input = leaf.view.containerEl.querySelector(".search-row input");
  if (input && input.value === query) {
    input.focus();
    if (!queryTerm.trim()) input.setSelectionRange(query.length - 1, query.length - 1);
  }
}
function uniqueDestPath(vault, folder, base, ext, startIndex = 0) {
  const existing = new Set(folder.children.map((child) => normalizeNameKey(child.name)));
  for (let suffix = startIndex; ; suffix++) {
    const candidateName = suffix ? `${base} ${suffix}` : base;
    const fullName = ext ? `${candidateName}.${ext}` : candidateName;
    const path = entryPath(folder.isRoot() ? "" : folder.path, candidateName, ext);
    if (!existing.has(normalizeNameKey(fullName)) && !vault.getAbstractFileByPath(path)) return path;
  }
}
async function duplicateFile(app, file) {
  var _a;
  const parent = (_a = file.parent) != null ? _a : app.vault.getRoot();
  const dest = uniqueDestPath(app.vault, parent, file.basename, file.extension, 1);
  const vault = app.vault;
  if (typeof vault.copy === "function") {
    return vault.copy(file, dest);
  }
  if (typeof vault.readBinary === "function" && typeof vault.createBinary === "function") {
    const content = await vault.readBinary(file);
    return vault.createBinary(dest, content);
  }
  const text = typeof app.vault.read === "function" ? await app.vault.read(file) : "";
  return app.vault.create(dest, text);
}
async function importExternalFiles(app, folder, fileList) {
  const created = [];
  const vault = app.vault;
  for (const external of Array.from(fileList)) {
    const dot = external.name.lastIndexOf(".");
    const base = dot > 0 ? external.name.slice(0, dot) : external.name || "Untitled";
    const ext = dot > 0 ? external.name.slice(dot + 1) : "";
    const dest = uniqueDestPath(app.vault, folder, base, ext, 0);
    if (typeof vault.createBinary === "function" && typeof external.arrayBuffer === "function") {
      const buffer = await external.arrayBuffer();
      created.push(await vault.createBinary(dest, buffer));
    } else {
      const text = typeof external.text === "function" ? await external.text() : "";
      created.push(await app.vault.create(dest, text));
    }
  }
  return created;
}
async function copyText(text) {
  if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    await navigator.clipboard.writeText(text);
  }
}

// src/menus.ts
var import_obsidian4 = require("obsidian");
function buildSortMenu(host, rootPath) {
  const menu = new import_obsidian4.Menu();
  const current = effectiveSortOrder(host.data, rootPath);
  SORT_ORDERS.forEach((order, index) => {
    if (index === 2 || index === 4) menu.addSeparator();
    menu.addItem((item) => item.setTitle(host.t(order)).setChecked(current === order).onClick(() => host.setSortOrder(order, rootPath)));
  });
  return menu;
}
function buildViewOptionsMenu(host) {
  const menu = new import_obsidian4.Menu();
  menu.addItem((item) => item.setTitle(host.t("reveal")).setIcon("crosshair").onClick(() => host.revealActive(true)));
  menu.addItem((item) => item.setTitle(host.t("autoReveal")).setIcon("gallery-vertical").setChecked(host.data.autoReveal).onClick(() => host.setAutoReveal(!host.data.autoReveal)));
  const expanded = host.hasExpandedFolders();
  if (expanded || host.hasExpandableFolders()) {
    menu.addItem((item) => item.setTitle(host.t(expanded ? "collapse" : "expand")).setIcon(expanded ? "chevrons-down-up" : "chevrons-up-down").onClick(() => host.toggleAll()));
  }
  menu.addSeparator();
  menu.addItem((item) => item.setTitle(host.t("horizontal")).setChecked(host.data.layout === "horizontal").onClick(() => host.setLayout("horizontal")));
  menu.addItem((item) => item.setTitle(host.t("vertical")).setChecked(host.data.layout === "vertical").onClick(() => host.setLayout("vertical")));
  menu.addSeparator();
  menu.addItem((item) => item.setTitle(host.t("openSettings")).setIcon("sliders-horizontal").onClick(() => {
    openPluginSettings(host.app, host.pluginId);
  }));
  return menu;
}
function buildMultiSelectionMenu(host, selectedPaths) {
  var _a;
  const menu = new import_obsidian4.Menu();
  const paths2 = [...selectedPaths];
  const filePaths = paths2.filter((path) => host.app.vault.getAbstractFileByPath(path) instanceof import_obsidian4.TFile);
  if (filePaths.length) {
    menu.addItem((item) => item.setTitle(`${host.t("openSelected")} (${filePaths.length})`).setSection("open").setIcon("files").onClick(() => {
      void host.openSelected(filePaths);
    }));
  }
  const parentFolder = (_a = host.rootFolder()) != null ? _a : host.app.vault.getRoot();
  menu.addItem((item) => item.setTitle(host.t("moveToNewFolder")).setSection("action").setIcon("folder-plus").onClick(() => {
    new NewFolderMoveModal(
      host.app,
      parentFolder,
      {
        title: host.t("moveToNewFolder"),
        placeholder: host.t("newFolderNamePlaceholder"),
        confirm: host.t("confirmMove"),
        cancel: host.t("cancel"),
        invalidName: host.t("invalidName"),
        exists: host.t("exists")
      },
      (name) => host.moveToNewFolder(paths2, parentFolder, name)
    ).open();
  }));
  const files = paths2.map((path) => host.app.vault.getAbstractFileByPath(path)).filter((item) => item !== null);
  host.app.workspace.trigger("files-menu", menu, files, FILE_MENU_SOURCE);
  if (!fileExplorerEnabled(host.app) && !menuHasIcon(menu, ["folder-tree", "folder-input"])) {
    menu.addItem((item) => item.setTitle(`${host.t("moveSelected")} (${paths2.length})\u2026`).setSection("action").setIcon("folder-input").onClick(() => {
      new MoveFolderModal(
        host.app,
        paths2,
        host.t("vault"),
        host.t("chooseFolder"),
        (target) => {
          void host.moveToFolder(paths2, target);
        },
        host.data.recentMoveFolders
      ).open();
    }));
  }
  menu.addItem((item) => item.setTitle(`${host.t("deleteSelected")} (${paths2.length})`).setSection("danger").setIcon("trash-2").setWarning(true).onClick(() => openBatchDelete(host, paths2)));
  return menu;
}
function openBatchDelete(host, paths2) {
  const roots = paths2.filter((path) => !paths2.some((other) => other !== path && (other === "" || path.startsWith(other + "/")))).map((path) => host.app.vault.getAbstractFileByPath(path)).filter((file) => file !== null);
  if (!roots.length) return;
  if (roots.length === 1) {
    void host.deleteFile(roots[0]);
    return;
  }
  new BatchDeleteModal(
    host.app,
    roots,
    {
      title: host.t("deleteConfirmTitle"),
      confirm: host.t("delete"),
      cancel: host.t("cancel"),
      countLabel: host.t("selectedItems")
    },
    () => host.deleteBatch(roots.map((file) => file.path))
  ).open();
}
function buildFolderMenu(host, folder, context = "tree") {
  const menu = new import_obsidian4.Menu();
  const isRoot = folder.isRoot();
  menu.addItem((item) => item.setTitle(host.t("newNote")).setSection("action-primary").setIcon("square-pen").onClick(() => {
    void host.startCreate(false, isRoot ? "" : folder.path);
  }));
  menu.addItem((item) => item.setTitle(host.t("newFolder")).setSection("action-primary").setIcon("folder-plus").onClick(() => {
    void host.startCreate(true, isRoot ? "" : folder.path);
  }));
  host.extendFileMenu(menu, folder);
  if (!isRoot) {
    const pinned = host.data.pinnedFolders.includes(folder.path);
    menu.addItem((item) => item.setTitle(host.t(pinned ? "unpin" : "pin")).setSection("fpv").setIcon(pinned ? "pin-off" : "pin").onClick(() => {
      void host.setPinned(folder.path, !pinned);
    }));
    if (context === "pin") {
      menu.addItem((item) => item.setTitle(host.t("setMarker")).setSection("fpv").setIcon("palette").onClick(() => {
        new PinMarkerModal(
          host.app,
          host.data.pinMarkers[folder.path],
          {
            title: host.t("markerTitle"),
            color: host.t("markerColor"),
            icon: host.t("markerIcon"),
            reset: host.t("markerReset"),
            done: host.t("done")
          },
          (marker) => host.setPinMarker(folder.path, marker)
        ).open();
      }));
      const hiddenCount = host.hiddenSubfolderCount(folder.path);
      if (hiddenCount > 0) {
        menu.addItem((item) => item.setTitle(`${host.t("restoreHiddenSubfolders")} (${hiddenCount})`).setSection("fpv").setIcon("eye").onClick(() => host.restoreHiddenSubfolders(folder.path)));
      }
    } else if (context === "subfolder") {
      menu.addItem((item) => item.setTitle(host.t("hideSubfolder")).setSection("fpv").setIcon("eye-off").onClick(() => host.hideSubfolder(folder.path)));
    }
    if (searchAvailable(host.app) && !menuHasIcon(menu, ["search"])) {
      menu.addItem((item) => item.setTitle(host.t("searchInGlobal")).setSection("fpv").setIcon("search").onClick(() => {
        void host.searchFolder(folder);
      }));
    }
    if (!menuHasIcon(menu, ["folder-tree"])) {
      menu.addItem((item) => item.setTitle(`${host.t("moveTo")}\u2026`).setSection("action").setIcon("folder-input").onClick(() => {
        new MoveFolderModal(
          host.app,
          [folder.path],
          host.t("vault"),
          host.t("chooseFolder"),
          (target) => {
            void host.moveToFolder([folder.path], target);
          },
          host.data.recentMoveFolders
        ).open();
      }));
    }
    menu.addItem((item) => item.setTitle(host.t("rename")).setSection("action").setIcon("pencil").onClick(() => host.startRename(folder)));
    menu.addItem((item) => item.setTitle(host.t("copyPath")).setSection("system").setIcon("copy").onClick(() => {
      void copyText(folder.path);
    }));
    if (canShowInSystemExplorer(host.app) && !menuHasIcon(menu, ["folder-open", "arrow-up-right"])) {
      menu.addItem((item) => item.setTitle(host.t("showInSystem")).setSection("system").setIcon("folder-open").onClick(() => {
        showInSystemExplorer(host.app, folder.path);
      }));
    }
    menu.addItem((item) => item.setTitle(host.t("delete")).setSection("danger").setIcon("trash-2").setWarning(true).onClick(() => {
      void host.deleteFile(folder);
    }));
  }
  return menu;
}
function buildFileMenu(host, file) {
  var _a;
  const menu = new import_obsidian4.Menu();
  menu.addItem((item) => item.setTitle(host.t("openTab")).setSection("open").setIcon("file-plus").onClick(() => {
    void host.openFile(file, "tab");
  }));
  menu.addItem((item) => item.setTitle(host.t("openRight")).setSection("open").setIcon("separator-vertical").onClick(() => {
    void host.openFile(file, "split");
  }));
  menu.addItem((item) => item.setTitle(host.t("openNewWindow")).setSection("open").setIcon("app-window").onClick(() => {
    void host.openFile(file, "window");
  }));
  const currentRoot = browsingPath(host.data);
  const pinnedList = (_a = host.data.pinnedNotes[zoneKey(currentRoot)]) != null ? _a : [];
  const isPinned = pinnedList.includes(file.path);
  menu.addItem((item) => item.setTitle(host.t(isPinned ? "unpinNote" : "pinNote")).setSection("fpv").setIcon(isPinned ? "pin-off" : "pin").onClick(() => host.togglePinNote(currentRoot, file.path)));
  menu.addItem((item) => item.setTitle(host.t("duplicate")).setSection("action").setIcon("copy-plus").onClick(() => {
    void host.duplicate(file);
  }));
  menu.addItem((item) => item.setTitle(host.t("rename")).setSection("action").setIcon("pencil").onClick(() => host.startRename(file)));
  menu.addItem((item) => item.setTitle(host.t("copyPath")).setSection("system").setIcon("copy").onClick(() => {
    void copyText(file.path);
  }));
  host.extendFileMenu(menu, file);
  if (!menuHasIcon(menu, ["folder-tree"])) {
    menu.addItem((item) => item.setTitle(`${host.t("moveTo")}\u2026`).setSection("action").setIcon("folder-input").onClick(() => {
      new MoveFolderModal(
        host.app,
        [file.path],
        host.t("vault"),
        host.t("chooseFolder"),
        (target) => {
          void host.moveToFolder([file.path], target);
        },
        host.data.recentMoveFolders
      ).open();
    }));
  }
  if (canShowInSystemExplorer(host.app) && !menuHasIcon(menu, ["folder-open", "arrow-up-right"])) {
    menu.addItem((item) => item.setTitle(host.t("showInSystem")).setSection("system").setIcon("folder-open").onClick(() => {
      showInSystemExplorer(host.app, file.path);
    }));
  }
  menu.addItem((item) => item.setTitle(host.t("delete")).setSection("danger").setIcon("trash-2").setWarning(true).onClick(() => {
    void host.deleteFile(file);
  }));
  return menu;
}

// src/dnd.ts
var import_obsidian5 = require("obsidian");
var DragController = class {
  constructor(host) {
    this.host = host;
    this.dropRows = [];
    this.hoverParent = null;
    this.hoverFolder = null;
    this.dragScroll = null;
    this.pinDragPath = null;
    this.fileDrag = null;
    this.endNativeDrag = null;
    this.dragPreviewParent = null;
    this.subfolderDrag = null;
  }
  hasSubfolderDrag() {
    return !!(this.subfolderDrag && this.fileDrag);
  }
  isVertical(bar) {
    return bar === this.host.tree() || this.host.data().layout === "vertical";
  }
  midpointEdge(event, button) {
    const rect = button.getBoundingClientRect();
    const vertical = this.host.data().layout === "vertical";
    const size = vertical ? rect.height : rect.width;
    const pos = vertical ? event.clientY - rect.top : event.clientX - rect.left;
    return size > 0 && pos > size / 2 ? "after" : "before";
  }
  isExternalFiles(event) {
    var _a;
    if (this.moveDragPaths() || this.pinDragPath) return false;
    const types = (_a = event.dataTransfer) == null ? void 0 : _a.types;
    if (!types) return false;
    return Array.from(types).includes("Files");
  }
  moveDragPaths() {
    var _a;
    if (this.host.isBusy() || this.pinDragPath) return null;
    return (_a = this.fileDrag) != null ? _a : nativeDragPaths(this.host.app);
  }
  subfolderDragSource() {
    var _a, _b;
    return (_b = (_a = this.host.views().find((v) => v.drag.subfolderDrag && v.drag.fileDrag)) == null ? void 0 : _a.drag.subfolderDrag) != null ? _b : null;
  }
  beginFileDrag(event, paths2, elements) {
    if (!event.dataTransfer) return;
    this.fileDrag = paths2;
    event.dataTransfer.setData("application/x-folder-pin-view", paths2[0]);
    event.dataTransfer.effectAllowed = "move";
    const files = paths2.map((path) => this.host.app.vault.getAbstractFileByPath(path)).filter((entry) => entry !== null);
    try {
      this.endNativeDrag = startNativeDrag(this.host.app, event, files, elements);
    } catch (error) {
      this.clear();
      event.preventDefault();
      this.host.reportError(error);
      return;
    }
    if (!this.endNativeDrag) new import_obsidian5.Notice(this.host.t("nativeDragUnavailable"));
    elements.forEach((el) => el.addClass("is-dragging"));
  }
  clear() {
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
    this.pinDragPath = null;
    this.host.contentEl().querySelectorAll(".fpv-drop-target, .fpv-drop-invalid, .is-dragging, .fpv-insert-before, .fpv-insert-after").forEach((el) => el.classList.remove("fpv-drop-target", "fpv-drop-invalid", "is-dragging", "fpv-insert-before", "fpv-insert-after"));
    const retainedSource = (_b = this.host.subfolderBar()) == null ? void 0 : _b.querySelector(".fpv-drag-source");
    if (retainedSource) retainedSource.remove();
    if (this.dragPreviewParent !== null || retainedSource) {
      this.dragPreviewParent = null;
      this.host.pinBar().querySelectorAll(".is-drag-preview").forEach((el) => el.classList.remove("is-drag-preview"));
      if (!this.host.isClosed()) this.host.renderSubfolders();
    }
  }
  clearAllViews() {
    this.host.views().forEach((view) => view.drag.clear());
  }
  clearDropRows() {
    for (const row of this.dropRows) row.removeClass("fpv-drop-group", "fpv-drop-first", "fpv-drop-last");
    this.dropRows = [];
  }
  highlightDropFolder(folder) {
    var _a;
    const start = this.host.rows().get(folder.path);
    if (!start) return;
    for (let row = start; (row == null ? void 0 : row.dataset.path) && containsPath(folder.path, row.dataset.path); row = row.nextElementSibling) {
      this.dropRows.push(row);
      row.addClass("fpv-drop-group");
    }
    start.addClass("fpv-drop-first");
    (_a = this.dropRows[this.dropRows.length - 1]) == null ? void 0 : _a.addClass("fpv-drop-last");
  }
  cancelDragHover() {
    if (this.hoverTimer !== void 0) this.host.contentEl().win.clearTimeout(this.hoverTimer);
    this.hoverTimer = void 0;
    this.hoverParent = null;
  }
  cancelFolderHover() {
    if (this.folderHoverTimer !== void 0) this.host.contentEl().win.clearTimeout(this.folderHoverTimer);
    this.folderHoverTimer = void 0;
    this.hoverFolder = null;
  }
  stopDragScroll() {
    this.dragScroll = null;
    if (this.dragScrollFrame !== void 0) this.host.contentEl().win.cancelAnimationFrame(this.dragScrollFrame);
    this.dragScrollFrame = void 0;
  }
  scrollDuringDrag(bar, event) {
    if (!this.moveDragPaths() && !this.pinDragPath && !this.subfolderDrag && !this.isExternalFiles(event)) return;
    this.dragScroll = { bar, x: event.clientX, y: event.clientY };
    if (this.dragScrollFrame !== void 0) return;
    const tick = () => {
      this.dragScrollFrame = void 0;
      const state = this.dragScroll;
      if (!state) return;
      const vertical = this.isVertical(state.bar);
      const rect = state.bar.getBoundingClientRect();
      const position = vertical ? state.y : state.x;
      const start = vertical ? rect.top : rect.left;
      const end = vertical ? rect.bottom : rect.right;
      const edge = Math.min(28, (end - start) / 3);
      const delta = edge > 0 && position < start + edge ? -Math.ceil((start + edge - position) / edge * 10) : edge > 0 && position > end - edge ? Math.ceil((position - end + edge) / edge * 10) : 0;
      if (!delta) return;
      if (vertical) state.bar.scrollTop += delta;
      else state.bar.scrollLeft += delta;
      this.dragScrollFrame = this.host.contentEl().win.requestAnimationFrame(tick);
    };
    this.dragScrollFrame = this.host.contentEl().win.requestAnimationFrame(tick);
  }
  previewParent(path) {
    var _a;
    if (this.hoverParent === path) return;
    const data = this.host.data();
    if (!data.showSubfolderBar || ((_a = this.dragPreviewParent) != null ? _a : data.activeFolderPath) === path) {
      this.cancelDragHover();
      return;
    }
    this.cancelDragHover();
    this.hoverParent = path;
    this.hoverTimer = this.host.contentEl().win.setTimeout(() => {
      this.hoverTimer = void 0;
      this.hoverParent = null;
      const currentData = this.host.data();
      if (!this.moveDragPaths() || !currentData.pinnedFolders.includes(path) || !(this.host.app.vault.getAbstractFileByPath(path) instanceof import_obsidian5.TFolder)) return;
      this.dragPreviewParent = path === currentData.activeFolderPath ? null : path;
      this.host.pinBar().querySelectorAll(".fpv-pin").forEach((button) => button.toggleClass("is-drag-preview", button.dataset.path === this.dragPreviewParent));
      this.host.renderSubfolders();
    }, 550);
  }
  previewFolder(folder) {
    if (this.hoverFolder === folder.path) return;
    this.cancelFolderHover();
    const row = this.host.rows().get(folder.path);
    if (!row || row.getAttribute("aria-expanded") === "true") return;
    this.hoverFolder = folder.path;
    this.folderHoverTimer = this.host.contentEl().win.setTimeout(() => {
      this.folderHoverTimer = void 0;
      this.hoverFolder = null;
      const paths2 = this.moveDragPaths();
      if (!paths2 || this.host.rows().get(folder.path) !== row) return;
      const plan = planMove(this.host.app.vault, paths2, folder);
      if (plan.error || !plan.moves.length) return;
      this.host.expandFolderPreview(folder, () => {
        if (this.dropRows[0] === row) {
          this.clearDropRows();
          this.highlightDropFolder(folder);
        }
      });
    }, 550);
  }
  evaluateMove(element, event, target, opts = {}) {
    var _a;
    const paths2 = this.moveDragPaths();
    if (!paths2) return;
    event.preventDefault();
    event.stopPropagation();
    if (!opts.isRow) this.cancelFolderHover();
    const tree = this.host.tree();
    if (element !== tree) tree.removeClass("fpv-drop-target", "fpv-drop-invalid");
    const key = JSON.stringify([this.host.vaultRevision(), paths2]);
    if (target instanceof import_obsidian5.TFolder && (((_a = this.dropPreview) == null ? void 0 : _a.key) !== key || this.dropPreview.target !== target)) {
      this.dropPreview = { key, target, plan: planMove(this.host.app.vault, paths2, target) };
    }
    const plan = target instanceof import_obsidian5.TFolder ? this.dropPreview.plan : null;
    const valid = !!plan && !plan.error && plan.moves.length > 0;
    const folderRow = target instanceof import_obsidian5.TFolder ? this.host.rows().get(target.path) : void 0;
    if (!valid || !folderRow || this.dropRows[0] !== folderRow || !opts.isRow) {
      this.clearDropRows();
      if (valid && target instanceof import_obsidian5.TFolder && opts.isRow) this.highlightDropFolder(target);
    }
    element.toggleClass("fpv-drop-target", valid && !this.dropRows.length && (!opts.isRow || element === tree || !folderRow));
    element.toggleClass("fpv-drop-invalid", !opts.isTreeRoot && (!plan || !!plan.error));
    if (event.dataTransfer) event.dataTransfer.dropEffect = valid ? "move" : "none";
    if (opts.parentPath) this.previewParent(opts.parentPath);
    if (opts.isRow && !opts.isTreeRoot && element.classList.contains("fpv-folder") && target instanceof import_obsidian5.TFolder && valid) {
      this.previewFolder(target);
    }
    const bar = element.closest(".fpv-bar");
    this.scrollDuringDrag(bar != null ? bar : tree, event);
  }
  handleMoveDrop(event, target) {
    const paths2 = this.moveDragPaths();
    if (!paths2) return;
    event.preventDefault();
    event.stopPropagation();
    const destinationRegion = this.dragPreviewParent;
    this.clearAllViews();
    if (!(target instanceof import_obsidian5.TFolder)) {
      this.host.reportError(this.host.t("missing"));
      return;
    }
    void this.host.moveToFolder(paths2, target, destinationRegion);
  }
  async handleExternalDrop(event, target) {
    var _a;
    const files = (_a = event.dataTransfer) == null ? void 0 : _a.files;
    if (!files || !files.length || !(target instanceof import_obsidian5.TFolder)) return;
    event.preventDefault();
    event.stopPropagation();
    this.clearAllViews();
    try {
      await this.host.runBatch(() => importExternalFiles(this.host.app, target, files));
      this.host.renderTree();
    } catch (error) {
      this.host.reportError(error);
    }
  }
  attachPinBar() {
    const bar = this.host.pinBar();
    const container = this.host.parentRow();
    bar.addEventListener("dragstart", (event) => {
      var _a;
      const button = event.target.closest(".fpv-pin[data-path]");
      const path = button == null ? void 0 : button.dataset.path;
      if (!button || !path || this.host.isBusy()) {
        event.preventDefault();
        return;
      }
      this.clear();
      this.pinDragPath = path;
      button.addClass("is-dragging");
      (_a = event.dataTransfer) == null ? void 0 : _a.setData("text/plain", path);
      if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
    });
    bar.addEventListener("dragend", () => this.clear());
    container.addEventListener("dragover", (event) => {
      const button = event.target.closest(".fpv-pin[data-path]");
      const addButton = event.target.closest(".fpv-pin-add");
      const targetPath = button == null ? void 0 : button.dataset.path;
      if (this.pinDragPath) {
        if (!button || !targetPath || this.pinDragPath === targetPath) return;
        event.preventDefault();
        bar.querySelectorAll(".fpv-insert-before, .fpv-insert-after").forEach((el) => el.classList.remove("fpv-insert-before", "fpv-insert-after"));
        button.addClass(`fpv-insert-${this.midpointEdge(event, button)}`);
        if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
        this.scrollDuringDrag(bar, event);
        return;
      }
      const data = this.host.data();
      const paths2 = this.moveDragPaths();
      if (paths2 && (addButton || !button)) {
        const single = paths2.length === 1 ? this.host.app.vault.getAbstractFileByPath(paths2[0]) : null;
        if (single instanceof import_obsidian5.TFolder && !data.pinnedFolders.includes(single.path)) {
          event.preventDefault();
          event.stopPropagation();
          (addButton != null ? addButton : bar).addClass("fpv-drop-target");
          if (event.dataTransfer) event.dataTransfer.dropEffect = "link";
          return;
        }
      }
      if (button && targetPath) {
        if (this.isExternalFiles(event)) {
          event.preventDefault();
          button.addClass("fpv-drop-target");
          if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
          return;
        }
        this.evaluateMove(button, event, this.host.app.vault.getAbstractFileByPath(targetPath), { parentPath: targetPath });
      }
    });
    container.addEventListener("dragleave", (event) => {
      const related = event.relatedTarget;
      if (!related || !container.contains(related)) {
        this.stopDragScroll();
        container.querySelectorAll(".fpv-insert-before, .fpv-insert-after, .fpv-drop-target, .fpv-drop-invalid").forEach((el) => el.classList.remove("fpv-insert-before", "fpv-insert-after", "fpv-drop-target", "fpv-drop-invalid"));
        bar.removeClass("fpv-drop-target");
        this.cancelDragHover();
        return;
      }
      const leaving = event.target.closest(".fpv-pin, .fpv-pin-add");
      if (leaving && !leaving.contains(related)) {
        leaving.removeClass("fpv-insert-before", "fpv-insert-after", "fpv-drop-target", "fpv-drop-invalid");
        if (leaving.dataset.path && this.hoverParent === leaving.dataset.path) this.cancelDragHover();
      }
    });
    container.addEventListener("drop", (event) => {
      const button = event.target.closest(".fpv-pin[data-path]");
      const addButton = event.target.closest(".fpv-pin-add");
      const targetPath = button == null ? void 0 : button.dataset.path;
      const data = this.host.data();
      if (this.pinDragPath && button && targetPath) {
        event.preventDefault();
        event.stopPropagation();
        const pins = data.pinnedFolders;
        const sourcePath = this.pinDragPath;
        const from = pins.indexOf(sourcePath);
        const edge = this.midpointEdge(event, button);
        this.clear();
        if (from < 0 || sourcePath === targetPath) return;
        const [moved] = pins.splice(from, 1);
        const to = pins.indexOf(targetPath);
        if (to < 0) return;
        pins.splice(to + (edge === "after" ? 1 : 0), 0, moved);
        this.host.persist();
        this.host.views().forEach((view) => view.drag.host.renderPins());
        return;
      }
      const paths2 = this.moveDragPaths();
      if (paths2 && (addButton || !button)) {
        const single = paths2.length === 1 ? this.host.app.vault.getAbstractFileByPath(paths2[0]) : null;
        if (single instanceof import_obsidian5.TFolder && !data.pinnedFolders.includes(single.path)) {
          event.preventDefault();
          event.stopPropagation();
          this.clearAllViews();
          void this.host.pinFolder(single.path);
          return;
        }
      }
      if (button && targetPath) {
        const folder = this.host.app.vault.getAbstractFileByPath(targetPath);
        if (this.isExternalFiles(event)) {
          void this.handleExternalDrop(event, folder);
          return;
        }
        this.handleMoveDrop(event, folder);
      }
    });
  }
  attachSubfolderBar(getOrder, getParent) {
    const bar = this.host.subfolderBar();
    bar.addEventListener("dragstart", (event) => {
      const button = event.target.closest(".fpv-subfolder[data-path]");
      const path = button == null ? void 0 : button.dataset.path;
      const parent = getParent();
      if (!button || !path || !parent || this.host.isBusy() || !event.dataTransfer) {
        event.preventDefault();
        return;
      }
      this.clear();
      this.subfolderDrag = { parent, path };
      this.beginFileDrag(event, [path], [button]);
    });
    bar.addEventListener("dragend", () => this.clear());
    bar.addEventListener("dragover", (event) => {
      const button = event.target.closest(".fpv-subfolder[data-path]");
      const path = button == null ? void 0 : button.dataset.path;
      const parent = getParent();
      if (!button || !path || !parent) {
        this.scrollDuringDrag(bar, event);
        return;
      }
      const source = this.subfolderDragSource();
      if (source && source.parent === parent) {
        event.preventDefault();
        event.stopPropagation();
        this.cancelDragHover();
        this.cancelFolderHover();
        bar.querySelectorAll(".fpv-insert-before, .fpv-insert-after, .fpv-drop-target, .fpv-drop-invalid").forEach((el) => el.classList.remove("fpv-insert-before", "fpv-insert-after", "fpv-drop-target", "fpv-drop-invalid"));
        if (source.path !== path) {
          button.addClass(`fpv-insert-${this.midpointEdge(event, button)}`);
          if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
        } else if (event.dataTransfer) {
          event.dataTransfer.dropEffect = "none";
        }
        this.scrollDuringDrag(bar, event);
        return;
      }
      if (this.isExternalFiles(event)) {
        event.preventDefault();
        button.addClass("fpv-drop-target");
        if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
        return;
      }
      this.evaluateMove(button, event, this.host.app.vault.getAbstractFileByPath(path));
    });
    bar.addEventListener("dragleave", (event) => {
      const related = event.relatedTarget;
      if (!related || !bar.contains(related)) {
        this.stopDragScroll();
        bar.querySelectorAll(".fpv-insert-before, .fpv-insert-after, .fpv-drop-target, .fpv-drop-invalid").forEach((el) => el.classList.remove("fpv-insert-before", "fpv-insert-after", "fpv-drop-target", "fpv-drop-invalid"));
        return;
      }
      const leaving = event.target.closest(".fpv-subfolder");
      if (leaving && !leaving.contains(related)) {
        leaving.removeClass("fpv-insert-before", "fpv-insert-after", "fpv-drop-target", "fpv-drop-invalid");
      }
    });
    bar.addEventListener("drop", (event) => {
      const button = event.target.closest(".fpv-subfolder[data-path]");
      const path = button == null ? void 0 : button.dataset.path;
      const parent = getParent();
      if (!button || !path || !parent) return;
      const source = this.subfolderDragSource();
      if (source && source.parent === parent) {
        event.preventDefault();
        event.stopPropagation();
        const order = getOrder();
        const edge = this.midpointEdge(event, button);
        this.clearAllViews();
        if (source.path === path || !order.includes(source.path)) return;
        const next = order.filter((entry) => entry !== source.path);
        const to = next.indexOf(path);
        if (to < 0) return;
        next.splice(to + (edge === "after" ? 1 : 0), 0, source.path);
        this.host.data().subfolderOrders[zoneKey(parent)] = next;
        this.host.persist();
        this.host.views().forEach((view) => view.drag.host.renderPins());
        return;
      }
      const folder = this.host.app.vault.getAbstractFileByPath(path);
      if (this.isExternalFiles(event)) {
        void this.handleExternalDrop(event, folder);
        return;
      }
      this.handleMoveDrop(event, folder);
    });
  }
  attachTree(getSelectedPaths) {
    const tree = this.host.tree();
    tree.addEventListener("dragstart", (event) => {
      const row = event.target.closest(".fpv-row[data-path]");
      const path = row == null ? void 0 : row.dataset.path;
      if (!row || !path || this.host.isBusy() || !event.dataTransfer) {
        event.preventDefault();
        return;
      }
      this.clear();
      const selected = getSelectedPaths();
      const paths2 = selected.has(path) ? [...selected] : [path];
      const elements = paths2.map((p) => this.host.rows().get(p)).filter((el) => !!el);
      this.beginFileDrag(event, paths2, elements);
    });
    tree.addEventListener("dragend", () => this.clear());
    tree.addEventListener("dragover", (event) => {
      this.scrollDuringDrag(tree, event);
      if (!this.host.canDropInTree()) return;
      const row = event.target.closest(".fpv-row[data-path]");
      if (!(row == null ? void 0 : row.classList.contains("fpv-folder"))) this.cancelFolderHover();
      const target = this.resolveTreeDropTarget(row);
      if (this.isExternalFiles(event)) {
        if (!(target instanceof import_obsidian5.TFolder)) return;
        event.preventDefault();
        event.stopPropagation();
        this.clearDropRows();
        tree.removeClass("fpv-drop-target");
        if (row == null ? void 0 : row.classList.contains("fpv-folder")) this.highlightDropFolder(target);
        else tree.addClass("fpv-drop-target");
        if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
        return;
      }
      if (!this.moveDragPaths()) return;
      const isFolderRow = !!(row == null ? void 0 : row.classList.contains("fpv-folder"));
      this.evaluateMove(row != null ? row : tree, event, target, {
        isRow: !!row,
        isTreeRoot: !isFolderRow && (!row || target === this.host.rootFolder())
      });
    });
    tree.addEventListener("dragleave", (event) => {
      const related = event.relatedTarget;
      if (!related || !tree.contains(related)) {
        this.stopDragScroll();
        this.cancelFolderHover();
        this.clearDropRows();
        tree.removeClass("fpv-drop-target", "fpv-drop-invalid");
        tree.querySelectorAll(".fpv-drop-target, .fpv-drop-invalid").forEach((el) => el.classList.remove("fpv-drop-target", "fpv-drop-invalid"));
        return;
      }
      const leavingRow = event.target.closest(".fpv-row");
      if (leavingRow && !leavingRow.contains(related)) {
        leavingRow.removeClass("fpv-drop-target", "fpv-drop-invalid");
        if (this.hoverFolder === leavingRow.dataset.path) this.cancelFolderHover();
        if (!this.dropRows.some((r) => r.contains(related))) this.clearDropRows();
      }
    });
    tree.addEventListener("drop", (event) => {
      if (!this.host.canDropInTree()) return;
      const row = event.target.closest(".fpv-row[data-path]");
      const target = this.resolveTreeDropTarget(row);
      if (this.isExternalFiles(event)) {
        void this.handleExternalDrop(event, target);
        return;
      }
      this.handleMoveDrop(event, target);
    });
  }
  resolveTreeDropTarget(row) {
    var _a;
    const path = row == null ? void 0 : row.dataset.path;
    if (!path) return this.host.rootFolder();
    const file = this.host.app.vault.getAbstractFileByPath(path);
    if (file instanceof import_obsidian5.TFolder) return file;
    return (_a = file == null ? void 0 : file.parent) != null ? _a : this.host.rootFolder();
  }
};

// src/editor.ts
var import_obsidian6 = require("obsidian");
var InlineEditorController = class {
  constructor(host) {
    this.host = host;
    this.editor = null;
  }
  isActive() {
    return !!this.editor;
  }
  isBusy() {
    var _a;
    return !!((_a = this.editor) == null ? void 0 : _a.busy);
  }
  cancel() {
    if (!this.editor) return;
    this.editor.el.remove();
    this.editor = null;
  }
  startRename(file) {
    var _a;
    if ((_a = this.editor) == null ? void 0 : _a.busy) return;
    this.cancel();
    const initial = file instanceof import_obsidian6.TFile && file.extension ? file.basename : file.name;
    const performRename = async (value) => {
      var _a2, _b;
      if (this.host.app.vault.getAbstractFileByPath(file.path) !== file) throw new Error(this.host.t("missing"));
      const parentFolder = file.parent;
      const path = entryPath((_a2 = parentFolder == null ? void 0 : parentFolder.path) != null ? _a2 : "", value, file instanceof import_obsidian6.TFile ? file.extension : "");
      if (path === file.path) return;
      const candidateName = (_b = path.split("/").pop()) != null ? _b : "";
      const collision = parentFolder == null ? void 0 : parentFolder.children.some((child) => child !== file && normalizeNameKey(child.name) === normalizeNameKey(candidateName));
      if (collision || this.host.app.vault.getAbstractFileByPath(path) && this.host.app.vault.getAbstractFileByPath(path) !== file) {
        throw new Error(this.host.t("exists"));
      }
      await this.host.app.fileManager.renameFile(file, path);
      this.host.setFocusedPath(path);
    };
    const row = this.host.rows().get(file.path);
    if (row) {
      this.attachRowEditor(row, initial, performRename);
      return;
    }
    const subBar = this.host.subfolderBar();
    const pinBar = this.host.pinBar();
    const subChip = Array.from(subBar.querySelectorAll(".fpv-subfolder")).find((el) => el.dataset.path === file.path);
    const pinChip = !subChip ? Array.from(pinBar.querySelectorAll(".fpv-pin")).find((el) => el.dataset.path === file.path) : void 0;
    const chip = subChip != null ? subChip : pinChip;
    if (chip) {
      const bar = subChip ? subBar : pinBar;
      const hostEl = bar.createDiv("fpv-chip-editor");
      chip.after(hostEl);
      chip.hidden = true;
      this.beginEditor(hostEl, initial, performRename, () => {
        chip.hidden = false;
        this.host.renderPins();
        this.host.renderTree(false, void 0, false);
      });
      return;
    }
    const data = this.host.data();
    if (data.activeFolderPath && directChild(data.activeFolderPath, file.path)) {
      this.host.captureScroll();
      data.activeSubfolderPath = null;
      data.browseFolderPath = null;
      this.host.persist();
    }
    this.host.renderTree(true, file.path);
    const fallbackRow = this.host.rows().get(file.path);
    if (fallbackRow) this.attachRowEditor(fallbackRow, initial, performRename);
  }
  attachRowEditor(row, initial, performRename) {
    const tree = this.host.tree();
    const hostEl = tree.createDiv("fpv-editor-row");
    const depth = Number(row.style.getPropertyValue("--fpv-depth")) || 0;
    hostEl.style.setProperty("--fpv-depth", String(depth));
    if (depth > 0) hostEl.addClass("has-guides");
    row.after(hostEl);
    row.hidden = true;
    this.beginEditor(hostEl, initial, performRename, () => {
      this.host.renderTree();
      this.host.focusRow(this.host.getFocusedPath(), false);
    });
  }
  beginEditor(hostEl, initial, action, restore) {
    const input = hostEl.createEl("input", {
      cls: "fpv-input",
      type: "text",
      value: initial,
      attr: { "aria-label": this.host.t("rename"), spellcheck: "false" }
    });
    const error = hostEl.createDiv({
      cls: "fpv-input-message",
      attr: { hidden: "", role: "status", "aria-live": "polite" }
    });
    let composing = false;
    const editor = {
      el: hostEl,
      input,
      busy: false,
      cancel: () => {
        if (this.editor !== editor || editor.busy) return;
        this.editor = null;
        hostEl.remove();
        restore();
        this.host.onEditorEnd();
      },
      commit: async () => {
        if (editor.busy || this.editor !== editor) return;
        const value = input.value.trim();
        if (!validName(value)) {
          error.setText(this.host.t("invalidName"));
          error.hidden = false;
          input.setAttribute("aria-invalid", "true");
          input.focus();
          return;
        }
        editor.busy = true;
        input.disabled = true;
        try {
          await action(value);
          if (this.editor !== editor || this.host.isClosed()) return;
          this.editor = null;
          hostEl.remove();
          restore();
          const focused = this.host.getFocusedPath();
          const row = focused ? this.host.rows().get(focused) : null;
          if (row) this.host.revealRow(row);
          this.host.persist();
          this.host.onEditorEnd();
        } catch (failure) {
          if (this.editor !== editor || this.host.isClosed()) return;
          editor.busy = false;
          input.disabled = false;
          error.setText(this.host.t("operationFailed") + ": " + (failure instanceof Error ? failure.message : String(failure)));
          error.hidden = false;
          input.setAttribute("aria-invalid", "true");
          input.focus();
        }
      }
    };
    this.editor = editor;
    input.addEventListener("keydown", (event) => {
      event.stopPropagation();
      if (event.isComposing || composing) return;
      if (event.key === "Enter") {
        event.preventDefault();
        void editor.commit();
      } else if (event.key === "Escape" && !editor.busy) {
        event.preventDefault();
        editor.cancel();
      }
    });
    input.addEventListener("compositionstart", () => {
      composing = true;
    });
    input.addEventListener("compositionend", () => {
      composing = false;
    });
    input.addEventListener("input", () => {
      input.removeAttribute("aria-invalid");
      error.hidden = true;
      error.setText("");
    });
    input.addEventListener("blur", () => {
      if (this.editor !== editor || editor.busy || this.host.isClosed()) return;
      const value = input.value.trim();
      if (!value || value === initial || !validName(value)) {
        editor.cancel();
      } else {
        void editor.commit();
      }
    });
    input.focus({ preventScroll: true });
    input.select();
    if (hostEl.parentElement === this.host.tree()) this.host.revealRow(hostEl);
  }
};

// src/resize.ts
function attachSeparatorResize(host) {
  let state = null;
  const finish = (commit) => {
    var _a, _b;
    if (!state) return;
    const active = state;
    state = null;
    if (!commit) host.setHeight(active.startHeight);
    if ((_b = (_a = host.separator).hasPointerCapture) == null ? void 0 : _b.call(_a, active.pointer)) host.separator.releasePointerCapture(active.pointer);
    host.contentEl.removeClass("fpv-resizing");
    host.persist();
  };
  host.registerDomEvent(host.separator, "pointerdown", (event) => {
    if (state || event.button !== 0 || !host.isVertical()) return;
    const height = host.contentEl.getBoundingClientRect().height;
    if (!height) return;
    event.preventDefault();
    host.separator.focus({ preventScroll: true });
    state = { pointer: event.pointerId, startY: event.clientY, startHeight: host.getHeight(), height };
    host.separator.setPointerCapture(event.pointerId);
    host.contentEl.addClass("fpv-resizing");
  });
  host.registerDomEvent(host.separator, "pointermove", (event) => {
    if (state && state.pointer === event.pointerId) {
      host.setHeight(state.startHeight + (event.clientY - state.startY) / state.height * 100);
    }
  });
  host.registerDomEvent(host.separator, "pointerup", (event) => {
    if ((state == null ? void 0 : state.pointer) === event.pointerId) finish(true);
  });
  host.registerDomEvent(host.separator, "pointercancel", () => finish(false));
  host.registerDomEvent(host.separator, "lostpointercapture", () => finish(true));
  host.registerDomEvent(host.separator, "keydown", (event) => {
    if (event.key === "Escape" && state) {
      finish(false);
      return;
    }
    const step = event.shiftKey ? 5 : 2;
    const value = event.key === "ArrowUp" ? host.getHeight() - step : event.key === "ArrowDown" ? host.getHeight() + step : event.key === "Home" ? 20 : event.key === "End" ? 60 : null;
    if (value === null) return;
    event.preventDefault();
    host.setHeight(value);
    host.persist();
  });
  host.registerDomEvent(host.separator, "dblclick", () => {
    host.setHeight(36);
    host.persist();
  });
  return { finish };
}

// src/selection.ts
var SelectionState = class {
  constructor() {
    this.selectedPaths = /* @__PURE__ */ new Set();
    this.selectionAnchor = null;
    this.focusedPath = null;
    this.activeRowEl = null;
    this.focusedRowEl = null;
    this.selectedRowEls = /* @__PURE__ */ new Set();
  }
  resetDom() {
    this.activeRowEl = null;
    this.focusedRowEl = null;
    this.selectedRowEls.clear();
  }
  prune(visiblePaths) {
    if (this.selectedPaths.size) {
      for (const path of [...this.selectedPaths]) {
        if (!visiblePaths.has(path)) this.selectedPaths.delete(path);
      }
    }
    if (this.selectionAnchor && !visiblePaths.has(this.selectionAnchor)) {
      this.selectionAnchor = null;
    }
  }
  selectOnly(path, rows) {
    this.selectedPaths.clear();
    this.selectedPaths.add(path);
    this.selectionAnchor = path;
    this.updateSelection(rows);
  }
  toggle(path, rows) {
    if (this.selectedPaths.has(path)) this.selectedPaths.delete(path);
    else this.selectedPaths.add(path);
    this.selectionAnchor = path;
    this.updateSelection(rows);
  }
  selectRange(visible, path, rows, add = false) {
    const end = visible.findIndex((file) => file.path === path);
    const start = visible.findIndex((file) => file.path === this.selectionAnchor);
    if (start < 0 || end < 0) {
      this.selectOnly(path, rows);
      return;
    }
    if (!add) this.selectedPaths.clear();
    for (let index = Math.min(start, end); index <= Math.max(start, end); index++) {
      this.selectedPaths.add(visible[index].path);
    }
    this.updateSelection(rows);
  }
  selectAll(visible, rows) {
    this.selectedPaths = new Set(visible.map((file) => file.path));
    this.updateSelection(rows);
  }
  clear(rows) {
    this.selectedPaths.clear();
    this.selectionAnchor = null;
    this.updateSelection(rows);
  }
  updateHighlight(rows, activePath) {
    var _a;
    const nextRow = activePath ? (_a = rows.get(activePath)) != null ? _a : null : null;
    if (this.activeRowEl && this.activeRowEl !== nextRow) {
      this.activeRowEl.removeClass("is-active");
    }
    if (nextRow && this.activeRowEl !== nextRow) {
      nextRow.addClass("is-active");
    }
    this.activeRowEl = nextRow;
  }
  updateTabStops(tree, rows) {
    var _a;
    tree.tabIndex = rows.size ? -1 : 0;
    const nextRow = this.focusedPath ? (_a = rows.get(this.focusedPath)) != null ? _a : null : null;
    if (this.focusedRowEl && this.focusedRowEl !== nextRow) {
      this.focusedRowEl.tabIndex = -1;
    }
    if (nextRow) {
      nextRow.tabIndex = 0;
    }
    this.focusedRowEl = nextRow;
  }
  updateSelection(rows) {
    for (const el of [...this.selectedRowEls]) {
      const path = el.dataset.path;
      if (!path || !this.selectedPaths.has(path) || rows.get(path) !== el) {
        el.removeClass("is-selected");
        el.setAttribute("aria-selected", "false");
        this.selectedRowEls.delete(el);
      }
    }
    for (const path of this.selectedPaths) {
      const row = rows.get(path);
      if (row && !this.selectedRowEls.has(row)) {
        row.addClass("is-selected");
        row.setAttribute("aria-selected", "true");
        this.selectedRowEls.add(row);
      }
    }
  }
};

// src/view.ts
var VIEW_TYPE = "folder-pin-view";
var FILTER_RENDER_LIMIT = 200;
var nextLabelId = 0;
var FolderPinView = class extends import_obsidian7.ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.selection = new SelectionState();
    this.containerLabels = [];
    this.rows = /* @__PURE__ */ new Map();
    this.visible = [];
    this.currentSubfolderOrder = [];
    this.pinSignature = "";
    this.pinAddSignature = "";
    this.subfolderSignature = "";
    this.renderedZone = null;
    this.lastActive = null;
    this.countCacheRevision = -1;
    this.countCache = /* @__PURE__ */ new Map();
    this.filterOpen = false;
    this.filterQuery = "";
    this.filterTotalMatches = 0;
    this.filterComposing = false;
    this.typeAhead = "";
    this.hoverTarget = null;
    this.finishResize = () => {
    };
    this.moving = false;
    this.creationId = 0;
    this.navigationId = 0;
    this.openingPath = null;
    this.deletingPaths = /* @__PURE__ */ new Set();
    this.closed = false;
    this.pendingSync = false;
    this.lastLanguage = "";
    this.t = (key) => this.plugin.t(key);
    this.onResolutionChange = () => {
      this.watchResolution();
      this.syncHairlineWidth();
    };
    const dragHost = {
      app: this.app,
      data: () => this.plugin.data,
      vaultRevision: () => this.plugin.vaultRevision,
      contentEl: () => this.contentEl,
      parentRow: () => this.parentRow,
      pinBar: () => this.pinBar,
      subfolderBar: () => this.subfolderBar,
      tree: () => this.tree,
      rows: () => this.rows,
      isBusy: () => this.closed || this.moving || this.editor.isActive(),
      isClosed: () => this.closed,
      t: (key) => this.t(key),
      reportError: (error) => this.reportError(error),
      views: () => this.plugin.views(),
      rootFolder: () => this.rootFolder(),
      canDropInTree: () => !this.filterQuery && !this.editor.isActive(),
      renderPins: () => this.renderPins(),
      renderSubfolders: () => this.renderSubfolders(),
      expandFolderPreview: (folder, onHighlight) => this.expandFolderPreview(folder, onHighlight),
      moveToFolder: (paths2, target, region) => this.moveToFolder(paths2, target, region),
      pinFolder: (path) => this.plugin.setPinned(path, true),
      persist: () => this.plugin.persist(),
      renderTree: (capture) => this.renderTree(capture),
      runBatch: (fn) => this.plugin.runBatch(fn)
    };
    this.drag = new DragController(dragHost);
    this.editor = new InlineEditorController({
      app: this.app,
      data: () => this.plugin.data,
      tree: () => this.tree,
      pinBar: () => this.pinBar,
      subfolderBar: () => this.subfolderBar,
      rows: () => this.rows,
      isClosed: () => this.closed,
      t: (key) => this.t(key),
      captureScroll: () => this.captureScroll(),
      persist: () => this.plugin.persist(),
      renderPins: () => this.renderPins(),
      renderTree: (capture, editingPath, syncSubfolders) => this.renderTree(capture, editingPath, syncSubfolders),
      focusRow: (path, reveal) => this.focusRow(path, reveal),
      revealRow: (row) => this.revealRow(row),
      getFocusedPath: () => this.selection.focusedPath,
      setFocusedPath: (path) => {
        this.selection.focusedPath = path;
      },
      onEditorEnd: () => this.onEditorEnd()
    });
  }
  get pluginId() {
    return this.plugin.manifest.id || "folder-pin-view";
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
    this.pendingSync = false;
    this.pinSignature = "";
    this.pinAddSignature = "";
    this.subfolderSignature = "";
    this.contentEl.empty();
    this.contentEl.addClass("fpv-root");
    this.applyTheme();
    this.headerEl = this.contentEl.createDiv({ cls: "nav-header fpv-header" });
    this.toolbar = this.headerEl.createDiv({ cls: "nav-buttons-container fpv-toolbar", attr: { role: "toolbar" } });
    this.navigationEl = this.contentEl.createDiv({ cls: "fpv-navigation" });
    const parentColumn = this.navigationEl.createDiv({ cls: "fpv-column fpv-parent-column" });
    this.parentRow = parentColumn.createDiv({ cls: "fpv-parent-row" });
    this.pinBar = this.parentRow.createDiv({ cls: "fpv-bar fpv-parent-bar", attr: { role: "tablist" } });
    this.pinAddBtn = this.parentRow.createEl("button", {
      cls: "fpv-pin-add",
      attr: { type: "button" }
    });
    this.pinAddBtn.addEventListener("click", () => {
      new PinFolderModal(
        this.app,
        this.data.pinnedFolders,
        this.t("choosePinFolder"),
        (folder) => {
          void this.plugin.setPinned(folder.path, true);
        }
      ).open();
    });
    this.subfolderColumn = this.navigationEl.createDiv({ cls: "fpv-column fpv-child-column" });
    this.subfolderBar = this.subfolderColumn.createDiv({ cls: "fpv-bar fpv-subfolder-bar", attr: { role: "tablist" } });
    this.separator = this.contentEl.createDiv({
      cls: "fpv-separator",
      attr: { role: "separator", tabindex: "0", "aria-orientation": "horizontal", "aria-valuemin": "20", "aria-valuemax": "60" }
    });
    this.finishResize = attachSeparatorResize({
      contentEl: this.contentEl,
      separator: this.separator,
      isVertical: () => this.data.layout === "vertical",
      getHeight: () => this.data.navigationHeight,
      setHeight: (height) => this.setNavigationHeight(height),
      persist: () => this.plugin.persist(),
      registerDomEvent: (el, type, cb) => this.registerDomEvent(el, type, cb)
    }).finish;
    this.location = this.contentEl.createDiv({ cls: "fpv-location", attr: { hidden: "" } });
    this.locationBack = this.location.createEl("button", { cls: "clickable-icon fpv-location-back", attr: { type: "button" } });
    (0, import_obsidian7.setIcon)(this.locationBack, "arrow-left");
    this.locationBack.addEventListener("click", () => {
      var _a;
      const pin = (_a = this.data.activeFolderPath) != null ? _a : this.data.pinnedFolders[0];
      if (pin) this.selectRegion(pin);
      else this.browseFolder(this.app.vault.getRoot());
    });
    this.locationCrumbs = this.location.createDiv({ cls: "fpv-location-crumbs" });
    this.locationPinBtn = this.location.createEl("button", { cls: "clickable-icon fpv-location-pin", attr: { type: "button", hidden: "" } });
    (0, import_obsidian7.setIcon)(this.locationPinBtn, "pin");
    this.locationPinBtn.addEventListener("click", () => {
      const path = this.data.browseFolderPath;
      if (path) void this.plugin.setPinned(path, true);
    });
    this.buildFilterBar();
    this.actionIsland = this.contentEl.createEl("aside", { cls: "fpv-action-island", attr: { hidden: "" } });
    this.buildActionIsland();
    this.containerLabels = [];
    for (const [container, key] of [
      [this.toolbar, "title"],
      [this.pinBar, "regions"],
      [this.subfolderBar, "subfolders"]
    ]) {
      const id = `fpv-label-${++nextLabelId}`;
      const label = this.contentEl.createSpan({ attr: { id, hidden: "" } });
      container.setAttribute("aria-labelledby", id);
      this.containerLabels.push({ el: label, key });
    }
    const treeLabelId = `fpv-label-${++nextLabelId}`;
    const treeLabel = this.contentEl.createSpan({ attr: { id: treeLabelId, hidden: "" } });
    this.tree = this.contentEl.createDiv({ cls: "fpv-tree", attr: { role: "tree", tabindex: "0" } });
    this.tree.setAttribute("aria-labelledby", treeLabelId);
    this.containerLabels.push({ el: treeLabel, key: "files" });
    this.attachBarListeners();
    this.attachTreeListeners();
    this.drag.attachPinBar();
    this.drag.attachSubfolderBar(
      () => this.currentSubfolderOrder,
      () => {
        var _a;
        return (_a = this.drag.dragPreviewParent) != null ? _a : this.data.activeFolderPath;
      }
    );
    this.drag.attachTree(() => this.selection.selectedPaths);
    this.registerDomEvent(this.contentEl.doc, "dragend", () => this.drag.clear());
    this.registerDomEvent(this.contentEl.doc, "drop", () => this.drag.clear());
    this.registerDomEvent(this.contentEl.doc, "keydown", (event) => {
      if (event.key === "Escape") this.drag.clear();
    });
    this.registerDomEvent(this.contentEl.win, "blur", () => this.drag.clear());
    this.watchResolution();
    this.syncHairlineWidth();
    this.localize();
    if (this.data.autoReveal) this.revealActive();
  }
  async onClose() {
    var _a;
    this.creationId++;
    this.captureScroll();
    this.closed = true;
    this.finishResize(false);
    this.drag.clear();
    if (this.frame !== void 0) this.contentEl.win.cancelAnimationFrame(this.frame);
    if (this.filterTimer !== void 0) this.contentEl.win.clearTimeout(this.filterTimer);
    if (this.typeAheadTimer !== void 0) this.contentEl.win.clearTimeout(this.typeAheadTimer);
    (_a = this.resolutionQuery) == null ? void 0 : _a.removeEventListener("change", this.onResolutionChange);
    this.editor.cancel();
    this.plugin.flushSave();
  }
  onResize() {
    this.schedulePinReveal();
  }
  localize() {
    if (!this.tree) return;
    this.lastLanguage = this.plugin.language;
    this.containerLabels.forEach(({ el, key }) => el.setText(this.t(key)));
    this.separator.setAttribute("aria-label", this.t("resizeNavigation"));
    this.filterInput.placeholder = this.t("filterPlaceholder");
    (0, import_obsidian7.setTooltip)(this.filterGlobalBtn, this.t("searchInGlobal"));
    (0, import_obsidian7.setTooltip)(this.locationPinBtn, this.t("pinThisFolder"));
    (0, import_obsidian7.setTooltip)(this.islandOpenBtn, this.t("openSelected"));
    (0, import_obsidian7.setTooltip)(this.islandMoveBtn, this.t("moveSelected"));
    (0, import_obsidian7.setTooltip)(this.islandDeleteBtn, this.t("deleteSelected"));
    (0, import_obsidian7.setTooltip)(this.islandClearBtn, this.t("clearSelection"));
    this.buildToolbar();
    this.sync();
  }
  sync() {
    if (!this.tree || this.closed) return;
    if (this.editor.isActive()) {
      this.pendingSync = true;
      return;
    }
    this.pendingSync = false;
    if (this.lastLanguage !== this.plugin.language) {
      this.localize();
      return;
    }
    this.applyTheme();
    this.validateSubfolder();
    if (this.data.browseFolderPath && !(this.app.vault.getAbstractFileByPath(this.data.browseFolderPath) instanceof import_obsidian7.TFolder)) {
      this.data.browseFolderPath = null;
    }
    if (this.renderedZone !== zoneKey(browsingPath(this.data)) && !this.editor.isBusy()) {
      this.creationId++;
      this.editor.cancel();
    }
    this.renderPins();
    this.renderTree(false, void 0, false);
  }
  onEditorEnd() {
    if (this.pendingSync && !this.closed) {
      this.pendingSync = false;
      this.sync();
    }
  }
  refreshTheme() {
    if (!this.contentEl || this.closed) return;
    this.applyTheme();
  }
  applyTheme() {
    this.contentEl.dataset.fpvTheme = this.data.theme;
  }
  refreshLayout() {
    if (!this.navigationEl || this.closed) return;
    this.finishResize(false);
    this.drag.clear();
    this.applyLayout();
    this.schedulePinReveal();
  }
  applyLayout() {
    const vertical = this.data.layout === "vertical";
    this.contentEl.toggleClass("fpv-vertical", vertical);
    this.contentEl.style.setProperty("--fpv-navigation-height", `${this.data.navigationHeight}%`);
    const hasPins = this.data.pinnedFolders.length > 0;
    this.navigationEl.toggleClass("fpv-single-column", !hasPins || !this.data.showSubfolderBar);
    this.subfolderColumn.hidden = !hasPins || !this.data.showSubfolderBar || !vertical && this.subfolderBar.hidden;
    this.separator.hidden = !vertical || !hasPins;
    this.separator.setAttribute("aria-valuenow", String(Math.round(this.data.navigationHeight)));
    this.separator.setAttribute("aria-valuetext", `${Math.round(this.data.navigationHeight)}%`);
    for (const bar of [this.pinBar, this.subfolderBar]) bar.setAttribute("aria-orientation", vertical ? "vertical" : "horizontal");
    this.updateOverflow();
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
      const rect = sort.getBoundingClientRect();
      buildSortMenu(this, browsingPath(this.data)).showAtPosition({ x: rect.left, y: rect.bottom });
    });
    this.filterButton = this.tool("search", "searchFolder", () => this.toggleFilter());
    const options = this.tool("ellipsis", "viewOptions", () => {
      const rect = options.getBoundingClientRect();
      buildViewOptionsMenu(this).showAtPosition({ x: rect.right, y: rect.bottom });
    });
    this.updateToolbar();
  }
  tool(icon, key, handler) {
    const button = this.toolbar.createDiv({
      cls: "clickable-icon nav-action-button fpv-tool",
      attr: { role: "button", tabindex: "0" }
    });
    (0, import_obsidian7.setIcon)(button, icon);
    (0, import_obsidian7.setTooltip)(button, this.t(key));
    button.addEventListener("click", handler);
    button.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        handler(event);
      }
    });
    return button;
  }
  buildFilterBar() {
    this.filterBar = this.contentEl.createDiv({ cls: "fpv-filter", attr: { hidden: "" } });
    const iconEl = this.filterBar.createSpan({ cls: "fpv-filter-icon", attr: { "aria-hidden": "true" } });
    (0, import_obsidian7.setIcon)(iconEl, "search");
    this.filterInput = this.filterBar.createEl("input", {
      cls: "fpv-filter-input",
      attr: { type: "search", spellcheck: "false" }
    });
    this.filterCountEl = this.filterBar.createSpan({ cls: "fpv-filter-count", attr: { hidden: "", "aria-live": "polite" } });
    this.filterClearBtn = this.filterBar.createEl("button", {
      cls: "clickable-icon fpv-filter-btn",
      attr: { type: "button", hidden: "" }
    });
    (0, import_obsidian7.setIcon)(this.filterClearBtn, "x");
    this.filterGlobalBtn = this.filterBar.createEl("button", {
      cls: "clickable-icon fpv-filter-btn",
      attr: { type: "button" }
    });
    (0, import_obsidian7.setIcon)(this.filterGlobalBtn, "arrow-up-right");
    const applyFilter = () => {
      this.filterQuery = this.filterInput.value.trim();
      this.filterClearBtn.hidden = !this.filterInput.value;
      this.renderTree(false);
    };
    this.filterInput.addEventListener("compositionstart", () => {
      this.filterComposing = true;
    });
    this.filterInput.addEventListener("compositionend", () => {
      this.filterComposing = false;
      if (this.filterTimer !== void 0) {
        this.contentEl.win.clearTimeout(this.filterTimer);
        this.filterTimer = void 0;
      }
      applyFilter();
    });
    this.filterInput.addEventListener("input", () => {
      if (this.filterComposing) return;
      if (this.filterTimer !== void 0) {
        this.contentEl.win.clearTimeout(this.filterTimer);
        this.filterTimer = void 0;
      }
      if (!this.filterInput.value.trim() || this.app.vault.getAllLoadedFiles().length <= 400) {
        applyFilter();
        return;
      }
      this.filterTimer = this.contentEl.win.setTimeout(() => {
        this.filterTimer = void 0;
        applyFilter();
      }, 60);
    });
    this.filterInput.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        this.toggleFilter(false);
        this.tree.focus({ preventScroll: true });
      } else if (event.key === "Enter") {
        event.preventDefault();
        const first = this.visible[0];
        if (first instanceof import_obsidian7.TFile) void this.openFile(first, event.ctrlKey || event.metaKey ? "tab" : false);
        else if (first instanceof import_obsidian7.TFolder) {
          this.toggleFilter(false);
          this.browseFolder(first);
        }
      } else if (event.key === "ArrowDown" && this.visible.length) {
        event.preventDefault();
        this.focusRow(this.visible[0].path);
      }
    });
    this.filterClearBtn.addEventListener("click", () => {
      if (this.filterTimer !== void 0) {
        this.contentEl.win.clearTimeout(this.filterTimer);
        this.filterTimer = void 0;
      }
      this.filterInput.value = "";
      this.filterQuery = "";
      this.filterClearBtn.hidden = true;
      this.filterInput.focus();
      this.renderTree(false);
    });
    this.filterGlobalBtn.addEventListener("click", () => {
      void this.searchFolder(this.rootFolder(), this.filterInput.value);
    });
  }
  buildActionIsland() {
    this.islandCount = this.actionIsland.createSpan({ cls: "fpv-island-count", attr: { role: "status", "aria-live": "polite" } });
    this.islandOpenBtn = this.actionIsland.createEl("button", { cls: "clickable-icon fpv-island-btn", attr: { type: "button" } });
    (0, import_obsidian7.setIcon)(this.islandOpenBtn, "files");
    this.islandOpenBtn.addEventListener("click", () => {
      const files = [...this.selection.selectedPaths].filter((p) => this.app.vault.getAbstractFileByPath(p) instanceof import_obsidian7.TFile);
      if (files.length) void this.openSelected(files);
    });
    this.islandMoveBtn = this.actionIsland.createEl("button", { cls: "clickable-icon fpv-island-btn", attr: { type: "button" } });
    (0, import_obsidian7.setIcon)(this.islandMoveBtn, "folder-input");
    this.islandMoveBtn.addEventListener("click", () => {
      const paths2 = [...this.selection.selectedPaths];
      if (!paths2.length) return;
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
    });
    this.islandDeleteBtn = this.actionIsland.createEl("button", { cls: "clickable-icon fpv-island-btn is-danger", attr: { type: "button" } });
    (0, import_obsidian7.setIcon)(this.islandDeleteBtn, "trash-2");
    this.islandDeleteBtn.addEventListener("click", () => openBatchDelete(this, [...this.selection.selectedPaths]));
    this.islandClearBtn = this.actionIsland.createEl("button", { cls: "clickable-icon fpv-island-btn", attr: { type: "button" } });
    (0, import_obsidian7.setIcon)(this.islandClearBtn, "x");
    this.islandClearBtn.addEventListener("click", () => this.clearSelection());
  }
  toggleFilter(force) {
    const next = force != null ? force : !this.filterOpen;
    this.filterOpen = next;
    this.filterBar.hidden = !next;
    this.updateToolbar();
    if (next) {
      this.filterInput.focus();
      this.filterInput.select();
    } else if (this.filterQuery || this.filterInput.value) {
      if (this.filterTimer !== void 0) {
        this.contentEl.win.clearTimeout(this.filterTimer);
        this.filterTimer = void 0;
      }
      this.filterInput.value = "";
      this.filterQuery = "";
      this.filterClearBtn.hidden = true;
      this.renderTree(false);
    }
  }
  updateToolbar() {
    if (!this.filterButton) return;
    this.filterButton.toggleClass("is-active", this.filterOpen);
    this.filterButton.setAttribute("aria-pressed", String(this.filterOpen));
    const root = this.rootFolder();
    this.filterGlobalBtn.hidden = !root || root.isRoot() || !searchAvailable(this.app);
    if (this.filterQuery) {
      const countText = this.filterTotalMatches > this.visible.length ? `${this.visible.length}/${this.filterTotalMatches}` : String(this.visible.length);
      this.filterCountEl.setText(countText);
      this.filterCountEl.hidden = false;
    } else {
      this.filterCountEl.hidden = true;
    }
    const temporary = this.data.browseFolderPath;
    this.location.hidden = !temporary;
    if (temporary) {
      const label = this.t(this.data.pinnedFolders.length ? "returnToPins" : "returnToRoot");
      this.locationBack.setAttribute("aria-label", label);
      (0, import_obsidian7.setTooltip)(this.locationBack, label);
      this.locationPinBtn.hidden = this.data.pinnedFolders.includes(temporary);
      this.renderLocationCrumbs(temporary);
    } else {
      this.locationCrumbs.empty();
      this.locationPinBtn.hidden = true;
    }
    this.updateActionIsland();
  }
  renderLocationCrumbs(path) {
    this.locationCrumbs.empty();
    const parts = path.split("/");
    parts.forEach((part, index) => {
      if (index > 0) this.locationCrumbs.createSpan({ cls: "fpv-crumb-sep", text: "\u203A", attr: { "aria-hidden": "true" } });
      const targetPath = parts.slice(0, index + 1).join("/");
      const btn = this.locationCrumbs.createEl("button", {
        cls: "fpv-crumb" + (index === parts.length - 1 ? " is-current" : ""),
        text: part,
        attr: { type: "button" }
      });
      btn.addEventListener("click", () => {
        const folder = this.app.vault.getAbstractFileByPath(targetPath);
        if (folder instanceof import_obsidian7.TFolder) this.browseFolder(folder);
      });
    });
  }
  updateActionIsland() {
    if (!this.actionIsland) return;
    const count = this.selection.selectedPaths.size;
    const open = count >= 2;
    this.actionIsland.hidden = !open;
    this.contentEl.toggleClass("has-action-island", open);
    if (!open) return;
    this.islandCount.setText(`${count}`);
    const hasFiles = [...this.selection.selectedPaths].some((p) => this.app.vault.getAbstractFileByPath(p) instanceof import_obsidian7.TFile);
    this.islandOpenBtn.hidden = !hasFiles;
  }
  clearSelection() {
    this.selection.clear(this.rows);
    this.updateActionIsland();
  }
  async searchFolder(folder = this.rootFolder(), queryTerm = "") {
    if (!folder || folder.isRoot()) {
      new import_obsidian7.Notice(this.t("searchNoFolder"));
      return;
    }
    if (!searchAvailable(this.app)) {
      new import_obsidian7.Notice(this.t("searchUnavailable"));
      return;
    }
    try {
      await openFolderSearch(this.app, folder.path, queryTerm);
    } catch (error) {
      this.reportError(error);
    }
  }
  attachBarListeners() {
    for (const bar of [this.pinBar, this.subfolderBar]) {
      this.registerDomEvent(bar, "wheel", (event) => {
        if (this.data.layout === "vertical") return;
        if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || bar.scrollWidth <= bar.clientWidth) return;
        const old = bar.scrollLeft;
        bar.scrollLeft += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? bar.clientWidth : 1);
        if (old !== bar.scrollLeft) event.preventDefault();
      }, { passive: false });
      this.registerDomEvent(bar, "scroll", () => this.updateBarOverflow(bar), { passive: true });
      this.registerDomEvent(bar, "dragover", (event) => this.drag.scrollDuringDrag(bar, event));
      this.registerDomEvent(bar, "dragleave", (event) => {
        if (!event.relatedTarget || !bar.contains(event.relatedTarget)) this.updateBarOverflow(bar);
      });
      this.registerDomEvent(bar, "mouseover", (event) => {
        var _a, _b;
        const btn = event.target.closest(".fpv-pin[data-path]");
        if (!btn) return;
        const label = (_a = btn.querySelector(".fpv-pin-label")) != null ? _a : btn;
        if (label.scrollWidth > label.clientWidth || btn.scrollWidth > btn.clientWidth) {
          btn.setAttribute("title", (_b = btn.dataset.path) != null ? _b : "");
        } else {
          btn.removeAttribute("title");
        }
      });
    }
    this.registerDomEvent(this.pinBar, "click", (event) => {
      const btn = event.target.closest(".fpv-pin[data-path]");
      if (btn == null ? void 0 : btn.dataset.path) this.selectRegion(btn.dataset.path);
    });
    this.registerDomEvent(this.pinBar, "contextmenu", (event) => {
      const btn = event.target.closest(".fpv-pin[data-path]");
      const path = btn == null ? void 0 : btn.dataset.path;
      if (!path) return;
      event.preventDefault();
      const folder = this.app.vault.getAbstractFileByPath(path);
      if (folder instanceof import_obsidian7.TFolder) buildFolderMenu(this, folder, "pin").showAtMouseEvent(event);
      else {
        new import_obsidian7.Menu().addItem((item) => item.setTitle(this.t("unpin")).setIcon("pin-off").onClick(() => {
          void this.plugin.setPinned(path, false);
        })).showAtMouseEvent(event);
      }
    });
    this.registerDomEvent(this.pinBar, "keydown", (event) => {
      var _a, _b, _c;
      const btn = event.target.closest(".fpv-pin[data-path]");
      const path = btn == null ? void 0 : btn.dataset.path;
      if (!path) return;
      const pins = this.data.pinnedFolders;
      let index = pins.indexOf(path);
      const vertical = this.data.layout === "vertical";
      if (vertical && event.key === "ArrowRight") {
        (_b = (_a = this.subfolderBar.querySelector(".is-active")) != null ? _a : this.subfolderBar.querySelector(".fpv-pin")) == null ? void 0 : _b.focus();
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
    this.registerDomEvent(this.subfolderBar, "click", (event) => {
      const btn = event.target.closest(".fpv-subfolder[data-path]");
      if ((btn == null ? void 0 : btn.dataset.path) && !this.editor.isActive()) this.selectSubfolder(btn.dataset.path);
    });
    this.registerDomEvent(this.subfolderBar, "contextmenu", (event) => {
      const btn = event.target.closest(".fpv-subfolder[data-path]");
      const path = btn == null ? void 0 : btn.dataset.path;
      if (!path) return;
      event.preventDefault();
      event.stopPropagation();
      const folder = this.app.vault.getAbstractFileByPath(path);
      if (folder instanceof import_obsidian7.TFolder) buildFolderMenu(this, folder, "subfolder").showAtMouseEvent(event);
    });
    this.registerDomEvent(this.subfolderBar, "keydown", (event) => {
      var _a, _b, _c;
      const btn = event.target.closest(".fpv-subfolder[data-path]");
      const path = btn == null ? void 0 : btn.dataset.path;
      if (!path || this.editor.isActive()) return;
      const order = this.currentSubfolderOrder;
      let index = order.indexOf(path);
      const vertical = this.data.layout === "vertical";
      const parent = this.data.activeFolderPath;
      if (vertical && event.key === "ArrowLeft") {
        event.preventDefault();
        (_a = this.activePin()) == null ? void 0 : _a.focus();
        return;
      }
      if (event.key === (vertical ? "ArrowUp" : "ArrowLeft")) index = (index + order.length - 1) % order.length;
      else if (event.key === (vertical ? "ArrowDown" : "ArrowRight")) index = (index + 1) % order.length;
      else if (event.key === "Home") index = 0;
      else if (event.key === "End") index = order.length - 1;
      else if (event.key === "Escape" && parent) {
        event.preventDefault();
        this.selectRegion(parent);
        (_b = this.activePin()) == null ? void 0 : _b.focus();
        return;
      } else return;
      event.preventDefault();
      this.selectSubfolder(order[index]);
      (_c = this.subfolderBar.querySelector(".is-active")) == null ? void 0 : _c.focus({ preventScroll: true });
    });
  }
  attachTreeListeners() {
    this.registerDomEvent(this.tree, "scroll", () => {
      this.captureScroll();
      this.plugin.persistScroll();
    }, { passive: true });
    this.registerDomEvent(this.tree, "keydown", (event) => this.onTreeKey(event));
    this.registerDomEvent(this.tree, "focusin", (event) => {
      const row = event.target.closest(".fpv-row[data-path]");
      if (row == null ? void 0 : row.dataset.path) {
        this.selection.focusedPath = row.dataset.path;
        this.updateTabStops();
      }
    });
    this.registerDomEvent(this.tree, "mouseover", (event) => this.onTreeMouseOver(event));
    this.registerDomEvent(this.tree, "mouseout", (event) => {
      if (this.hoverTarget && !this.hoverTarget.contains(event.relatedTarget)) {
        this.hoverTarget = null;
      }
    });
    this.registerDomEvent(this.tree, "click", (event) => this.onTreeClick(event));
    this.registerDomEvent(this.tree, "auxclick", (event) => {
      if (event.button !== 1) return;
      const row = event.target.closest(".fpv-row[data-path]");
      const file = (row == null ? void 0 : row.dataset.path) ? this.app.vault.getAbstractFileByPath(row.dataset.path) : null;
      if (file instanceof import_obsidian7.TFile) {
        event.preventDefault();
        void this.openFile(file, "tab");
      }
    });
    this.registerDomEvent(this.tree, "contextmenu", (event) => this.onTreeContextMenu(event));
  }
  onTreeMouseOver(event) {
    var _a;
    const row = event.target.closest(".fpv-row[data-path]");
    if (!row || row === this.hoverTarget) return;
    this.hoverTarget = row;
    const nameEl = row.querySelector(".fpv-name");
    if (nameEl) {
      if (nameEl.scrollWidth > nameEl.clientWidth) row.setAttribute("title", (_a = row.dataset.path) != null ? _a : "");
      else row.removeAttribute("title");
    }
    const path = row.dataset.path;
    if (!path) return;
    const file = this.app.vault.getAbstractFileByPath(path);
    if (file instanceof import_obsidian7.TFile) triggerHoverPreview(this.app, event, VIEW_TYPE, this, row, file);
  }
  onTreeClick(event) {
    if (this.editor.isActive()) return;
    const targetEl = event.target;
    const row = targetEl.closest(".fpv-row[data-path]");
    if (!(row == null ? void 0 : row.dataset.path)) {
      if (this.selection.selectedPaths.size > 1) this.clearSelection();
      return;
    }
    const path = row.dataset.path;
    const file = this.app.vault.getAbstractFileByPath(path);
    if (!file) return;
    this.selection.focusedPath = path;
    if (targetEl.closest(".fpv-arrow") && file instanceof import_obsidian7.TFolder && !row.classList.contains("fpv-pinned-note")) {
      event.stopPropagation();
      row.focus({ preventScroll: true });
      this.toggleFolder(path);
      return;
    }
    if (event.shiftKey) {
      this.selectRange(path, event.altKey || event.ctrlKey || event.metaKey);
      row.focus({ preventScroll: true });
      return;
    }
    if (event.altKey && !(event.ctrlKey || event.metaKey)) {
      this.toggleSelection(path);
      row.focus({ preventScroll: true });
      return;
    }
    if (event.ctrlKey || event.metaKey) {
      if (file instanceof import_obsidian7.TFile) {
        this.selectOnly(path);
        void this.openFile(file, event.altKey ? "split" : "tab");
      } else {
        this.toggleSelection(path);
        row.focus({ preventScroll: true });
      }
      return;
    }
    this.selectOnly(path);
    if (file instanceof import_obsidian7.TFolder) {
      row.focus({ preventScroll: true });
      this.toggleFolder(path);
    } else if (file instanceof import_obsidian7.TFile) {
      void this.openFile(file, false);
    }
  }
  onTreeContextMenu(event) {
    var _a;
    const target = event.target;
    const row = target.closest(".fpv-row[data-path]");
    if (!(row == null ? void 0 : row.dataset.path)) {
      if (event.target === this.tree || target.closest(".fpv-empty, .fpv-subfolders-empty")) {
        event.preventDefault();
        const folder = this.rootFolder();
        if (folder) buildFolderMenu(this, folder, "tree").showAtMouseEvent(event);
      }
      return;
    }
    const path = row.dataset.path;
    const file = this.app.vault.getAbstractFileByPath(path);
    if (!file) return;
    event.preventDefault();
    event.stopPropagation();
    if (!this.selection.selectedPaths.has(path)) this.selectOnly(path);
    this.selection.focusedPath = path;
    row.focus({ preventScroll: true });
    (_a = this.fileMenu(file)) == null ? void 0 : _a.showAtMouseEvent(event);
  }
  setNavigationHeight(height) {
    this.data.navigationHeight = Math.max(20, Math.min(60, height));
    this.plugin.views().forEach((view) => view.applyLayout());
  }
  needsRefresh(file) {
    var _a;
    const root = this.rootPath();
    const parent = (_a = this.drag.dragPreviewParent) != null ? _a : this.data.activeFolderPath;
    return containsPath(root, file.path) || this.data.showSubfolderBar && file instanceof import_obsidian7.TFolder && !!parent && directChild(parent, file.path);
  }
  rootPath() {
    var _a;
    return (_a = browsingPath(this.data)) != null ? _a : "";
  }
  rootFolder() {
    const root = this.rootPath() ? this.app.vault.getAbstractFileByPath(this.rootPath()) : this.app.vault.getRoot();
    return root instanceof import_obsidian7.TFolder ? root : null;
  }
  folderCount(folder) {
    if (this.countCacheRevision !== this.plugin.vaultRevision) {
      this.countCacheRevision = this.plugin.vaultRevision;
      this.countCache.clear();
    }
    const cached = this.countCache.get(folder.path);
    if (cached !== void 0) return cached;
    let total = 0;
    for (const child of folder.children) {
      if (child instanceof import_obsidian7.TFile) total++;
      else if (child instanceof import_obsidian7.TFolder) total += this.folderCount(child);
    }
    this.countCache.set(folder.path, total);
    return total;
  }
  appendPinButton(bar, path, cls, marker, count) {
    const btn = bar.createEl("button", {
      cls,
      attr: { type: "button", role: "tab", draggable: "true", "data-path": path }
    });
    if (marker == null ? void 0 : marker.color) btn.dataset.color = marker.color;
    if (marker == null ? void 0 : marker.icon) {
      const iconEl = btn.createSpan({ cls: "fpv-pin-marker", attr: { "aria-hidden": "true" } });
      (0, import_obsidian7.setIcon)(iconEl, marker.icon);
    } else if (marker == null ? void 0 : marker.color) {
      btn.createSpan({ cls: "fpv-pin-marker fpv-pin-dot", attr: { "aria-hidden": "true" } });
    }
    btn.createSpan({ cls: "fpv-pin-label", text: path.split("/").pop() || path });
    if (count !== void 0) {
      btn.createSpan({ cls: "fpv-count", text: String(count), attr: { "aria-hidden": "true" } });
    }
    return btn;
  }
  syncBarCounts(bar) {
    bar.querySelectorAll(".fpv-pin[data-path]").forEach((btn) => {
      const path = btn.dataset.path;
      const folder = path ? this.app.vault.getAbstractFileByPath(path) : null;
      const countEl = btn.querySelector(".fpv-count");
      if (countEl && folder instanceof import_obsidian7.TFolder) {
        const text = String(this.folderCount(folder));
        if (countEl.textContent !== text) countEl.setText(text);
      }
    });
  }
  renderPins() {
    var _a;
    const signature = JSON.stringify([this.data.pinnedFolders, this.data.pinMarkers, this.data.showCounts, this.plugin.language]);
    if (signature !== this.pinSignature) {
      const scroll = this.pinBar.scrollLeft;
      const scrollTop = this.pinBar.scrollTop;
      const hadFocus = this.pinBar.contains(this.contentEl.doc.activeElement);
      this.pinBar.empty();
      this.pinSignature = signature;
      this.data.pinnedFolders.forEach((path) => {
        const folder = this.app.vault.getAbstractFileByPath(path);
        const count = this.data.showCounts && folder instanceof import_obsidian7.TFolder ? this.folderCount(folder) : void 0;
        this.appendPinButton(this.pinBar, path, "fpv-pin", this.data.pinMarkers[path], count);
      });
      this.pinBar.scrollLeft = scroll;
      this.pinBar.scrollTop = scrollTop;
      this.updatePinSelection();
      if (hadFocus) (_a = this.activePin()) == null ? void 0 : _a.focus({ preventScroll: true });
    } else {
      if (this.data.showCounts) this.syncBarCounts(this.pinBar);
      this.updatePinSelection();
    }
    const empty = this.data.pinnedFolders.length === 0;
    this.pinBar.hidden = empty;
    const addSignature = JSON.stringify([empty, this.plugin.language]);
    if (addSignature !== this.pinAddSignature) {
      this.pinAddSignature = addSignature;
      this.pinAddBtn.toggleClass("is-empty-cta", empty);
      this.pinAddBtn.setAttribute("aria-label", this.t("pinFolder"));
      this.pinAddBtn.empty();
      (0, import_obsidian7.setIcon)(this.pinAddBtn, "plus");
      if (empty) {
        this.pinAddBtn.createSpan({ text: this.t("pinFolder") });
        this.pinAddBtn.removeAttribute("title");
      } else {
        (0, import_obsidian7.setTooltip)(this.pinAddBtn, this.t("pinFolder"));
      }
    }
    this.renderSubfolders();
    this.schedulePinReveal();
  }
  validateSubfolder() {
    const path = this.data.activeSubfolderPath;
    if (path && (!this.data.showSubfolderBar || !this.data.activeFolderPath || !directChild(this.data.activeFolderPath, path) || isSubfolderHidden(this.data, path) || !(this.app.vault.getAbstractFileByPath(path) instanceof import_obsidian7.TFolder))) {
      this.captureScroll();
      this.data.activeSubfolderPath = null;
      this.resetTransientState();
      this.plugin.persist();
    }
  }
  renderSubfolders() {
    var _a, _b, _c, _d;
    const parent = (_a = this.drag.dragPreviewParent) != null ? _a : this.data.activeFolderPath;
    const folder = parent ? this.app.vault.getAbstractFileByPath(parent) : null;
    const nameKeys = hiddenNameSet(this.data);
    const children = folder instanceof import_obsidian7.TFolder ? folder.children.filter((file) => file instanceof import_obsidian7.TFolder && !isSubfolderHidden(this.data, file.path, nameKeys)) : [];
    const paths2 = sortByOrder(
      children,
      "name-asc",
      this.plugin.language === "zh" ? "zh-CN" : "en",
      (child) => ({ name: child.name, folder: true })
    ).map((f) => f.path);
    const saved = parent ? (_b = this.data.subfolderOrders[zoneKey(parent)]) != null ? _b : [] : [];
    const currentPaths = new Set(paths2);
    const savedPaths = new Set(saved);
    const order = [...saved.filter((p) => currentPaths.has(p)), ...paths2.filter((p) => !savedPaths.has(p))];
    this.currentSubfolderOrder = order;
    const signature = JSON.stringify([parent, this.data.showSubfolderBar, order, this.data.showCounts, this.plugin.language]);
    if (signature !== this.subfolderSignature) {
      const sameParent = this.subfolderBar.dataset.parent === (parent != null ? parent : "");
      const scroll = sameParent ? this.subfolderBar.scrollLeft : 0;
      const scrollTop = sameParent ? this.subfolderBar.scrollTop : 0;
      const hadFocus = this.subfolderBar.contains(this.contentEl.doc.activeElement);
      const focusedTab = hadFocus && sameParent ? this.contentEl.doc.activeElement.dataset.path : null;
      const source = this.drag.hasSubfolderDrag() ? this.subfolderBar.querySelector(".is-dragging") : null;
      for (const child of Array.from(this.subfolderBar.children)) if (child !== source) child.remove();
      if (source) {
        source.addClass("fpv-drag-source");
        source.removeClass("is-active");
        source.setAttribute("aria-hidden", "true");
        source.tabIndex = -1;
      }
      this.subfolderBar.dataset.parent = parent != null ? parent : "";
      this.subfolderSignature = signature;
      if (this.data.showSubfolderBar && parent) {
        for (const path of order) {
          const subFolder = this.app.vault.getAbstractFileByPath(path);
          const count = this.data.showCounts && subFolder instanceof import_obsidian7.TFolder ? this.folderCount(subFolder) : void 0;
          this.appendPinButton(this.subfolderBar, path, "fpv-pin fpv-subfolder", void 0, count);
        }
      }
      this.subfolderBar.scrollLeft = scroll;
      this.subfolderBar.scrollTop = scrollTop;
      if (hadFocus && !source) {
        (_d = (_c = Array.from(this.subfolderBar.querySelectorAll(".fpv-pin")).find((b) => b.dataset.path === (focusedTab != null ? focusedTab : this.data.activeSubfolderPath))) != null ? _c : this.activePin()) == null ? void 0 : _d.focus({ preventScroll: true });
      }
    } else if (this.data.showCounts && this.data.showSubfolderBar && parent) {
      this.syncBarCounts(this.subfolderBar);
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
    if (this.editor.isBusy() || this.moving || !this.data.showSubfolderBar || !this.data.activeFolderPath || !directChild(this.data.activeFolderPath, path) || !(this.app.vault.getAbstractFileByPath(path) instanceof import_obsidian7.TFolder)) return;
    this.plugin.views().forEach((view) => view.navigationId++);
    this.captureScroll();
    this.resetTransientState();
    this.data.browseFolderPath = null;
    this.data.activeSubfolderPath = path;
    this.plugin.persist();
    this.plugin.refreshViews();
  }
  selectRegion(path) {
    if (this.editor.isBusy() || !this.data.pinnedFolders.includes(path)) return;
    this.plugin.views().forEach((view) => view.navigationId++);
    this.captureScroll();
    this.resetTransientState();
    this.data.browseFolderPath = null;
    this.data.activeFolderPath = path;
    this.data.activeSubfolderPath = null;
    this.plugin.persist();
    this.plugin.refreshViews();
  }
  resetTransientState() {
    this.creationId++;
    this.pendingSync = false;
    this.editor.cancel();
    this.selection.focusedPath = null;
    this.selection.selectedPaths.clear();
    this.selection.selectionAnchor = null;
    if (this.filterTimer !== void 0) {
      this.contentEl.win.clearTimeout(this.filterTimer);
      this.filterTimer = void 0;
    }
    if (this.filterOpen && this.filterQuery) {
      this.filterInput.value = "";
      this.filterQuery = "";
      this.filterClearBtn.hidden = true;
    }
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
  updateBarOverflow(bar) {
    const vertical = this.data.layout === "vertical";
    const scroll = vertical ? bar.scrollTop : bar.scrollLeft;
    const viewport = vertical ? bar.clientHeight : bar.clientWidth;
    const size = vertical ? bar.scrollHeight : bar.scrollWidth;
    bar.toggleClass("has-before", scroll > 1);
    bar.toggleClass("has-after", scroll + viewport < size - 1);
  }
  updateOverflow() {
    this.updateBarOverflow(this.pinBar);
    this.updateBarOverflow(this.subfolderBar);
  }
  canBrowseFolder() {
    return !!this.tree && !this.closed && !this.moving && !this.editor.isBusy();
  }
  browseFolder(folder) {
    var _a;
    if (!this.canBrowseFolder() || this.app.vault.getAbstractFileByPath(folder.path) !== folder) return false;
    const path = folder.isRoot() ? null : folder.path;
    const parent = path ? this.data.pinnedFolders.includes(path) ? path : (_a = revealZone(this.data.pinnedFolders, this.data.activeFolderPath, path)) != null ? _a : null : null;
    this.plugin.views().forEach((view) => {
      view.captureScroll();
      view.navigationId++;
      view.drag.clear();
      view.resetTransientState();
    });
    this.data.activeFolderPath = parent;
    const firstSub = path && parent && path !== parent && this.data.showSubfolderBar ? parent + "/" + path.slice(parent.length + 1).split("/")[0] : null;
    this.data.activeSubfolderPath = firstSub && !isSubfolderHidden(this.data, firstSub) ? firstSub : null;
    const coveredByPin = !!parent && (path === parent || this.data.showSubfolderBar && !!this.data.activeSubfolderPath);
    this.data.browseFolderPath = coveredByPin ? null : path;
    const targetRoot = browsingPath(this.data);
    const zone = getZone(this.data, targetRoot);
    const expanded = new Set(zone.expanded);
    if (path && targetRoot && path !== targetRoot && containsPath(targetRoot, path)) {
      for (const anc of ancestorPaths(path, targetRoot)) expanded.add(anc);
      expanded.add(path);
    }
    const active = this.app.workspace.getActiveFile();
    if (active && containsPath(targetRoot, active.path)) {
      for (const anc of ancestorPaths(active.path, targetRoot)) expanded.add(anc);
      this.selection.focusedPath = active.path;
    } else if (path && path !== targetRoot) {
      this.selection.focusedPath = path;
    }
    zone.expanded = [...expanded];
    this.plugin.persist();
    this.plugin.refreshViews();
    const row = this.selection.focusedPath ? this.rows.get(this.selection.focusedPath) : null;
    if (row) this.revealRow(row);
    this.schedulePinReveal();
    return true;
  }
  captureScroll() {
    if (!this.tree || this.renderedZone === null || this.filterQuery) return;
    const zone = this.data.zones[this.renderedZone];
    if (zone) zone.scrollTop = this.tree.scrollTop;
  }
  hidesParentFolders() {
    return !this.data.showParentFolders && this.data.showSubfolderBar && !!this.data.activeFolderPath && !this.data.browseFolderPath && !this.data.activeSubfolderPath;
  }
  containingSubfolder(parent, path) {
    if (!parent || path === parent || !containsPath(parent, path)) return null;
    const child = parent + "/" + path.slice(parent.length + 1).split("/")[0];
    return this.app.vault.getAbstractFileByPath(child) instanceof import_obsidian7.TFolder ? child : null;
  }
  renderTree(capture = true, editingPath, syncSubfolders = true) {
    var _a, _b, _c;
    if (!this.tree || this.closed || this.editor.isActive()) return;
    this.validateSubfolder();
    if (syncSubfolders) this.renderSubfolders();
    if (capture) this.captureScroll();
    const hadFocus = this.tree.contains(this.contentEl.doc.activeElement);
    const previousIndex = this.visible.findIndex((file) => file.path === this.selection.focusedPath);
    this.selection.resetDom();
    this.rows.clear();
    this.visible = [];
    this.filterTotalMatches = 0;
    const zonePath = browsingPath(this.data);
    this.renderedZone = zoneKey(zonePath);
    const root = this.rootFolder();
    const frag = this.contentEl.doc.createDocumentFragment();
    if (root && this.filterQuery) {
      this.drawFiltered(frag, root, this.filterQuery);
    } else if (root) {
      const pinnedFiles = this.collectPinnedNotes(root, zonePath);
      const pinnedSet = new Set(pinnedFiles.map((f) => f.path));
      let dividerEl = null;
      if (pinnedFiles.length) {
        pinnedFiles.forEach((file, index) => {
          this.drawRow(frag, file, 0, index, pinnedFiles.length, false, void 0, true);
        });
        dividerEl = frag.createDiv({ cls: "fpv-pinned-divider" });
      }
      const beforeRegular = this.visible.length;
      const hideFolders = this.hidesParentFolders();
      this.drawChildren(frag, root, 0, new Set(getZone(this.data).expanded), hideFolders, editingPath, pinnedSet);
      if (dividerEl && this.visible.length === beforeRegular) {
        dividerEl.remove();
      }
    }
    if (!this.visible.length) {
      if (!root || this.filterQuery || root.children.length === 0) {
        frag.createDiv({ cls: "fpv-empty", text: root ? this.t("empty") : this.t("missing") });
      } else if (this.hidesParentFolders() && this.currentSubfolderOrder.length > 0) {
        const box = frag.createDiv({ cls: "fpv-subfolders-empty" });
        box.createDiv({ cls: "fpv-subfolders-empty-label", text: this.t("browseSubfoldersHint") });
        const chips = box.createDiv({ cls: "fpv-empty-chips" });
        for (const subPath of this.currentSubfolderOrder) {
          const chip = chips.createEl("button", {
            cls: "fpv-empty-chip",
            text: subPath.split("/").pop() || subPath,
            attr: { type: "button", "data-path": subPath }
          });
          chip.addEventListener("click", () => this.selectSubfolder(subPath));
        }
      } else if (this.hidesParentFolders()) {
        frag.createDiv({ cls: "fpv-empty", text: this.t("empty") });
      }
    }
    this.tree.replaceChildren(frag);
    this.selection.prune(new Set(this.visible.map((file) => file.path)));
    this.tree.scrollTop = this.filterQuery ? 0 : getZone(this.data).scrollTop;
    if (!this.selection.focusedPath || !this.rows.has(this.selection.focusedPath)) {
      const active = (_a = this.app.workspace.getActiveFile()) == null ? void 0 : _a.path;
      this.selection.focusedPath = active && this.rows.has(active) ? active : (_c = (_b = this.visible[Math.max(0, Math.min(previousIndex, this.visible.length - 1))]) == null ? void 0 : _b.path) != null ? _c : null;
    }
    this.updateHighlight();
    this.updateSelection();
    this.updateTabStops();
    if (hadFocus && !this.filterOpen) this.focusRow(this.selection.focusedPath, false);
    this.updateToolbar();
  }
  collectPinnedNotes(_root, zonePath) {
    var _a;
    const key = zoneKey(zonePath);
    const saved = (_a = this.data.pinnedNotes[key]) != null ? _a : [];
    const pinnedFiles = [];
    for (const path of saved) {
      const file = this.app.vault.getAbstractFileByPath(path);
      if (file instanceof import_obsidian7.TFile && containsPath(zonePath, file.path)) pinnedFiles.push(file);
    }
    return pinnedFiles;
  }
  drawFiltered(container, root, query) {
    const needle = normalizeNameKey(query);
    const matchPath = needle.includes("/");
    const matches = [];
    const walk = (folder) => {
      for (const child of folder.children) {
        const candidate = matchPath ? child.path : child.name;
        if (normalizeNameKey(candidate).includes(needle)) matches.push(child);
        if (child instanceof import_obsidian7.TFolder) walk(child);
      }
    };
    walk(root);
    const sorted = sortByOrder(
      matches,
      effectiveSortOrder(this.data, browsingPath(this.data)),
      this.plugin.language === "zh" ? "zh-CN" : "en",
      (file) => ({
        name: file.name,
        folder: file instanceof import_obsidian7.TFolder,
        mtime: file instanceof import_obsidian7.TFile ? file.stat.mtime : 0,
        ctime: file instanceof import_obsidian7.TFile ? file.stat.ctime : 0
      })
    );
    this.filterTotalMatches = sorted.length;
    const shown = sorted.slice(0, FILTER_RENDER_LIMIT);
    const rootPrefix = root.isRoot() ? "" : root.path + "/";
    shown.forEach((file, index) => {
      const relParent = file.parent && file.parent !== root ? rootPrefix && file.parent.path.startsWith(rootPrefix) ? file.parent.path.slice(rootPrefix.length) : file.parent.path : void 0;
      this.drawRow(container, file, 0, index, shown.length, false, relParent, false, matchPath ? void 0 : needle);
    });
  }
  drawChildren(container, root, depth, expanded, hideRootFolders = false, editingPath, skipRootPaths) {
    const order = effectiveSortOrder(this.data, browsingPath(this.data));
    const locale = this.plugin.language === "zh" ? "zh-CN" : "en";
    const stack = [];
    const pushChildren = (folder, level) => {
      const children = folder.children.filter((file) => {
        if ((skipRootPaths == null ? void 0 : skipRootPaths.has(file.path)) && !this.rows.has(file.path)) return false;
        if (this.rows.has(file.path)) return false;
        if (hideRootFolders && folder === root && file instanceof import_obsidian7.TFolder && file.path !== editingPath) return false;
        return true;
      });
      const sorted = sortByOrder(children, order, locale, (file) => ({
        name: file.name,
        folder: file instanceof import_obsidian7.TFolder,
        mtime: file instanceof import_obsidian7.TFile ? file.stat.mtime : 0,
        ctime: file instanceof import_obsidian7.TFile ? file.stat.ctime : 0
      }));
      for (let index = sorted.length - 1; index >= 0; index--) {
        stack.push({ file: sorted[index], depth: level, index, count: sorted.length });
      }
    };
    pushChildren(root, depth);
    while (stack.length) {
      const { file, depth: level, index, count } = stack.pop();
      this.drawRow(container, file, level, index, count, expanded.has(file.path));
      if (file instanceof import_obsidian7.TFolder && expanded.has(file.path)) pushChildren(file, level + 1);
    }
  }
  appendHighlightedText(container, text, needle) {
    if (!needle) {
      container.setText(text);
      return;
    }
    const normalizedText = normalizeNameKey(text);
    const start = normalizedText.indexOf(needle);
    if (start < 0 || normalizedText.length !== text.length) {
      container.setText(text);
      return;
    }
    const end = start + needle.length;
    if (start > 0) container.append(text.slice(0, start));
    container.createEl("mark", { cls: "fpv-match", text: text.slice(start, end) });
    if (end < text.length) container.append(text.slice(end));
  }
  drawRow(container, file, depth, index, count, expanded, subpath, pinned = false, highlightNeedle) {
    const folder = file instanceof import_obsidian7.TFolder;
    const row = container.createDiv({
      cls: "fpv-row" + (folder ? " fpv-folder" : " fpv-file") + (pinned ? " fpv-pinned-note" : "") + (depth > 0 ? " has-guides" : ""),
      attr: {
        role: "treeitem",
        tabindex: "-1",
        draggable: "true",
        "aria-selected": "false",
        "data-path": file.path,
        "aria-level": String(depth + 1),
        "aria-posinset": String(index + 1),
        "aria-setsize": String(count)
      }
    });
    row.style.setProperty("--fpv-depth", String(depth));
    const arrow = row.createSpan({ cls: "fpv-arrow", attr: { "aria-hidden": "true" } });
    if (folder && subpath === void 0) {
      (0, import_obsidian7.setIcon)(arrow, "chevron-right");
      row.setAttribute("aria-expanded", String(expanded));
    }
    const hasExtBadge = file instanceof import_obsidian7.TFile && file.extension.toLowerCase() !== "md" && !!file.extension;
    const displayName = file instanceof import_obsidian7.TFile && file.extension ? file.basename : file.name;
    const nameEl = row.createSpan({ cls: "fpv-name" });
    this.appendHighlightedText(nameEl, displayName, highlightNeedle);
    if (hasExtBadge) {
      row.createSpan({ cls: "fpv-ext", text: file.extension.toUpperCase() });
    }
    if (folder && this.data.showCounts) {
      row.createSpan({ cls: "fpv-count", text: String(this.folderCount(file)), attr: { "aria-hidden": "true" } });
    }
    if (subpath) {
      row.createSpan({ cls: "fpv-subpath", text: subpath });
    }
    if (pinned) {
      const badge = row.createSpan({ cls: "fpv-pin-badge", attr: { "aria-hidden": "true" } });
      (0, import_obsidian7.setIcon)(badge, "pin");
    }
    this.rows.set(file.path, row);
    this.visible.push(file);
  }
  watchResolution() {
    var _a;
    (_a = this.resolutionQuery) == null ? void 0 : _a.removeEventListener("change", this.onResolutionChange);
    if (typeof this.contentEl.win.matchMedia !== "function") return;
    this.resolutionQuery = this.contentEl.win.matchMedia(`(resolution: ${this.contentEl.win.devicePixelRatio}dppx)`);
    this.resolutionQuery.addEventListener("change", this.onResolutionChange);
  }
  syncHairlineWidth() {
    if (this.closed || !this.contentEl) return;
    const ratio = this.contentEl.win.devicePixelRatio || 1;
    this.contentEl.style.setProperty("--fpv-hairline-px", `${1 / ratio}px`);
  }
  expandFolderPreview(folder, onHighlightRefresh) {
    const row = this.rows.get(folder.path);
    if (!row) return;
    const zone = getZone(this.data);
    zone.expanded = [.../* @__PURE__ */ new Set([...zone.expanded, folder.path])];
    const next = row.nextSibling;
    const frag = this.contentEl.doc.createDocumentFragment();
    this.drawChildren(frag, folder, Number(row.style.getPropertyValue("--fpv-depth")) + 1, new Set(zone.expanded));
    this.tree.insertBefore(frag, next);
    const byPath = new Map(this.visible.map((file) => [file.path, file]));
    this.visible = Array.from(this.tree.querySelectorAll(".fpv-row")).map((el) => byPath.get(el.dataset.path));
    row.setAttribute("aria-expanded", "true");
    onHighlightRefresh();
    this.updateHighlight();
    this.updateSelection();
    this.updateTabStops();
    this.plugin.persist();
  }
  async moveToNewFolder(paths2, parent, folderName) {
    if (this.moving || this.closed) return;
    const targetPath = entryPath(parent.isRoot() ? "" : parent.path, folderName);
    try {
      const folder = await this.app.vault.createFolder(targetPath);
      await this.moveToFolder(paths2, folder);
    } catch (error) {
      this.reportError(error);
    }
  }
  async moveToFolder(paths2, target, preferredRegion = null) {
    if (this.moving || this.closed) return;
    const plan = planMove(this.app.vault, paths2, target);
    if (plan.error) {
      this.reportError(this.t(plan.error));
      return;
    }
    if (!plan.moves.length) return;
    this.moving = true;
    const navigationId = this.navigationId;
    const originParent = this.data.activeFolderPath ? this.app.vault.getAbstractFileByPath(this.data.activeFolderPath) : null;
    let completed = 0;
    try {
      await this.plugin.runBatch(async () => {
        var _a;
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
          }
          if (completed > 0) this.plugin.recordMoveDestination(target.path);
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
          if (this.data.showSubfolderBar && child && !isSubfolderHidden(this.data, child)) {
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
            this.selection.focusedPath = plan.moves[0].path;
            this.selection.selectedPaths = new Set(plan.moves.map((m) => m.path));
            this.selection.selectionAnchor = plan.moves[0].path;
          }
          this.plugin.persist();
        } catch (error) {
          if (completed > 0) this.plugin.recordMoveDestination(target.path);
          this.reportError(`${this.t("moveProgress")}: ${completed}/${plan.moves.length}. ` + (error instanceof Error ? error.message : String(error)));
        }
      });
    } finally {
      this.moving = false;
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
  hasExpandableFolders() {
    const root = this.rootFolder();
    if (!root) return false;
    const hideRoot = this.hidesParentFolders();
    return root.children.some((child) => child instanceof import_obsidian7.TFolder && !hideRoot);
  }
  hasExpandedFolders() {
    return getZone(this.data).expanded.length > 0;
  }
  toggleAll() {
    if (this.editor.isActive() || this.filterQuery) return;
    const zone = getZone(this.data);
    if (zone.expanded.length) {
      zone.expanded = [];
    } else {
      if (!this.hasExpandableFolders()) return;
      const root = this.rootFolder();
      const stack = root ? [...root.children] : [];
      while (stack.length) {
        const file = stack.pop();
        if (file instanceof import_obsidian7.TFolder) {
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
    if (this.data.autoReveal && !this.editor.isActive()) this.revealActive();
  }
  revealActive(explicit = false) {
    const file = this.app.workspace.getActiveFile();
    if (!file || this.editor.isActive() || this.closed) return;
    const inTemporaryFolder = !!this.data.browseFolderPath && containsPath(this.data.browseFolderPath, file.path);
    const target = inTemporaryFolder ? this.data.activeFolderPath : revealZone(this.data.pinnedFolders, this.data.activeFolderPath, file.path);
    if (target === void 0) {
      if (explicit && file.parent) this.browseFolder(file.parent);
      return;
    }
    const previous = browsingPath(this.data);
    this.captureScroll();
    if (!inTemporaryFolder) this.data.browseFolderPath = null;
    if (target !== this.data.activeFolderPath) this.data.activeSubfolderPath = null;
    this.data.activeFolderPath = target;
    if (this.data.activeSubfolderPath && !containsPath(this.data.activeSubfolderPath, file.path)) this.data.activeSubfolderPath = null;
    if (this.hidesParentFolders()) {
      const candidate = this.containingSubfolder(target, file.path);
      this.data.activeSubfolderPath = candidate && !isSubfolderHidden(this.data, candidate) ? candidate : null;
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
      this.renderTree(!switched, void 0, false);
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
    this.selection.updateHighlight(this.rows, (_a = this.app.workspace.getActiveFile()) == null ? void 0 : _a.path);
  }
  updateTabStops() {
    this.selection.updateTabStops(this.tree, this.rows);
  }
  revealRow(row) {
    const viewport = this.tree.getBoundingClientRect();
    const rect = row.getBoundingClientRect();
    if (rect.top < viewport.top) this.tree.scrollTop -= viewport.top - rect.top;
    else if (rect.bottom > viewport.bottom) this.tree.scrollTop += rect.bottom - viewport.bottom;
    this.captureScroll();
  }
  focusRow(path, reveal = true) {
    this.selection.focusedPath = path;
    this.updateTabStops();
    const row = path ? this.rows.get(path) : null;
    (row != null ? row : this.tree).focus({ preventScroll: true });
    if (row && reveal) this.revealRow(row);
  }
  updateSelection() {
    this.selection.updateSelection(this.rows);
    this.updateActionIsland();
  }
  selectOnly(path) {
    this.selection.selectOnly(path, this.rows);
    this.updateActionIsland();
  }
  toggleSelection(path) {
    this.selection.toggle(path, this.rows);
    this.updateActionIsland();
  }
  selectRange(path, add = false) {
    this.selection.selectRange(this.visible, path, this.rows, add);
    this.updateActionIsland();
  }
  onTreeKey(event) {
    var _a;
    if (this.editor.isActive() || event.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      if (this.filterOpen) this.toggleFilter(false);
      else this.clearSelection();
      return;
    }
    if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      this.toggleFilter(true);
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") {
      event.preventDefault();
      this.selection.selectAll(this.visible, this.rows);
      this.updateActionIsland();
      return;
    }
    const index = this.visible.findIndex((file2) => file2.path === this.selection.focusedPath);
    const file = this.visible[index];
    if (!file) return;
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && event.key !== " ") {
      this.handleTypeAhead(event.key, index);
      return;
    }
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
        if (file instanceof import_obsidian7.TFolder && !this.filterQuery) {
          if (!getZone(this.data).expanded.includes(file.path)) this.toggleFolder(file.path, true);
          else if (((_a = this.visible[index + 1]) == null ? void 0 : _a.parent) === file) target = this.visible[index + 1];
        }
        break;
      case "ArrowLeft":
        if (file instanceof import_obsidian7.TFolder && !this.filterQuery && getZone(this.data).expanded.includes(file.path)) {
          this.toggleFolder(file.path, false);
        } else if (file.parent && this.rows.has(file.parent.path)) {
          target = file.parent;
        }
        break;
      case "Enter":
        if (event.altKey && !(event.ctrlKey || event.metaKey)) this.toggleSelection(file.path);
        else if (file instanceof import_obsidian7.TFile) void this.openFile(file, event.ctrlKey || event.metaKey ? event.altKey ? "split" : "tab" : false);
        else this.toggleFolder(file.path);
        break;
      case "F2":
        this.startRename(file);
        break;
      case "Delete":
      case "Backspace":
        if (this.selection.selectedPaths.size > 1 && this.selection.selectedPaths.has(file.path)) {
          openBatchDelete(this, [...this.selection.selectedPaths]);
        } else {
          void this.deleteFile(file);
        }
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
      if (event.shiftKey) this.selectRange(target.path, event.altKey || event.ctrlKey || event.metaKey);
      else this.selectOnly(target.path);
      this.focusRow(target.path);
    }
  }
  handleTypeAhead(char, currentIndex) {
    if (!this.visible.length) return;
    if (this.typeAheadTimer !== void 0) this.contentEl.win.clearTimeout(this.typeAheadTimer);
    this.typeAheadTimer = this.contentEl.win.setTimeout(() => {
      this.typeAhead = "";
    }, 800);
    const nextBuffer = this.typeAhead + char.toLocaleLowerCase();
    const start = this.typeAhead ? Math.max(0, currentIndex) : (currentIndex + 1) % this.visible.length;
    const match = (q) => {
      for (let offset = 0; offset < this.visible.length; offset++) {
        const item = this.visible[(start + offset) % this.visible.length];
        const name = (item instanceof import_obsidian7.TFile ? item.basename : item.name).toLocaleLowerCase();
        if (name.startsWith(q)) return item;
      }
      return void 0;
    };
    let found = match(nextBuffer);
    if (found) {
      this.typeAhead = nextBuffer;
    } else {
      this.typeAhead = char.toLocaleLowerCase();
      found = match(this.typeAhead);
    }
    if (found) {
      this.selectOnly(found.path);
      this.focusRow(found.path);
    }
  }
  showKeyboardMenu(file) {
    var _a, _b;
    const rect = (_a = this.rows.get(file.path)) == null ? void 0 : _a.getBoundingClientRect();
    if (!this.selection.selectedPaths.has(file.path)) this.selectOnly(file.path);
    if (rect) (_b = this.fileMenu(file)) == null ? void 0 : _b.showAtPosition({ x: rect.left + 24, y: rect.bottom });
  }
  async openFile(file, mode = false) {
    try {
      await this.app.workspace.getLeaf(mode).openFile(file);
    } catch (error) {
      this.reportError(error);
    }
  }
  async openSelected(paths2) {
    for (const path of paths2) {
      const file = this.app.vault.getAbstractFileByPath(path);
      if (file instanceof import_obsidian7.TFile) await this.openFile(file, "tab");
    }
  }
  extendFileMenu(menu, file) {
    this.plugin.extendFileMenu(menu, file);
  }
  fileMenu(file, context = "tree") {
    if (this.selection.selectedPaths.size > 1 && this.selection.selectedPaths.has(file.path)) {
      return buildMultiSelectionMenu(this, [...this.selection.selectedPaths]);
    }
    if (file instanceof import_obsidian7.TFolder) return buildFolderMenu(this, file, context);
    if (file instanceof import_obsidian7.TFile) return buildFileMenu(this, file);
    return null;
  }
  async duplicate(file) {
    try {
      const copy = await duplicateFile(this.app, file);
      this.selection.focusedPath = copy.path;
      this.renderTree();
      await this.openFile(copy, false);
    } catch (error) {
      this.reportError(error);
    }
  }
  setPinned(path, pinned) {
    return this.plugin.setPinned(path, pinned);
  }
  setPinMarker(path, marker) {
    this.plugin.setPinMarker(path, marker);
  }
  hideSubfolder(path) {
    this.plugin.hideSubfolder(path);
  }
  hiddenSubfolderCount(parentPath) {
    return this.plugin.hiddenSubfolderCount(parentPath);
  }
  restoreHiddenSubfolders(parentPath) {
    this.plugin.restoreHiddenSubfolders(parentPath);
  }
  togglePinNote(folderPath, notePath) {
    this.plugin.togglePinNote(folderPath, notePath);
  }
  setSortOrder(order, rootPath) {
    this.plugin.setSortOrder(order, rootPath);
  }
  setLayout(layout) {
    this.plugin.setLayout(layout);
  }
  setAutoReveal(enabled) {
    this.plugin.setAutoReveal(enabled);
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
  async deleteBatch(paths2) {
    await this.plugin.runBatch(async () => {
      for (const path of paths2) {
        if (this.deletingPaths.has(path)) continue;
        const file = this.app.vault.getAbstractFileByPath(path);
        if (!file) continue;
        this.deletingPaths.add(path);
        try {
          await this.app.fileManager.trashFile(file);
        } catch (error) {
          this.reportError(error);
        } finally {
          this.deletingPaths.delete(path);
        }
      }
    });
  }
  reportError(error) {
    new import_obsidian7.Notice(this.t("operationFailed") + ": " + (error instanceof Error ? error.message : String(error)));
  }
  async startCreate(folder, parentPath) {
    if (this.closed || this.editor.isBusy()) return;
    this.editor.cancel();
    if ((this.hidesParentFolders() || !containsPath(browsingPath(this.data), parentPath)) && this.data.activeFolderPath && directChild(this.data.activeFolderPath, parentPath)) {
      this.selectSubfolder(parentPath);
    }
    this.renderTree();
    const parent = !parentPath || parentPath === "/" ? this.app.vault.getRoot() : this.app.vault.getAbstractFileByPath(parentPath);
    if (!(parent instanceof import_obsidian7.TFolder)) {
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
      this.selection.focusedPath = created.path;
      this.renderTree();
      const row = this.rows.get(created.path);
      if (row) this.revealRow(row);
      this.plugin.persist();
      if (created instanceof import_obsidian7.TFile) {
        const leaf = this.app.workspace.getLeaf(false);
        this.openingPath = created.path;
        try {
          await leaf.openFile(created, { active: true, state: { mode: "source" }, eState: { rename: "all" } });
          if (id === this.creationId && this.app.workspace.getActiveFile() === created) {
            leaf.setEphemeralState({ rename: "all" });
          }
        } finally {
          this.openingPath = null;
        }
      } else {
        this.startRename(created);
      }
    } catch (error) {
      this.reportError(error);
    }
  }
  startRename(file) {
    this.creationId++;
    this.editor.startRename(file);
  }
};

// src/breadcrumbs.ts
var import_obsidian8 = require("obsidian");
function breadcrumbFolder(app, target) {
  const element = target;
  if (typeof (element == null ? void 0 : element.closest) !== "function") return null;
  const crumb = element.closest(".view-header-breadcrumb");
  const parent = crumb == null ? void 0 : crumb.parentElement;
  if (!crumb || !(parent == null ? void 0 : parent.classList.contains("view-header-title-parent")) || !parent.closest(".view-header")) return null;
  let result = null;
  app.workspace.iterateAllLeaves((leaf) => {
    const view = leaf.view;
    if (result || !(view instanceof import_obsidian8.FileView) || !view.containerEl.contains(crumb) || view.contentEl.contains(crumb)) return;
    const file = view.file;
    if (!(file instanceof import_obsidian8.TFile) || app.vault.getAbstractFileByPath(file.path) !== file || !file.parent || file.parent.isRoot()) return;
    const parts = file.parent.path.split("/");
    const crumbs = Array.from(parent.children).filter((el) => el.classList.contains("view-header-breadcrumb"));
    const index = crumbs.indexOf(crumb);
    if (index < 0 || crumbs.length !== parts.length || crumbs.some((el, i) => el.textContent !== parts[i])) return;
    const folder = app.vault.getAbstractFileByPath(parts.slice(0, index + 1).join("/"));
    if (folder instanceof import_obsidian8.TFolder) result = { folder, leaf };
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
var FolderPinPlugin = class extends import_obsidian9.Plugin {
  constructor() {
    super(...arguments);
    this.data = normalizeData(null);
    this.writeQueue = Promise.resolve();
    this.stopping = false;
    this.ownMenus = /* @__PURE__ */ new WeakSet();
    this.breadcrumbRequest = 0;
    this.activeBatches = 0;
    this.pendingRefresh = /* @__PURE__ */ new Set();
    this.vaultRevision = 0;
    this.t = (key) => translate(this.language, key);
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
    return resolveLanguage(this.data.language, (0, import_obsidian9.getLanguage)());
  }
  async onload() {
    const raw = await this.loadData();
    const hadSavedData = raw !== null && raw !== void 0;
    const savedVersion = hadSavedData && typeof raw === "object" && !Array.isArray(raw) ? raw.version : void 0;
    this.data = normalizeData(raw);
    this.registerView(VIEW_TYPE, (leaf) => new FolderPinView(leaf, this));
    this.registerHoverLinkSource(VIEW_TYPE, { display: this.t("title"), defaultMod: true });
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
    this.ribbon = this.addRibbonIcon("pin", this.t("title"), () => {
      void this.activateView();
    });
    this.addCommand({ id: "open-view", name: this.t("openView"), callback: () => {
      void this.activateView();
    } });
    this.addCommand({
      id: "reveal-active-file",
      name: this.t("reveal"),
      callback: () => {
        void this.activateView().then(() => this.views().forEach((view) => view.revealActive(true)));
      }
    });
    this.addCommand({
      id: "toggle-folder-layout",
      name: this.t("toggleLayout"),
      callback: () => {
        this.setLayout(this.data.layout === "vertical" ? "horizontal" : "vertical");
      }
    });
    this.addCommand({
      id: "pin-folder",
      name: this.t("pinFolder"),
      callback: () => {
        new PinFolderModal(
          this.app,
          this.data.pinnedFolders,
          this.t("choosePinFolder"),
          (folder) => {
            void this.setPinned(folder.path, true);
          }
        ).open();
      }
    });
    this.addCommand({
      id: "filter-folder",
      name: this.t("searchFolder"),
      callback: () => {
        void this.activateView().then(() => {
          var _a;
          return (_a = this.views()[0]) == null ? void 0 : _a.toggleFilter(true);
        });
      }
    });
    for (let index = 0; index < 9; index++) {
      this.addCommand({
        id: `switch-pin-${index + 1}`,
        name: `${this.t("switchPin")} ${index + 1}`,
        checkCallback: (checking) => {
          if (index >= this.data.pinnedFolders.length) return false;
          if (!checking) this.switchToPinIndex(index);
          return true;
        }
      });
    }
    this.addSettingTab(new FolderPinSettings(this.app, this));
    this.registerEvent(this.app.workspace.on("file-menu", (menu, file) => {
      if (this.ownMenus.has(menu) || !(file instanceof import_obsidian9.TFolder) || file.isRoot()) return;
      const pinned = this.data.pinnedFolders.includes(file.path);
      menu.addItem((item) => item.setTitle(this.t(pinned ? "unpin" : "pin")).setIcon(pinned ? "pin-off" : "pin").onClick(() => {
        void this.setPinned(file.path, !pinned);
      }));
    }));
    this.registerEvent(this.app.vault.on("create", (file) => {
      if (this.app.workspace.layoutReady === false) return;
      this.vaultRevision++;
      if (!this.activeBatches) this.scheduleRefresh(file);
    }));
    this.registerEvent(this.app.vault.on("delete", (file) => {
      this.vaultRevision++;
      if (!this.activeBatches) this.views().forEach((view) => view.captureScroll());
      removePath(this.data, file.path);
      this.persist();
      if (!this.activeBatches) this.refreshViews();
    }));
    this.registerEvent(this.app.vault.on("rename", (file, oldPath) => {
      this.vaultRevision++;
      if (!this.activeBatches) this.views().forEach((view) => view.captureScroll());
      remapData(this.data, oldPath, file.path);
      this.persist();
      if (!this.activeBatches) this.refreshViews();
    }));
    this.registerEvent(this.app.vault.on("modify", (file) => {
      if (!(file instanceof import_obsidian9.TFile)) return;
      const currentOrder = effectiveSortOrder(this.data, browsingPath(this.data));
      if (currentOrder.startsWith("mtime") && this.views().some((view) => view.needsRefresh(file))) {
        this.scheduleRefresh(file);
      }
    }));
    this.registerEvent(this.app.workspace.on("file-open", () => this.views().forEach((view) => view.activeFileChanged())));
    this.registerEvent(this.app.workspace.on("active-leaf-change", () => this.views().forEach((view) => view.activeFileChanged())));
    this.app.workspace.onLayoutReady(() => {
      if (this.stopping) return;
      const pruned = this.pruneStaleData();
      this.refreshViews();
      if (!hadSavedData && !this.views().length) void this.activateView(false);
      if (!hadSavedData || savedVersion !== 7 || pruned) this.persist();
    });
  }
  pruneStaleData() {
    const hasFolder = (path) => this.app.vault.getAbstractFileByPath(path) instanceof import_obsidian9.TFolder;
    const hasEntry = (path) => this.app.vault.getAbstractFileByPath(path) !== null;
    let changed = false;
    for (const path of [...this.data.pinnedFolders]) {
      if (!hasFolder(path)) {
        removePath(this.data, path);
        changed = true;
      }
    }
    if (this.data.browseFolderPath && !hasFolder(this.data.browseFolderPath)) {
      this.data.browseFolderPath = null;
      changed = true;
    }
    const nextHidden = this.data.hiddenSubfolderPaths.filter(hasFolder);
    if (nextHidden.length !== this.data.hiddenSubfolderPaths.length) {
      this.data.hiddenSubfolderPaths = nextHidden;
      changed = true;
    }
    const nextRecent = this.data.recentMoveFolders.filter((p) => p === "/" || hasFolder(p));
    if (nextRecent.length !== this.data.recentMoveFolders.length) {
      this.data.recentMoveFolders = nextRecent;
      changed = true;
    }
    for (const path of Object.keys(this.data.pinMarkers)) {
      if (!this.data.pinnedFolders.includes(path)) {
        delete this.data.pinMarkers[path];
        changed = true;
      }
    }
    for (const [key, order] of Object.entries(this.data.subfolderOrders)) {
      const parent = key.slice(1);
      if (!this.data.pinnedFolders.includes(parent)) {
        delete this.data.subfolderOrders[key];
        changed = true;
      } else {
        const valid = order.filter(hasFolder);
        if (valid.length !== order.length) {
          this.data.subfolderOrders[key] = valid;
          changed = true;
        }
      }
    }
    for (const key of Object.keys(this.data.folderSortOrders)) {
      const folder = key.slice(1);
      if (folder && !hasFolder(folder)) {
        delete this.data.folderSortOrders[key];
        changed = true;
      }
    }
    for (const [key, list] of Object.entries(this.data.pinnedNotes)) {
      const folder = key.slice(1);
      if (folder && !hasFolder(folder)) {
        delete this.data.pinnedNotes[key];
        changed = true;
      } else {
        const valid = list.filter((p) => this.app.vault.getAbstractFileByPath(p) instanceof import_obsidian9.TFile);
        if (valid.length !== list.length) {
          if (valid.length) this.data.pinnedNotes[key] = valid;
          else delete this.data.pinnedNotes[key];
          changed = true;
        }
      }
    }
    for (const [key, zone] of Object.entries(this.data.zones)) {
      const root = key.slice(1);
      if (root && !hasFolder(root)) {
        delete this.data.zones[key];
        changed = true;
      } else {
        const valid = zone.expanded.filter((p) => hasFolder(p) && hasEntry(p));
        if (valid.length !== zone.expanded.length) {
          zone.expanded = valid;
          changed = true;
        }
      }
    }
    return changed;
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
      new import_obsidian9.Notice(this.t("operationFailed") + ": " + (error instanceof Error ? error.message : String(error)));
    });
    return true;
  }
  async activateView(reveal = true) {
    var _a;
    let leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
    if (!leaf) {
      const created = (_a = this.app.workspace.getLeftLeaf(false)) != null ? _a : this.app.workspace.getLeftLeaf(true);
      if (!created) return;
      leaf = created;
      await leaf.setViewState({ type: VIEW_TYPE, active: reveal });
    }
    await leaf.loadIfDeferred();
    if (this.stopping) return;
    if (reveal) await this.app.workspace.revealLeaf(leaf);
  }
  switchToPinIndex(index) {
    const path = this.data.pinnedFolders[index];
    if (!path) return;
    this.views().forEach((view) => view.captureScroll());
    this.data.browseFolderPath = null;
    this.data.activeFolderPath = path;
    this.data.activeSubfolderPath = null;
    this.persist();
    this.refreshViews();
    void this.activateView();
  }
  async setPinned(path, pinned) {
    if (pinned && !(this.app.vault.getAbstractFileByPath(path) instanceof import_obsidian9.TFolder)) return;
    this.views().forEach((view) => view.captureScroll());
    if (pinned) {
      this.data.browseFolderPath = null;
      if (!this.data.pinnedFolders.includes(path)) this.data.pinnedFolders.push(path);
      this.data.activeFolderPath = path;
      this.data.activeSubfolderPath = null;
    } else if (!unpinFolder(this.data, path)) {
      return;
    }
    this.persist();
    this.refreshViews();
    if (pinned) await this.activateView();
  }
  setPinMarker(path, marker) {
    if (!this.data.pinnedFolders.includes(path)) return;
    if (!marker || !marker.color && !marker.icon) delete this.data.pinMarkers[path];
    else this.data.pinMarkers[path] = marker;
    this.persist();
    this.refreshViews();
  }
  hideSubfolder(path) {
    if (!this.data.hiddenSubfolderPaths.includes(path)) {
      this.data.hiddenSubfolderPaths.push(path);
    }
    if (this.data.activeSubfolderPath === path) {
      this.views().forEach((view) => view.captureScroll());
      this.data.activeSubfolderPath = null;
    }
    this.persist();
    this.refreshViews();
  }
  hiddenSubfolderCount(parentPath) {
    return this.data.hiddenSubfolderPaths.filter((path) => directChild(parentPath, path)).length;
  }
  restoreHiddenSubfolders(parentPath) {
    const before = this.data.hiddenSubfolderPaths.length;
    this.data.hiddenSubfolderPaths = this.data.hiddenSubfolderPaths.filter((path) => !directChild(parentPath, path));
    if (this.data.hiddenSubfolderPaths.length === before) return;
    this.persist();
    this.refreshViews();
  }
  setHiddenSubfolderNames(raw) {
    this.data.hiddenSubfolderNames = parseHiddenNames(raw);
    this.persist();
    this.refreshViews();
  }
  setShowCounts(enabled) {
    this.data.showCounts = enabled;
    this.persist();
    this.refreshViews();
  }
  async runBatch(fn) {
    if (this.activeBatches === 0) this.views().forEach((view) => view.captureScroll());
    this.activeBatches++;
    try {
      return await fn();
    } finally {
      if (--this.activeBatches === 0 && !this.stopping) this.refreshViews();
    }
  }
  refreshViews() {
    this.views().forEach((view) => view.sync());
  }
  setTheme(theme) {
    this.data.theme = theme;
    this.persist();
    this.views().forEach((view) => view.refreshTheme());
  }
  setLayout(layout) {
    this.views().forEach((view) => view.captureScroll());
    this.data.layout = layout;
    this.persist();
    this.views().forEach((view) => view.refreshLayout());
  }
  setSortOrder(order, rootPath) {
    if (rootPath !== null) {
      this.data.folderSortOrders[zoneKey(rootPath)] = order;
    } else {
      this.data.sortOrder = order;
      delete this.data.folderSortOrders[zoneKey(null)];
    }
    this.persist();
    this.views().forEach((view) => view.renderTree());
  }
  setShowSubfolderBar(enabled) {
    this.views().forEach((view) => view.captureScroll());
    this.data.showSubfolderBar = enabled;
    this.data.activeSubfolderPath = null;
    this.persist();
    this.refreshViews();
  }
  setShowParentFolders(enabled) {
    this.data.showParentFolders = enabled;
    this.persist();
    this.refreshViews();
  }
  setAutoReveal(enabled) {
    this.data.autoReveal = enabled;
    this.persist();
    if (enabled) this.views().forEach((view) => view.revealActive());
  }
  togglePinNote(folderPath, notePath) {
    var _a;
    const key = zoneKey(folderPath);
    const list = (_a = this.data.pinnedNotes[key]) != null ? _a : [];
    const index = list.indexOf(notePath);
    if (index >= 0) {
      list.splice(index, 1);
      if (!list.length) delete this.data.pinnedNotes[key];
      else this.data.pinnedNotes[key] = list;
    } else {
      this.data.pinnedNotes[key] = [...list, notePath];
    }
    this.persist();
    this.views().forEach((view) => view.renderTree());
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
      if (!this.stopping) {
        this.views().forEach((view) => {
          if (files.some((f) => view.needsRefresh(f))) view.sync();
        });
      }
    }, 100);
  }
  persistScroll() {
    if (this.stopping) return;
    if (this.scrollSaveTimer !== void 0) window.clearTimeout(this.scrollSaveTimer);
    this.scrollSaveTimer = window.setTimeout(() => {
      this.scrollSaveTimer = void 0;
      this.flushSave();
    }, 1e3);
  }
  // Serialize snapshots so a slow previous write cannot overwrite newer settings.
  flushSave() {
    if (this.saveTimer !== void 0) {
      window.clearTimeout(this.saveTimer);
      this.saveTimer = void 0;
    }
    if (this.scrollSaveTimer !== void 0) {
      window.clearTimeout(this.scrollSaveTimer);
      this.scrollSaveTimer = void 0;
    }
    const snapshot = JSON.parse(JSON.stringify(this.data));
    this.writeQueue = this.writeQueue.then(() => this.saveData(snapshot)).catch((error) => {
      console.error("[folder-pin-view] Settings save failed", error);
      new import_obsidian9.Notice(this.t("saveFailed"));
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
var FolderPinSettings = class extends import_obsidian9.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
    this.controls = {
      theme: {
        get: () => this.plugin.data.theme,
        set: (value) => this.plugin.setTheme(value === "linear" || value === "editorial" || value === "native" ? value : "tonal")
      },
      layout: {
        get: () => this.plugin.data.layout,
        set: (value) => this.plugin.setLayout(value === "vertical" ? "vertical" : "horizontal")
      },
      showSubfolderBar: {
        get: () => this.plugin.data.showSubfolderBar,
        set: (value) => {
          this.plugin.setShowSubfolderBar(value === true);
          this.refreshDomState();
        }
      },
      showParentFolders: {
        get: () => this.plugin.data.showParentFolders,
        set: (value) => this.plugin.setShowParentFolders(value === true)
      },
      showCounts: {
        get: () => this.plugin.data.showCounts,
        set: (value) => this.plugin.setShowCounts(value === true)
      },
      autoReveal: {
        get: () => this.plugin.data.autoReveal,
        set: (value) => this.plugin.setAutoReveal(value === true)
      },
      redirectBreadcrumbs: {
        get: () => this.plugin.data.redirectBreadcrumbs,
        set: (value) => {
          this.plugin.data.redirectBreadcrumbs = value === true;
          this.plugin.persist();
        }
      },
      hiddenSubfolderNames: {
        get: () => this.plugin.data.hiddenSubfolderNames.join(", "),
        set: (value) => this.plugin.setHiddenSubfolderNames(typeof value === "string" ? value : "")
      },
      language: {
        get: () => this.plugin.data.language,
        set: (value) => {
          this.plugin.data.language = value === "zh" || value === "en" ? value : "auto";
          this.plugin.refreshLanguage();
          this.update();
        }
      }
    };
  }
  getSettingDefinitions() {
    return [
      {
        type: "group",
        heading: this.plugin.t("groupAppearance"),
        items: [
          {
            name: this.plugin.t("theme"),
            desc: this.plugin.t("themeDesc"),
            control: {
              type: "dropdown",
              key: "theme",
              options: {
                tonal: this.plugin.t("themeTonal"),
                linear: this.plugin.t("themeLinear"),
                editorial: this.plugin.t("themeEditorial"),
                native: this.plugin.t("themeNative")
              }
            }
          },
          {
            name: this.plugin.t("layout"),
            desc: this.plugin.t("layoutDesc"),
            control: {
              type: "dropdown",
              key: "layout",
              options: {
                horizontal: this.plugin.t("horizontal"),
                vertical: this.plugin.t("vertical")
              }
            }
          },
          {
            name: this.plugin.t("showSubfolderBar"),
            desc: this.plugin.t("showSubfolderBarDesc"),
            control: { type: "toggle", key: "showSubfolderBar" }
          },
          {
            name: this.plugin.t("showParentFolders"),
            desc: this.plugin.t("showParentFoldersDesc"),
            visible: () => this.plugin.data.showSubfolderBar,
            control: { type: "toggle", key: "showParentFolders" }
          },
          {
            name: this.plugin.t("showCounts"),
            desc: this.plugin.t("showCountsDesc"),
            control: { type: "toggle", key: "showCounts" }
          }
        ]
      },
      {
        type: "group",
        heading: this.plugin.t("groupNavigation"),
        items: [
          {
            name: this.plugin.t("autoReveal"),
            desc: this.plugin.t("autoRevealDesc"),
            control: { type: "toggle", key: "autoReveal" }
          },
          {
            name: this.plugin.t("redirectBreadcrumbs"),
            desc: this.plugin.t("redirectBreadcrumbsDesc"),
            control: { type: "toggle", key: "redirectBreadcrumbs" }
          }
        ]
      },
      {
        type: "group",
        heading: this.plugin.t("groupGeneral"),
        items: [
          {
            name: this.plugin.t("hiddenSubfolderNames"),
            desc: this.plugin.t("hiddenSubfolderNamesDesc"),
            control: {
              type: "text",
              key: "hiddenSubfolderNames",
              placeholder: this.plugin.t("hiddenSubfolderNamesPlaceholder")
            }
          },
          {
            name: this.plugin.t("language"),
            desc: this.plugin.t("languageDesc"),
            control: {
              type: "dropdown",
              key: "language",
              options: {
                auto: this.plugin.t("followApp"),
                zh: "\u7B80\u4F53\u4E2D\u6587",
                en: "English"
              }
            }
          }
        ]
      }
    ];
  }
  getControlValue(key) {
    return key in this.controls ? this.controls[key].get() : void 0;
  }
  setControlValue(key, value) {
    if (key in this.controls) this.controls[key].set(value);
  }
};
