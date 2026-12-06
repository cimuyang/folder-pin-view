export const SORT_ORDERS = ['name-asc', 'name-desc', 'mtime-desc', 'mtime-asc', 'ctime-desc', 'ctime-asc'] as const;
export type SortOrder = typeof SORT_ORDERS[number];
export const THEMES = ['tonal', 'linear', 'editorial', 'native'] as const;
export type ThemeId = typeof THEMES[number];
export const MARKER_COLORS = ['slate', 'blue', 'teal', 'green', 'amber', 'coral', 'rose', 'violet'] as const;
export type MarkerColor = typeof MARKER_COLORS[number];
export const MARKER_ICONS = [
    'inbox', 'folder', 'book-open', 'briefcase', 'sparkles', 'flame', 'layers',
    'archive', 'compass', 'pen-tool', 'code-2', 'bookmark', 'lightbulb', 'calendar',
] as const;
export type MarkerIcon = typeof MARKER_ICONS[number];
export interface PinMarker { icon?: MarkerIcon; color?: MarkerColor }
export type Language = 'auto' | 'zh' | 'en';
export interface ZoneState { expanded: string[]; scrollTop: number }

export interface PluginData {
    version: 7;
    pinnedFolders: string[];
    activeFolderPath: string | null;
    activeSubfolderPath: string | null;
    showSubfolderBar: boolean;
    showParentFolders: boolean;
    showCounts: boolean;
    recentMoveFolders: string[];
    layout: 'horizontal' | 'vertical';
    theme: ThemeId;
    navigationHeight: number;
    subfolderOrders: Record<string, string[]>;
    folderSortOrders: Record<string, SortOrder>;
    pinnedNotes: Record<string, string[]>;
    pinMarkers: Record<string, PinMarker>;
    hiddenSubfolderPaths: string[];
    hiddenSubfolderNames: string[];
    sortOrder: SortOrder;
    language: Language;
    autoReveal: boolean;
    redirectBreadcrumbs: boolean;
    browseFolderPath: string | null;
    zones: Record<string, ZoneState>;
}

const record = (v: unknown): Record<string, unknown> =>
    v !== null && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {};
export const isValidPath = (p: unknown): p is string =>
    typeof p === 'string' && p.length > 0 && p !== '/' && !p.split('/').some(s => !s || s === '.' || s === '..');
const paths = (v: unknown): string[] => Array.isArray(v)
    ? [...new Set((v as unknown[]).filter(isValidPath))] : [];
export const zoneKey = (path: string | null): string => '@' + (path ?? '');
export const containsPath = (folder: string | null, path: string): boolean =>
    !folder || path === folder || path.startsWith(folder + '/');
export const normalizeNameKey = (name: string): string => name.normalize('NFC').toLocaleLowerCase();

const LEGACY_THEMES: Record<string, ThemeId> = {
    apple: 'tonal',
    glass: 'editorial',
};

function resolveTheme(raw: unknown): ThemeId {
    if (typeof raw !== 'string') return 'tonal';
    if (THEMES.includes(raw as ThemeId)) return raw as ThemeId;
    return LEGACY_THEMES[raw] ?? 'tonal';
}

