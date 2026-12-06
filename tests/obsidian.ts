// Small public-API test double. Used only by the test/visual harness, never shipped.
export function installDom(win: Window & typeof globalThis): void {
    const proto = win.HTMLElement.prototype as any;
    const nodeProto = win.Node.prototype as any;
    proto.empty = function () { this.replaceChildren(); };
    proto.addClass = function (...names: string[]) { this.classList.add(...names); };
    proto.removeClass = function (...names: string[]) { this.classList.remove(...names); };
    proto.toggleClass = function (name: string, value: boolean) { this.classList.toggle(name, value); };
    proto.setText = function (text: string) { this.textContent = text; };
    nodeProto.createEl = function (tag: string, info: any = {}) {
        const doc = this.ownerDocument ?? this;
        const el = doc.createElement(tag);
        if (typeof info === 'string') info = { cls: info };
        if (info.cls) el.className = info.cls;
        if (info.text) el.textContent = info.text;
        if (info.type) el.type = info.type;
        if (info.value) el.value = info.value;
        for (const [key, value] of Object.entries(info.attr ?? {})) el.setAttribute(key, String(value));
        this.append(el);
        return el;
    };
    nodeProto.createDiv = function (info: any) { return this.createEl('div', info); };
    nodeProto.createSpan = function (info: any) { return this.createEl('span', info); };
    Object.defineProperty(proto, 'doc', { get() { return this.ownerDocument; }, configurable: true });
    Object.defineProperty(proto, 'win', { get() { return this.ownerDocument.defaultView; }, configurable: true });
}

export let appLanguage = 'zh';
export function getLanguage() { return appLanguage; }
export function setLanguage(value: string) { appLanguage = value; }

const icons: Record<string, string> = {
    'square-pen': '<path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7M16 3l5 5M10 14l1-5 8-8 4 4-8 8z"/>',
    'folder-plus': '<path d="M20 20H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2ZM12 10v7M8.5 13.5h7"/>',
    'arrow-up-narrow-wide': '<path d="m3 8 4-4 4 4M7 4v16M14 5h2M14 10h4M14 15h6M14 20h8"/>',
    'gallery-vertical': '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M3 2h18"/>',
    'chevrons-up-down': '<path d="m7 8 5-5 5 5M7 16l5 5 5-5"/>',
    'chevrons-down-up': '<path d="m7 3 5 5 5-5M7 21l5-5 5 5"/>',
    'chevron-right': '<path d="m9 5 7 7-7 7"/>',
    'search': '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    'ellipsis': '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
    'plus': '<path d="M12 5v14M5 12h14"/>',
    'x': '<path d="M18 6 6 18M6 6l12 12"/>',
    'arrow-left': '<path d="m12 19-7-7 7-7M19 12H5"/>',
    'arrow-up-right': '<path d="M7 17 17 7M7 7h10v10"/>',
    'pin': '<path d="M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
    'files': '<path d="M20 7h-3a2 2 0 0 1-2-2V2M9 18a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h7l4 4v10a2 2 0 0 1-2 2ZM3 7.6v12.8A1.6 1.6 0 0 0 4.6 22h9.8"/>',
    'folder-input': '<path d="M2 9V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-1M2 13h10M9 10l3 3-3 3"/>',
    'trash-2': '<path d="M3 6h18M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2M10 11v6M14 11v6"/>',
    'crosshair': '<circle cx="12" cy="12" r="10"/><line x1="22" y1="12" x2="18" y2="12"/><line x1="6" y1="12" x2="2" y2="12"/><line x1="12" y1="6" x2="12" y2="2"/><line x1="12" y1="22" x2="12" y2="18"/>',
    'sliders-horizontal': '<line x1="21" y1="4" x2="14" y2="4"/><line x1="10" y1="4" x2="3" y2="4"/><line x1="21" y1="12" x2="12" y2="12"/><line x1="8" y1="12" x2="3" y2="12"/><line x1="21" y1="20" x2="16" y2="20"/><line x1="12" y1="20" x2="3" y2="20"/>',
    'palette': '<circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/>',
    'inbox': '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
    'folder': '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
    'book-open': '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
    'briefcase': '<rect width="20" height="14" x="2" y="7" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
    'sparkles': '<path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/>',
    'flame': '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
    'layers': '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
    'archive': '<rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
    'compass': '<circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>',
    'pen-tool': '<path d="m12 19 7-7 3 3-7 7-3-3z"/><path d="m18 13-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="m2 2 7.586 7.586"/>',
    'code-2': '<path d="m18 16 4-4-4-4"/><path d="m6 8-4 4 4 4"/><path d="m14.5 4-5 16"/>',
    'bookmark': '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>',
    'lightbulb': '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
    'calendar': '<rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
};

