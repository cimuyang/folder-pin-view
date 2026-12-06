import { App, Menu, TAbstractFile, TFile, TFolder, Vault } from 'obsidian';
import { entryPath, normalizeNameKey } from './model';

// Core drag/search/settings internals are kept here; the rest of the view uses public APIs.
interface NativeDragManager {
    draggable: unknown;
    dragFile(event: DragEvent, file: TFile): unknown;
    dragFolder(event: DragEvent, folder: TFolder): unknown;
    dragFiles(event: DragEvent, files: TAbstractFile[]): unknown;
    onDragStart(event: DragEvent, payload: unknown): void;
    onDragEnd(): void;
    updateSource?(elements: HTMLElement[], className: string): void;
}

interface NativeApp {
    dragManager?: NativeDragManager;
    showInFolder?: (path: string) => void;
    internalPlugins?: { getEnabledPluginById(id: string): unknown };
    setting?: {
        open?: () => void;
        openTabById?: (id: string) => void;
    };
}

export const FILE_MENU_SOURCE = 'file-explorer-context-menu';

export function fileExplorerEnabled(app: App): boolean {
    const plugins = (app as App & NativeApp).internalPlugins;
    return !!plugins && typeof plugins.getEnabledPluginById === 'function' && !!plugins.getEnabledPluginById('file-explorer');
}

export function menuHasIcon(menu: Menu, icons: readonly string[]): boolean {
    const items = (menu as Menu & { items?: Array<{ icon?: string }> }).items;
    if (!Array.isArray(items)) return false;
    const normalizedTargets = new Set(icons.map(icon => icon.replace(/^lucide-/, '')));
    return items.some(item => {
        if (typeof item?.icon !== 'string' || !item.icon) return false;
        return normalizedTargets.has(item.icon.replace(/^lucide-/, ''));
    });
}

export function openPluginSettings(app: App, pluginId: string): boolean {
    const setting = (app as App & NativeApp).setting;
    if (!setting || typeof setting.open !== 'function') return false;
    try {
        setting.open();
        setting.openTabById?.(pluginId);
        return true;
    } catch {
        return false;
    }
}

export function revealNativeFolder(app: App, folder: TFolder): boolean {
    if (app.vault.getAbstractFileByPath(folder.path) !== folder) return false;
    const explorer = (app as App & NativeApp).internalPlugins?.getEnabledPluginById('file-explorer') as
        { revealInFolder?: (folder: TFolder) => void } | undefined;
    if (typeof explorer?.revealInFolder !== 'function') return false;
    try { explorer.revealInFolder(folder); return true; } catch { return false; }
}

export function canShowInSystemExplorer(app: App): boolean {
    return typeof (app as App & NativeApp).showInFolder === 'function';
}

export function showInSystemExplorer(app: App, path: string): boolean {
    const fn = (app as App & NativeApp).showInFolder;
    if (typeof fn !== 'function') return false;
    try { fn.call(app, path); return true; } catch { return false; }
}

export function triggerHoverPreview(
    app: App,
    event: MouseEvent,
    source: string,
    hoverParent: unknown,
    targetEl: HTMLElement,
    file: TFile,
): void {
    app.workspace.trigger('hover-link', {
        event,
        source,
        hoverParent,
        targetEl,
        linktext: file.path,
        sourcePath: '',
    });
}

// Only accept actual, still-present vault objects; text/plain and OS file drops
// must never become vault moves. Also supports dragging from another FPV pane.
export function nativeDragPaths(app: App): string[] | null {
    const payload = (app as App & NativeApp).dragManager?.draggable as
        { type?: string; file?: unknown; files?: unknown } | null | undefined;
    if (!payload) return null;
    const files = payload.type === 'files' && Array.isArray(payload.files) ? payload.files
        : payload.type === 'file' || payload.type === 'folder' ? [payload.file] : [];
    if (!files.length || !files.every((file): file is TAbstractFile =>
        (file instanceof TFile || file instanceof TFolder) && !((file instanceof TFolder) && file.isRoot())
        && app.vault.getAbstractFileByPath(file.path) === file)) return null;
    return [...new Set(files.map(file => file.path))];
}