export function parseHiddenNames(raw: string): string[] {
    const seen = new Set<string>();
    const result: string[] = [];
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

export function hiddenNameSet(data: PluginData): Set<string> {
    return new Set(data.hiddenSubfolderNames.map(normalizeNameKey));
}

export function isSubfolderHidden(data: PluginData, folderPath: string, nameKeys?: ReadonlySet<string>): boolean {
    if (data.hiddenSubfolderPaths.includes(folderPath)) return true;
    const base = folderPath.split('/').pop() ?? folderPath;
    const key = normalizeNameKey(base);
    return nameKeys ? nameKeys.has(key) : data.hiddenSubfolderNames.some(name => normalizeNameKey(name) === key);
}

export function normalizeData(raw: unknown): PluginData {
    const input = record(raw);
    const pins = paths(input.pinnedFolders);
    const browseFolder = isValidPath(input.browseFolderPath) ? input.browseFolderPath : null;
    const active = typeof input.activeFolderPath === 'string' && pins.includes(input.activeFolderPath)
        ? input.activeFolderPath : browseFolder && input.activeFolderPath === null ? null : pins[0] ?? null;
    const sortOrder = SORT_ORDERS.includes(input.sortOrder as SortOrder) ? input.sortOrder as SortOrder
        : input.sortOrder === 'desc' ? 'name-desc' : 'name-asc';
    const theme = resolveTheme(input.theme);
    const recent: string[] = [];
    const seenRecent = new Set<string>();
    if (Array.isArray(input.recentMoveFolders)) {
        for (const item of input.recentMoveFolders as unknown[]) {
            if ((item === '/' || isValidPath(item)) && !seenRecent.has(item)) {
                seenRecent.add(item);
                recent.push(item);
                if (recent.length >= 5) break;
            }
        }
    }
    const isV6Plus = typeof input.version === 'number' && input.version >= 6;
    const hiddenNames = Array.isArray(input.hiddenSubfolderNames)
        ? parseHiddenNames(input.hiddenSubfolderNames.filter((item): item is string => typeof item === 'string').join(','))
        : [];
    const data: PluginData = {
        version: 7,
        pinnedFolders: pins,
        activeFolderPath: active,
        activeSubfolderPath: null,
        showSubfolderBar: input.showSubfolderBar !== false,
        showParentFolders: isV6Plus ? input.showParentFolders === true : false,
        showCounts: input.showCounts === true,
        recentMoveFolders: recent,
        layout: input.layout === 'vertical' ? 'vertical' : 'horizontal',
        theme,
        navigationHeight: typeof input.navigationHeight === 'number' && Number.isFinite(input.navigationHeight)
            ? Math.max(20, Math.min(60, input.navigationHeight)) : 36,
        subfolderOrders: Object.create(null) as Record<string, string[]>,
        folderSortOrders: Object.create(null) as Record<string, SortOrder>,
        pinnedNotes: Object.create(null) as Record<string, string[]>,
        pinMarkers: Object.create(null) as Record<string, PinMarker>,
        hiddenSubfolderPaths: paths(input.hiddenSubfolderPaths),
        hiddenSubfolderNames: hiddenNames,
        sortOrder,
        language: input.language === 'zh' || input.language === 'en' ? input.language : 'auto',
        autoReveal: input.autoReveal === true,
        redirectBreadcrumbs: input.redirectBreadcrumbs !== false,
        browseFolderPath: browseFolder,
        zones: Object.create(null) as Record<string, ZoneState>,
    };
    const subfolder = isValidPath(input.activeSubfolderPath) ? input.activeSubfolderPath : null;
    if (data.showSubfolderBar && active && subfolder && directChild(active, subfolder) && !isSubfolderHidden(data, subfolder)) {
        data.activeSubfolderPath = subfolder;
    }
    for (const parent of pins) {
        data.subfolderOrders[zoneKey(parent)] = paths(record(input.subfolderOrders)[zoneKey(parent)]).filter(p => directChild(parent, p));
    }
    for (const [key, order] of Object.entries(record(input.folderSortOrders))) {
        if (!key.startsWith('@')) continue;
        const folder = key.slice(1) || null;
        if (folder && !isValidPath(folder)) continue;
        if (SORT_ORDERS.includes(order as SortOrder)) data.folderSortOrders[zoneKey(folder)] = order as SortOrder;
    }
    for (const [key, list] of Object.entries(record(input.pinnedNotes))) {
        if (!key.startsWith('@')) continue;
        const folder = key.slice(1) || null;
        if (folder && !isValidPath(folder)) continue;
        const valid = paths(list).filter(p => containsPath(folder, p) && p !== folder);
        if (valid.length) data.pinnedNotes[zoneKey(folder)] = valid;
    }
    for (const [path, rawMarker] of Object.entries(record(input.pinMarkers))) {
        if (!pins.includes(path)) continue;
        const m = record(rawMarker);
        const color = MARKER_COLORS.includes(m.color as MarkerColor) ? m.color as MarkerColor : undefined;
        const icon = MARKER_ICONS.includes(m.icon as MarkerIcon) ? m.icon as MarkerIcon : undefined;
        if (color || icon) {
            data.pinMarkers[path] = { ...(icon ? { icon } : {}), ...(color ? { color } : {}) };
        }
    }
    const savedRoots = Object.keys(record(input.zones)).filter(k => k.startsWith('@')).map(k => k.slice(1))
        .filter(p => isValidPath(p) && (pins.some(parent => containsPath(parent, p)) || !!browseFolder && containsPath(browseFolder, p)));
    for (const path of [null, ...new Set([...pins, ...(browseFolder ? [browseFolder] : []), ...savedRoots])]) {
        const saved = record(record(input.zones)[zoneKey(path)]);
        data.zones[zoneKey(path)] = {
            expanded: paths(saved.expanded ?? input.expandedFolders).filter(p => containsPath(path, p) && p !== path),
            scrollTop: typeof saved.scrollTop === 'number' && Number.isFinite(saved.scrollTop) ? Math.max(0, saved.scrollTop) : 0,
        };
    }
    return data;
}

export function browsingPath(data: PluginData): string | null {
    return data.browseFolderPath ?? (data.showSubfolderBar ? data.activeSubfolderPath ?? data.activeFolderPath : data.activeFolderPath);
}

export function effectiveSortOrder(data: PluginData, rootPath: string | null = browsingPath(data)): SortOrder {
    return data.folderSortOrders[zoneKey(rootPath)] ?? data.sortOrder;
}

export function directChild(parent: string, path: string): boolean {
    return path.startsWith(parent + '/') && !path.slice(parent.length + 1).includes('/');
}

export function getZone(data: PluginData, path = browsingPath(data)): ZoneState {
    return data.zones[zoneKey(path)] ?? (data.zones[zoneKey(path)] = { expanded: [], scrollTop: 0 });
}

export function unpinFolder(data: PluginData, path: string): boolean {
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
        data.activeFolderPath = data.pinnedFolders[Math.min(index, data.pinnedFolders.length - 1)] ?? null;
    }
    return true;
}