export function setIcon(el: HTMLElement, icon: string): void {
    el.dataset.icon = icon;
    el.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">' + (icons[icon] ?? '') + '</svg>';
}

export function setTooltip(el: HTMLElement, label: string): void {
    el.setAttribute('aria-label', label);
    el.title = label;
}

export class Notice {
    static messages: string[] = [];
    constructor(message: string) { Notice.messages.push(message); }
}

export class Events {
    listeners = new Map<string, Set<(...args: any[]) => void>>();
    on(name: string, callback: (...args: any[]) => void) {
        if (!this.listeners.has(name)) this.listeners.set(name, new Set());
        this.listeners.get(name)!.add(callback);
        return { off: () => this.listeners.get(name)?.delete(callback) };
    }
    trigger(name: string, ...args: any[]) { this.listeners.get(name)?.forEach(fn => fn(...args)); }
}

export class TAbstractFile {
    parent: TFolder | null = null;
    constructor(public path: string) {}
    get name() { return this.path.split('/').pop() ?? ''; }
}

export class TFile extends TAbstractFile {
    stat = { mtime: 0, ctime: 0, size: 0 };
    get extension() { return this.name.includes('.') ? this.name.split('.').pop()! : ''; }
    get basename() { return this.extension ? this.name.slice(0, -(this.extension.length + 1)) : this.name; }
}

export class TFolder extends TAbstractFile {
    children: TAbstractFile[] = [];
    isRoot() { return this.path === '/'; }
}

export class ItemView {
    app: any; contentEl: HTMLElement; containerEl: HTMLElement;
    cleanup: (() => void)[] = [];
    constructor(public leaf: any) {
        this.app = leaf.app;
        const container = document.createElement('div');
        this.containerEl = container;
        container.className = 'workspace-leaf-content';
        container.dataset.type = 'folder-pin-view';
        this.contentEl = document.createElement('div');
        this.contentEl.className = 'view-content';
        container.append(this.contentEl);
        document.body.append(container);
    }
    register(callback: () => void) { this.cleanup.push(callback); }
    registerDomEvent(el: EventTarget, type: string, callback: EventListener, options?: any) {
        el.addEventListener(type, callback, options);
        this.cleanup.push(() => el.removeEventListener(type, callback, options));
    }
}

export class FileView extends ItemView { file: TFile | null = null; }

export class Plugin {
    saved: any = null; savedSnapshots: any[] = []; events: any[] = []; settings: any[] = []; hoverSources: any[] = [];
    constructor(public app: any, public manifest: any = {}) {}
    async loadData() { return this.saved; }
    async saveData(data: any) { this.saved = data; this.savedSnapshots.push(data); }
    registerView(type: string, factory: any) { this.app.workspace.factories.set(type, factory); }
    registerHoverLinkSource(id: string, info: any) { this.hoverSources.push({ id, info }); }
    registerEvent(ref: any) { this.events.push(ref); }
    addRibbonIcon(_icon: string, _title: string, _handler: any) { return document.createElement('button'); }
    addCommand(_command: any) {}
    addSettingTab(tab: any) { this.settings.push(tab); }
}

export class PluginSettingTab {
    containerEl = document.createElement('div');
    updates = 0;
    refreshes = 0;
    constructor(public app: any, public plugin: any) {}
    update() { this.updates++; }
    refreshDomState() { this.refreshes++; }
}

class MenuItem {
    title = ''; checked = false; action: () => any = () => {};
    section = ''; warning = false; icon = '';
    setSection(value: string) { this.section = value; return this; }
    setTitle(value: string) { this.title = value; return this; }
    setIcon(value: string) { this.icon = value; return this; }
    setWarning(value: boolean) { this.warning = value; return this; }
    setChecked(value: boolean) { this.checked = value; return this; }
    onClick(action: () => any) { this.action = action; return this; }
}

export class Menu {
    static last: Menu | null = null;
    items: MenuItem[] = []; separators = 0;
    addItem(callback: (item: MenuItem) => any) { const item = new MenuItem(); callback(item); this.items.push(item); return this; }
    addSeparator() { this.separators++; return this; }
    showAtMouseEvent(event: MouseEvent) { this.showAtPosition({ x: event.clientX, y: event.clientY }); }
    showAtPosition(pos: { x: number; y: number }) {
        Menu.last = this;
        document.querySelector('.mock-menu')?.remove();
        const el = document.createElement('div'); el.className = 'mock-menu';
        el.style.left = pos.x + 'px'; el.style.top = pos.y + 'px';
        this.items.forEach(item => {
            const button = document.createElement('button');
            button.textContent = item.title + (item.checked ? '  ✓' : '');
            button.addEventListener('click', () => { item.action(); el.remove(); });
            el.append(button);
        });
        document.body.append(el);
    }
}