export function startNativeDrag(app: App, event: DragEvent, files: TAbstractFile[], elements: HTMLElement[]): (() => void) | null {
    const manager = (app as App & NativeApp).dragManager;
    if (!event.dataTransfer || !files.length || !manager || typeof manager.onDragStart !== 'function'
        || typeof manager.onDragEnd !== 'function' || typeof manager.dragFiles !== 'function'
        || typeof manager.dragFile !== 'function' || typeof manager.dragFolder !== 'function') return null;
    const first = files[0];
    const payload = files.length > 1 ? manager.dragFiles(event, files)
        : first instanceof TFile ? manager.dragFile(event, first)
        : first instanceof TFolder ? manager.dragFolder(event, first) : null;
    if (!payload) return null;
    try {
        manager.updateSource?.(elements, 'is-being-dragged');
        manager.onDragStart(event, payload);
    } catch (error) {
        if (manager.draggable === payload) manager.onDragEnd();
        throw error;
    }
    return () => { if (manager.draggable === payload) manager.onDragEnd(); };
}

export function searchAvailable(app: App): boolean {
    const plugins = (app as App & NativeApp).internalPlugins;
    return !!plugins && typeof plugins.getEnabledPluginById === 'function' && !!plugins.getEnabledPluginById('global-search');
}

export function folderSearchQuery(path: string): string {
    // Anchor to the vault-relative path and include the slash: A must not match AB or Other/A.
    const escaped = path.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
    return `path:/^${escaped}\\// ()`;
}

export async function openFolderSearch(app: App, path: string, queryTerm = ''): Promise<void> {
    const escaped = path.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
    const query = queryTerm.trim() ? `path:/^${escaped}\\// ${queryTerm.trim()}` : folderSearchQuery(path);
    const leaf = await app.workspace.ensureSideLeaf('search', 'left', { active: true, reveal: true, state: { query } });
    // Keep OR terms inside the group while retaining the native search UI and syntax.
    const input = leaf.view.containerEl.querySelector<HTMLInputElement>('.search-row input');
    if (input && input.value === query) {
        input.focus();
        if (!queryTerm.trim()) input.setSelectionRange(query.length - 1, query.length - 1);
    }
}

function uniqueDestPath(vault: Vault, folder: TFolder, base: string, ext: string, startIndex = 0): string {
    const existing = new Set(folder.children.map(child => normalizeNameKey(child.name)));
    for (let suffix = startIndex; ; suffix++) {
        const candidateName = suffix ? `${base} ${suffix}` : base;
        const fullName = ext ? `${candidateName}.${ext}` : candidateName;
        const path = entryPath(folder.isRoot() ? '' : folder.path, candidateName, ext);
        if (!existing.has(normalizeNameKey(fullName)) && !vault.getAbstractFileByPath(path)) return path;
    }
}

export async function duplicateFile(app: App, file: TFile): Promise<TFile> {
    const parent = file.parent ?? app.vault.getRoot();
    const dest = uniqueDestPath(app.vault, parent, file.basename, file.extension, 1);
    const vault = app.vault as Vault & {
        copy?: (f: TFile, newPath: string) => Promise<TFile>;
        readBinary?: (f: TFile) => Promise<ArrayBuffer>;
        createBinary?: (p: string, d: ArrayBuffer) => Promise<TFile>;
    };
    if (typeof vault.copy === 'function') {
        return vault.copy(file, dest);
    }
    if (typeof vault.readBinary === 'function' && typeof vault.createBinary === 'function') {
        const content = await vault.readBinary(file);
        return vault.createBinary(dest, content);
    }
    const text = typeof app.vault.read === 'function' ? await app.vault.read(file) : '';
    return app.vault.create(dest, text);
}

export async function importExternalFiles(app: App, folder: TFolder, fileList: FileList | File[]): Promise<TFile[]> {
    const created: TFile[] = [];
    const vault = app.vault as Vault & {
        createBinary?: (p: string, d: ArrayBuffer) => Promise<TFile>;
    };
    for (const external of Array.from(fileList)) {
        const dot = external.name.lastIndexOf('.');
        const base = dot > 0 ? external.name.slice(0, dot) : external.name || 'Untitled';
        const ext = dot > 0 ? external.name.slice(dot + 1) : '';
        const dest = uniqueDestPath(app.vault, folder, base, ext, 0);
        if (typeof vault.createBinary === 'function' && typeof external.arrayBuffer === 'function') {
            const buffer = await external.arrayBuffer();
            created.push(await vault.createBinary(dest, buffer));
        } else {
            const text = typeof external.text === 'function' ? await external.text() : '';
            created.push(await app.vault.create(dest, text));
        }
    }
    return created;
}

export async function copyText(text: string): Promise<void> {
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
    }
}