export function revealZone(pins: string[], current: string | null, file: string): string | null | undefined {
    if (current !== null && containsPath(current, file)) return current;
    if (!pins.length) return null;
    // Prefer the most specific pinned ancestor when switching regions.
    return pins.filter(p => containsPath(p, file)).sort((a, b) => b.length - a.length)[0];
}

export function ancestorPaths(file: string, root: string | null): string[] {
    const parents: string[] = [];
    let path = file.slice(0, file.lastIndexOf('/'));
    if (!file.includes('/')) return parents;
    while (path && path !== root && containsPath(root, path)) {
        parents.unshift(path);
        const index = path.lastIndexOf('/');
        if (index < 0) break;
        path = path.slice(0, index);
    }
    return parents;
}

export function remapData(data: PluginData, oldPath: string, newPath: string): void {
    const remap = (p: string) => containsPath(oldPath, p) ? newPath + p.slice(oldPath.length) : p;
    data.pinnedFolders = [...new Set(data.pinnedFolders.map(remap))];
    data.recentMoveFolders = [...new Set(data.recentMoveFolders.map(remap))];
    data.hiddenSubfolderPaths = [...new Set(data.hiddenSubfolderPaths.map(remap))];
    if (data.activeFolderPath) data.activeFolderPath = remap(data.activeFolderPath);
    if (data.activeSubfolderPath) data.activeSubfolderPath = remap(data.activeSubfolderPath);
    if (data.browseFolderPath) data.browseFolderPath = remap(data.browseFolderPath);
    const orders: Record<string, string[]> = Object.create(null) as Record<string, string[]>;
    for (const [key, order] of Object.entries(data.subfolderOrders)) {
        const parent = remap(key.slice(1));
        orders[zoneKey(parent)] = order.map(remap).filter(p => directChild(parent, p));
    }
    data.subfolderOrders = orders;
    const sortOrders: Record<string, SortOrder> = Object.create(null) as Record<string, SortOrder>;
    for (const [key, order] of Object.entries(data.folderSortOrders)) {
        const root = key.slice(1) ? remap(key.slice(1)) : null;
        sortOrders[zoneKey(root)] = order;
    }
    data.folderSortOrders = sortOrders;
    const pinnedNotes: Record<string, string[]> = Object.create(null) as Record<string, string[]>;
    for (const [key, list] of Object.entries(data.pinnedNotes)) {
        const root = key.slice(1) ? remap(key.slice(1)) : null;
        const next = [...new Set(list.map(remap).filter(p => containsPath(root, p) && p !== root))];
        if (next.length) pinnedNotes[zoneKey(root)] = next;
    }
    data.pinnedNotes = pinnedNotes;
    const pinMarkers: Record<string, PinMarker> = Object.create(null) as Record<string, PinMarker>;
    for (const [path, marker] of Object.entries(data.pinMarkers)) {
        const nextPath = remap(path);
        if (data.pinnedFolders.includes(nextPath)) pinMarkers[nextPath] = marker;
    }
    data.pinMarkers = pinMarkers;
    if (data.activeSubfolderPath && (!data.activeFolderPath || !directChild(data.activeFolderPath, data.activeSubfolderPath))) data.activeSubfolderPath = null;
    const zones: Record<string, ZoneState> = Object.create(null) as Record<string, ZoneState>;
    for (const [key, state] of Object.entries(data.zones)) {
        const root = remap(key.slice(1)) || null;
        zones[zoneKey(root)] = { ...state, expanded: state.expanded.map(remap).filter(p => containsPath(root, p) && p !== root) };
    }
    data.zones = zones;
}