export class WorkspaceLeaf {}

export class Modal {
    static last: Modal | null = null;
    titleEl = document.createElement('div');
    contentEl = document.createElement('div');
    isOpen = false;
    constructor(public app: any) {}
    open() { Modal.last = this; this.isOpen = true; this.onOpen(); }
    close() { this.isOpen = false; this.onClose(); if (Modal.last === this) Modal.last = null; }
    onOpen() {}
    onClose() {}
}

export class FuzzySuggestModal<T> {
    static last: FuzzySuggestModal<any> | null = null;
    placeholder = '';
    constructor(public app: any) {}
    setPlaceholder(value: string) { this.placeholder = value; }
    open() { FuzzySuggestModal.last = this; }
    close() { FuzzySuggestModal.last = null; }
}

export class App {}

export function createApp() {
    const root = new TFolder('/');
    const files = new Map<string, TAbstractFile>([['/', root]]);
    const contents = new Map<string, string | ArrayBuffer>();
    const shownInFolder: string[] = [];

    const vault = Object.assign(new Events(), {
        getRoot: () => root,
        getAllLoadedFiles: () => [...files.values()],
        getAllFolders: (includeRoot = false) => [...files.values()].filter((file): file is TFolder => file instanceof TFolder && (includeRoot || !file.isRoot())),
        getAbstractFileByPath: (path: string) => files.get(path) ?? null,
        createFolder: async (path: string) => add(path, true),
        create: async (path: string, content = '') => {
            const file = add(path, false);
            contents.set(path, content);
            return file;
        },
        read: async (file: TFile) => String(contents.get(file.path) ?? ''),
        createBinary: async (path: string, data: ArrayBuffer) => {
            const file = add(path, false);
            contents.set(path, data);
            return file;
        },
        readBinary: async (file: TFile) => {
            const val = contents.get(file.path);
            if (val instanceof ArrayBuffer) return val;
            return new TextEncoder().encode(String(val ?? '')).buffer;
        },
        copy: async (file: TFile, newPath: string) => {
            const copied = add(newPath, false);
            if (contents.has(file.path)) contents.set(newPath, contents.get(file.path)!);
            return copied;
        },
    });

    function add(path: string, folder = false): TAbstractFile {
        if (files.has(path)) throw new Error('Already exists');
        const parentPath = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '/';
        let parent = files.get(parentPath);
        if (!parent) parent = add(parentPath, true);
        if (!(parent instanceof TFolder)) throw new Error('Missing parent');
        const file = folder ? new TFolder(path) : new TFile(path);
        file.parent = parent;
        parent.children.push(file);
        files.set(path, file);
        vault.trigger('create', file);
        return file;
    }

    const workspace = Object.assign(new Events(), {
        containerEl: typeof document === 'undefined' ? null : document.body,
        factories: new Map<string, any>(), leaves: [] as any[], active: null as TFile | null,
        opened: [] as { file: TFile; mode: any; options: any }[],
        titleFocus: [] as any[], hoverLinks: [] as any[], layoutCallback: () => {},
        getActiveFile: () => workspace.active,
        getLeavesOfType: (type: string) => workspace.leaves.filter(leaf => leaf.type === type),
        iterateAllLeaves: (callback: (leaf: any) => void) => workspace.leaves.forEach(callback),
        onLayoutReady: (cb: () => void) => { workspace.layoutCallback = cb; },
        revealLeaf: async (_leaf: any) => {},
        getLeaf: (mode: any) => ({
            setEphemeralState: (state: any) => {
                workspace.titleFocus.push(state);
                document.querySelector<HTMLElement>('.mock-note-title')?.focus();
            },
            openFile: async (file: TFile, options?: any) => {
                workspace.active = file;
                workspace.opened.push({ file, mode, options });
                let editor = document.querySelector<HTMLTextAreaElement>('.mock-note-editor');
                if (!editor) { editor = document.createElement('textarea'); editor.className = 'mock-note-editor'; document.body.append(editor); }
                editor.focus();
                let title = document.querySelector<HTMLElement>('.mock-note-title');
                if (!title) { title = document.createElement('input'); title.className = 'mock-note-title'; document.body.append(title); }
                workspace.trigger('file-open', file);
            },
        }),
        getLeftLeaf: (_split: boolean) => {
            const leaf: any = {
                app, type: '', view: null, loadIfDeferred: async () => {},
                setViewState: async (state: any) => {
                    leaf.type = state.type;
                    leaf.view = workspace.factories.get(state.type)(leaf);
                    await leaf.view.onOpen();
                },
            };
            workspace.leaves.push(leaf);
            return leaf;
        },
        ensureSideLeaf: async (type: string, _side: string, options: any) => {
            if (!enabledCore.has('global-search') || type !== 'search') throw new Error('Search is unavailable');
            let leaf = workspace.leaves.find(leaf => leaf.type === type);
            if (!leaf) {
                const containerEl = document.createElement('div');
                containerEl.innerHTML = '<div class="search-row"><input type="search"></div>';
                document.body.append(containerEl);
                leaf = { type, view: { containerEl }, state: {}, getViewState() { return { type, state: this.state }; } };
                workspace.leaves.push(leaf);
            }
            leaf.state = options.state;
            leaf.view.containerEl.querySelector('input').value = options.state.query;
            return leaf;
        },
    });
    workspace.on('hover-link', (payload: any) => workspace.hoverLinks.push(payload));

    const manager = {
        allowDelete: true, renamed: [] as string[], trashed: [] as string[],
        promptForDeletion: async (file: TAbstractFile) => {
            if (!manager.allowDelete) return false;
            await manager.trashFile(file);
            return true;
        },
        trashFile: async (file: TAbstractFile) => {
            manager.trashed.push(file.path);
            for (const [path] of files) if (path === file.path || path.startsWith(file.path + '/')) files.delete(path);
            if (file.parent) file.parent.children = file.parent.children.filter(child => child !== file);
            vault.trigger('delete', file);
        },
        renameFile: async (file: TAbstractFile, path: string) => {
            const old = file.path;
            if (files.has(path)) throw new Error('Already exists');
            const parentPath = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '/';
            const parent = files.get(parentPath);
            if (!(parent instanceof TFolder)) throw new Error('Missing parent');
            if (file.parent !== parent) {
                if (file.parent) file.parent.children = file.parent.children.filter(child => child !== file);
                parent.children.push(file);
                file.parent = parent;
            }
            manager.renamed.push(path);
            for (const [key, child] of [...files]) if (key === old || key.startsWith(old + '/')) {
                files.delete(key);
                child.path = path + key.slice(old.length);
                files.set(child.path, child);
            }
            vault.trigger('rename', file, old);
        },
    };

    const enabledCore = new Set(['global-search', 'canvas', 'bases']);
    const dragManager = {
        draggable: null as any,
        dragFile: (_event: DragEvent, file: TFile) => ({ type: 'file', file }),
        dragFolder: (_event: DragEvent, file: TFolder) => ({ type: 'folder', file }),
        dragFiles: (_event: DragEvent, files: TAbstractFile[]) => ({ type: 'files', files }),
        onDragStart(event: DragEvent, payload: any) { this.draggable = payload; event.dataTransfer!.effectAllowed = 'all'; },
        onDragEnd() { this.draggable = null; },
    };

    workspace.on('file-menu', (menu: Menu, file: TAbstractFile, source: string) => {
        if (source !== 'file-explorer-context-menu') return;
        if (file instanceof TFolder) {
            for (const [id, title, extension] of [['canvas', '新建白板', 'canvas'], ['bases', '新建数据库', 'base']]) {
                if (enabledCore.has(id)) {
                    menu.addItem(item => item.setTitle(title).onClick(async () => {
                        const path = (file.isRoot() ? '' : file.path + '/') + '未命名.' + extension;
                        await workspace.getLeaf(false).openFile(add(path) as TFile, { eState: { rename: 'all' } });
                    }));
                }
            }
            if (enabledCore.has('file-explorer') && !file.isRoot()) {
                menu.addItem(item => item.setTitle('将文件夹移动到…').setIcon('folder-tree'));
            }
            if (enabledCore.has('global-search') && !file.isRoot()) {
                menu.addItem(item => item.setTitle('在文件夹中搜索').setIcon('search'));
            }
        } else if (enabledCore.has('file-explorer')) {
            menu.addItem(item => item.setTitle('将文件移动到…').setIcon('folder-tree'));
        }
    });

    workspace.on('files-menu', (menu: Menu, _files: TAbstractFile[], source: string) => {
        if (source !== 'file-explorer-context-menu' || !enabledCore.has('file-explorer')) return;
        menu.addItem(item => item.setTitle('将文件移动到…').setIcon('folder-tree'));
    });

    const openedTabs: string[] = [];
    const setting = {
        opened: false,
        open() { setting.opened = true; },
        openTabById(id: string) { openedTabs.push(id); },
    };

    const app = {
        vault,
        workspace,
        fileManager: manager,
        dragManager,
        shownInFolder,
        setting,
        openedTabs,
        showInFolder: (path: string) => shownInFolder.push(path),
        internalPlugins: { getEnabledPluginById: (id: string) => enabledCore.has(id) ? {} : null },
    };
    return { app, add, files, contents, enabledCore, shownInFolder, openedTabs };
}