export function removePath(data: PluginData, path: string): void {
    if (data.browseFolderPath && containsPath(path, data.browseFolderPath)) data.browseFolderPath = null;
    const oldIndex = data.pinnedFolders.indexOf(data.activeFolderPath ?? '');
    data.recentMoveFolders = data.recentMoveFolders.filter(p => !containsPath(path, p));
    data.pinnedFolders = data.pinnedFolders.filter(p => !containsPath(path, p));
    data.hiddenSubfolderPaths = data.hiddenSubfolderPaths.filter(p => !containsPath(path, p));
    for (const key of Object.keys(data.pinMarkers)) {
        if (containsPath(path, key)) delete data.pinMarkers[key];
    }
    if (data.activeFolderPath && containsPath(path, data.activeFolderPath))
        data.activeFolderPath = data.pinnedFolders[Math.min(oldIndex, data.pinnedFolders.length - 1)] ?? null;
    if (data.activeSubfolderPath && (containsPath(path, data.activeSubfolderPath) || !data.activeFolderPath || !directChild(data.activeFolderPath, data.activeSubfolderPath))) data.activeSubfolderPath = null;
    for (const [key, order] of Object.entries(data.subfolderOrders)) {
        if (containsPath(path, key.slice(1))) delete data.subfolderOrders[key];
        else data.subfolderOrders[key] = order.filter(p => !containsPath(path, p));
    }
    for (const key of Object.keys(data.folderSortOrders)) {
        const root = key.slice(1);
        if (root && containsPath(path, root)) delete data.folderSortOrders[key];
    }
    for (const [key, list] of Object.entries(data.pinnedNotes)) {
        const root = key.slice(1);
        if (root && containsPath(path, root)) delete data.pinnedNotes[key];
        else {
            const next = list.filter(p => !containsPath(path, p));
            if (next.length) data.pinnedNotes[key] = next;
            else delete data.pinnedNotes[key];
        }
    }
    for (const [key, zone] of Object.entries(data.zones)) {
        if (containsPath(path, key.slice(1))) delete data.zones[key];
        else zone.expanded = zone.expanded.filter(p => !containsPath(path, p));
    }
}

export interface SortEntry { name: string; folder: boolean; mtime?: number; ctime?: number }
const collatorCache = new Map<string, Intl.Collator>();
function getCollator(locale: string): Intl.Collator {
    let cached = collatorCache.get(locale);
    if (!cached) {
        cached = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' });
        collatorCache.set(locale, cached);
    }
    return cached;
}

export function comparator(order: SortOrder, locale: string): (a: SortEntry, b: SortEntry) => number {
    const collator = getCollator(locale);
    const nameCompare = (a: SortEntry, b: SortEntry) => collator.compare(a.name, b.name) || a.name.localeCompare(b.name);
    return (a, b) => {
        if (a.folder !== b.folder) return a.folder ? -1 : 1;
        if (a.folder || order.startsWith('name')) return nameCompare(a, b) * (order === 'name-desc' ? -1 : 1);
        const field = order.startsWith('mtime') ? 'mtime' : 'ctime';
        const diff = (a[field] ?? 0) - (b[field] ?? 0);
        return (order.endsWith('desc') ? -diff : diff) || nameCompare(a, b);
    };
}

/** Schwartzian transform avoids allocating sort keys O(N log N) times on large directories. */
export function sortByOrder<T>(
    items: readonly T[],
    order: SortOrder,
    locale: string,
    project: (item: T) => SortEntry,
): T[] {
    const compare = comparator(order, locale);
    return items
        .map(item => ({ item, entry: project(item) }))
        .sort((a, b) => compare(a.entry, b.entry))
        .map(wrapped => wrapped.item);
}

export function validName(name: string): boolean {
    return !!name && name === name.trim() && !/[<>:"/\\|?*]/.test(name)
        && ![...name].some(character => character.charCodeAt(0) < 32)
        && !/[. ]$/.test(name) && name !== '.' && name !== '..'
        && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name);
}

export function entryPath(parent: string, name: string, extension = ''): string {
    const suffix = extension && !name.toLowerCase().endsWith('.' + extension.toLowerCase()) ? '.' + extension : '';
    return (parent && parent !== '/' ? parent + '/' : '') + name + suffix;
}

// Pure geometry keeps the selected tab visible without centering/jumping unnecessarily.
export function revealScroll(scroll: number, viewport: number, start: number, width: number): number {
    if (viewport <= 0) return scroll;
    if (start < scroll) return Math.max(0, start);
    if (start + width > scroll + viewport) return Math.max(0, start + Math.min(width, viewport) - viewport);
    return scroll;
}
