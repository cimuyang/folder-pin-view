import { App, getLanguage, Menu, Notice, Plugin, PluginSettingTab, TAbstractFile, TFile, TFolder, WorkspaceLeaf } from 'obsidian';
import type { SettingDefinitionItem } from 'obsidian';
import {
    browsingPath, directChild, effectiveSortOrder, normalizeData, parseHiddenNames, PinMarker, PluginData,
    remapData, removePath, SortOrder, ThemeId, unpinFolder, zoneKey,
} from './model';
import { resolveLanguage, TextKey, translate } from './i18n';
import { FolderPinView, VIEW_TYPE } from './view';
import { FILE_MENU_SOURCE, revealNativeFolder } from './native';
import { BreadcrumbNavigation } from './breadcrumbs';
import { PinFolderModal } from './modals';

export default class FolderPinPlugin extends Plugin {
    data: PluginData = normalizeData(null);
    private saveTimer: number | undefined;
    private scrollSaveTimer: number | undefined;
    private refreshTimer: number | undefined;
    private writeQueue: Promise<void> = Promise.resolve();
    private stopping = false;
    private ribbon: HTMLElement | undefined;
    private ownMenus = new WeakSet<Menu>();
    private breadcrumbs: BreadcrumbNavigation | undefined;
    private breadcrumbRequest = 0;
    private breadcrumbOpening: Promise<void> | undefined;
    private activeBatches = 0;
    private pendingRefresh = new Set<TAbstractFile>();
    vaultRevision = 0;

    get language(): 'zh' | 'en' { return resolveLanguage(this.data.language, getLanguage()); }
    t = (key: TextKey | SortOrder): string => translate(this.language, key);

    async onload(): Promise<void> {
        const raw: unknown = await this.loadData();
        const hadSavedData = raw !== null && raw !== undefined;
        const savedVersion = hadSavedData && typeof raw === 'object' && !Array.isArray(raw)
            ? (raw as Record<string, unknown>).version : undefined;
        this.data = normalizeData(raw);
        this.registerView(VIEW_TYPE, leaf => new FolderPinView(leaf, this));
        this.registerHoverLinkSource(VIEW_TYPE, { display: this.t('title'), defaultMod: true });

        this.breadcrumbs = new BreadcrumbNavigation(
            this.app,
            () => !this.stopping && this.data.redirectBreadcrumbs,
            (folder, leaf) => this.navigateBreadcrumb(folder, leaf),
        );
        this.breadcrumbs.watch(this.app.workspace.containerEl.ownerDocument);
        this.app.workspace.iterateAllLeaves(leaf => this.breadcrumbs?.watch(leaf.view.containerEl.ownerDocument));
        this.registerEvent(this.app.workspace.on('window-open', (_win, window) => this.breadcrumbs?.watch(window.document)));
        this.registerEvent(this.app.workspace.on('window-close', (_win, window) => this.breadcrumbs?.unwatch(window.document)));

        this.ribbon = this.addRibbonIcon('pin', this.t('title'), () => { void this.activateView(); });
        this.addCommand({ id: 'open-view', name: this.t('openView'), callback: () => { void this.activateView(); } });
        this.addCommand({
            id: 'reveal-active-file',
            name: this.t('reveal'),
            callback: () => { void this.activateView().then(() => this.views().forEach(view => view.revealActive(true))); },
        });
        this.addCommand({
            id: 'toggle-folder-layout',
            name: this.t('toggleLayout'),
            callback: () => { this.setLayout(this.data.layout === 'vertical' ? 'horizontal' : 'vertical'); },
        });
        this.addCommand({
            id: 'pin-folder',
            name: this.t('pinFolder'),
            callback: () => {
                new PinFolderModal(
                    this.app,
                    this.data.pinnedFolders,
                    this.t('choosePinFolder'),
                    folder => { void this.setPinned(folder.path, true); },
                ).open();
            },
        });
        this.addCommand({
            id: 'filter-folder',
            name: this.t('searchFolder'),
            callback: () => { void this.activateView().then(() => this.views()[0]?.toggleFilter(true)); },
        });
        for (let index = 0; index < 9; index++) {
            this.addCommand({
                id: `switch-pin-${index + 1}`,
                name: `${this.t('switchPin')} ${index + 1}`,
                checkCallback: checking => {
                    if (index >= this.data.pinnedFolders.length) return false;
                    if (!checking) this.switchToPinIndex(index);
                    return true;
                },
            });
        }

        this.addSettingTab(new FolderPinSettings(this.app, this));

        this.registerEvent(this.app.workspace.on('file-menu', (menu, file) => {
            if (this.ownMenus.has(menu) || !(file instanceof TFolder) || file.isRoot()) return;
            const pinned = this.data.pinnedFolders.includes(file.path);
            menu.addItem(item => item
                .setTitle(this.t(pinned ? 'unpin' : 'pin'))
                .setIcon(pinned ? 'pin-off' : 'pin')
                .onClick(() => { void this.setPinned(file.path, !pinned); }));
        }));

        this.registerEvent(this.app.vault.on('create', file => {
            if ((this.app.workspace as { layoutReady?: boolean }).layoutReady === false) return;
            this.vaultRevision++;
            if (!this.activeBatches) this.scheduleRefresh(file);
        }));
        this.registerEvent(this.app.vault.on('delete', file => {
            this.vaultRevision++;
            if (!this.activeBatches) this.views().forEach(view => view.captureScroll());
            removePath(this.data, file.path);
            this.persist();
            if (!this.activeBatches) this.refreshViews();
        }));
        this.registerEvent(this.app.vault.on('rename', (file, oldPath) => {
            this.vaultRevision++;
            if (!this.activeBatches) this.views().forEach(view => view.captureScroll());
            remapData(this.data, oldPath, file.path);
            this.persist();
            if (!this.activeBatches) this.refreshViews();
        }));
        this.registerEvent(this.app.vault.on('modify', file => {
            if (!(file instanceof TFile)) return;
            const currentOrder = effectiveSortOrder(this.data, browsingPath(this.data));
            if (currentOrder.startsWith('mtime') && this.views().some(view => view.needsRefresh(file))) {
                this.scheduleRefresh(file);
            }
        }));
        this.registerEvent(this.app.workspace.on('file-open', () => this.views().forEach(view => view.activeFileChanged())));
        this.registerEvent(this.app.workspace.on('active-leaf-change', () => this.views().forEach(view => view.activeFileChanged())));

        this.app.workspace.onLayoutReady(() => {
            if (this.stopping) return;
            const pruned = this.pruneStaleData();
            this.refreshViews();
            if (!hadSavedData && !this.views().length) void this.activateView(false);
            if (!hadSavedData || savedVersion !== 7 || pruned) this.persist();
        });
    }

    private pruneStaleData(): boolean {
        const hasFolder = (path: string) => this.app.vault.getAbstractFileByPath(path) instanceof TFolder;
        const hasEntry = (path: string) => this.app.vault.getAbstractFileByPath(path) !== null;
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
        const nextRecent = this.data.recentMoveFolders.filter(p => p === '/' || hasFolder(p));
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
                const valid = list.filter(p => this.app.vault.getAbstractFileByPath(p) instanceof TFile);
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
                const valid = zone.expanded.filter(p => hasFolder(p) && hasEntry(p));
                if (valid.length !== zone.expanded.length) {
                    zone.expanded = valid;
                    changed = true;
                }
            }
        }
        return changed;
    }

    extendFileMenu(menu: Menu, file: TAbstractFile): void {
        this.ownMenus.add(menu);
        this.app.workspace.trigger('file-menu', menu, file, FILE_MENU_SOURCE);
    }

    views(): FolderPinView[] {
        return this.app.workspace.getLeavesOfType(VIEW_TYPE)
            .map(leaf => leaf.view)
            .filter((view): view is FolderPinView => view instanceof FolderPinView);
    }

    private navigateBreadcrumb(folder: TFolder, source: WorkspaceLeaf): boolean {
        const views = this.views();
        const existing = this.breadcrumbOpening ? undefined
            : views.find(view => view.contentEl.ownerDocument === source.view.containerEl.ownerDocument) ?? views[0];
        if (!this.breadcrumbOpening && views.some(view => !view.canBrowseFolder())) return false;
        const request = ++this.breadcrumbRequest;
        const navigate = async () => {
            if (!existing) {
                if (!this.breadcrumbOpening) this.breadcrumbOpening = this.activateView(false).finally(() => { this.breadcrumbOpening = undefined; });
                await this.breadcrumbOpening;
            }
            if (request !== this.breadcrumbRequest || this.stopping) return;
            if (!this.data.redirectBreadcrumbs) { revealNativeFolder(this.app, folder); return; }
            const view = existing ?? this.views()[0];
            if (!view || !view.browseFolder(folder)) throw new Error(this.t('missing'));
            await this.app.workspace.revealLeaf(view.leaf);
        };
        void navigate().catch(error => {
            if (request !== this.breadcrumbRequest || this.stopping) return;
            revealNativeFolder(this.app, folder);
            new Notice(this.t('operationFailed') + ': ' + (error instanceof Error ? error.message : String(error)));
        });
        return true;
    }

    async activateView(reveal = true): Promise<void> {
        let leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
        if (!leaf) {
            const created = this.app.workspace.getLeftLeaf(false) ?? this.app.workspace.getLeftLeaf(true);
            if (!created) return;
            leaf = created;
            await leaf.setViewState({ type: VIEW_TYPE, active: reveal });
        }
        await leaf.loadIfDeferred();
        if (this.stopping) return;
        if (reveal) await this.app.workspace.revealLeaf(leaf);
    }

    switchToPinIndex(index: number): void {
        const path = this.data.pinnedFolders[index];
        if (!path) return;
        this.views().forEach(view => view.captureScroll());
        this.data.browseFolderPath = null;
        this.data.activeFolderPath = path;
        this.data.activeSubfolderPath = null;
        this.persist();
        this.refreshViews();
        void this.activateView();
    }

    async setPinned(path: string, pinned: boolean): Promise<void> {
        if (pinned && !(this.app.vault.getAbstractFileByPath(path) instanceof TFolder)) return;
        this.views().forEach(view => view.captureScroll());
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

    setPinMarker(path: string, marker: PinMarker | null): void {
        if (!this.data.pinnedFolders.includes(path)) return;
        if (!marker || (!marker.color && !marker.icon)) delete this.data.pinMarkers[path];
        else this.data.pinMarkers[path] = marker;
        this.persist();
        this.refreshViews();
    }

    hideSubfolder(path: string): void {
        if (!this.data.hiddenSubfolderPaths.includes(path)) {
            this.data.hiddenSubfolderPaths.push(path);
        }
        if (this.data.activeSubfolderPath === path) {
            this.views().forEach(view => view.captureScroll());
            this.data.activeSubfolderPath = null;
        }
        this.persist();
        this.refreshViews();
    }

    hiddenSubfolderCount(parentPath: string): number {
        return this.data.hiddenSubfolderPaths.filter(path => directChild(parentPath, path)).length;
    }

    restoreHiddenSubfolders(parentPath: string): void {
        const before = this.data.hiddenSubfolderPaths.length;
        this.data.hiddenSubfolderPaths = this.data.hiddenSubfolderPaths.filter(path => !directChild(parentPath, path));
        if (this.data.hiddenSubfolderPaths.length === before) return;
        this.persist();
        this.refreshViews();
    }

    setHiddenSubfolderNames(raw: string): void {
        this.data.hiddenSubfolderNames = parseHiddenNames(raw);
        this.persist();
        this.refreshViews();
    }

    setShowCounts(enabled: boolean): void {
        this.data.showCounts = enabled;
        this.persist();
        this.refreshViews();
    }

    async runBatch<T>(fn: () => Promise<T>): Promise<T> {
        if (this.activeBatches === 0) this.views().forEach(view => view.captureScroll());
        this.activeBatches++;
        try {
            return await fn();
        } finally {
            if (--this.activeBatches === 0 && !this.stopping) this.refreshViews();
        }
    }

    refreshViews(): void { this.views().forEach(view => view.sync()); }

    setTheme(theme: ThemeId): void {
        this.data.theme = theme;
        this.persist();
        this.views().forEach(view => view.refreshTheme());
    }

    setLayout(layout: PluginData['layout']): void {
        this.views().forEach(view => view.captureScroll());
        this.data.layout = layout;
        this.persist();
        this.views().forEach(view => view.refreshLayout());
    }

    setSortOrder(order: SortOrder, rootPath: string | null): void {
        if (rootPath !== null) {
            this.data.folderSortOrders[zoneKey(rootPath)] = order;
        } else {
            this.data.sortOrder = order;
            delete this.data.folderSortOrders[zoneKey(null)];
        }
        this.persist();
        this.views().forEach(view => view.renderTree());
    }

    setShowSubfolderBar(enabled: boolean): void {
        this.views().forEach(view => view.captureScroll());
        this.data.showSubfolderBar = enabled;
        this.data.activeSubfolderPath = null;
        this.persist();
        this.refreshViews();
    }

    setShowParentFolders(enabled: boolean): void {
        this.data.showParentFolders = enabled;
        this.persist();
        this.refreshViews();
    }

    setAutoReveal(enabled: boolean): void {
        this.data.autoReveal = enabled;
        this.persist();
        if (enabled) this.views().forEach(view => view.revealActive());
    }

    togglePinNote(folderPath: string | null, notePath: string): void {
        const key = zoneKey(folderPath);
        const list = this.data.pinnedNotes[key] ?? [];
        const index = list.indexOf(notePath);
        if (index >= 0) {
            list.splice(index, 1);
            if (!list.length) delete this.data.pinnedNotes[key];
            else this.data.pinnedNotes[key] = list;
        } else {
            this.data.pinnedNotes[key] = [...list, notePath];
        }
        this.persist();
        this.views().forEach(view => view.renderTree());
    }

    refreshLanguage(): void {
        this.ribbon?.setAttribute('aria-label', this.t('title'));
        this.views().forEach(view => view.localize());
        this.persist();
    }

    recordMoveDestination(path: string): void {
        this.data.recentMoveFolders = [path, ...this.data.recentMoveFolders.filter(item => item !== path)].slice(0, 5);
        this.persist();
    }

    private scheduleRefresh(file: TAbstractFile): void {
        this.pendingRefresh.add(file);
        if (this.refreshTimer !== undefined) window.clearTimeout(this.refreshTimer);
        this.refreshTimer = window.setTimeout(() => {
            this.refreshTimer = undefined;
            const files = [...this.pendingRefresh];
            this.pendingRefresh.clear();
            if (!this.stopping) {
                this.views().forEach(view => {
                    if (files.some(f => view.needsRefresh(f))) view.sync();
                });
            }
        }, 100);
    }

    persist = (): void => {
        if (this.stopping) return;
        if (this.saveTimer !== undefined) window.clearTimeout(this.saveTimer);
        this.saveTimer = window.setTimeout(() => { this.saveTimer = undefined; this.flushSave(); }, 200);
    };

    persistScroll(): void {
        if (this.stopping) return;
        if (this.scrollSaveTimer !== undefined) window.clearTimeout(this.scrollSaveTimer);
        this.scrollSaveTimer = window.setTimeout(() => { this.scrollSaveTimer = undefined; this.flushSave(); }, 1000);
    }

    // Serialize snapshots so a slow previous write cannot overwrite newer settings.
    flushSave(): void {
        if (this.saveTimer !== undefined) { window.clearTimeout(this.saveTimer); this.saveTimer = undefined; }
        if (this.scrollSaveTimer !== undefined) { window.clearTimeout(this.scrollSaveTimer); this.scrollSaveTimer = undefined; }
        const snapshot = JSON.parse(JSON.stringify(this.data)) as PluginData;
        this.writeQueue = this.writeQueue.then(() => this.saveData(snapshot)).catch(error => {
            console.error('[folder-pin-view] Settings save failed', error);
            new Notice(this.t('saveFailed'));
        });
    }

    onunload(): void {
        this.stopping = true;
        this.breadcrumbRequest++;
        this.breadcrumbs?.dispose();
        if (this.refreshTimer !== undefined) window.clearTimeout(this.refreshTimer);
        this.views().forEach(view => view.captureScroll());
        this.flushSave();
    }
}

type SettingKey =
    | 'theme' | 'layout' | 'showSubfolderBar' | 'showParentFolders' | 'showCounts'
    | 'autoReveal' | 'redirectBreadcrumbs' | 'hiddenSubfolderNames' | 'language';

class FolderPinSettings extends PluginSettingTab {
    private readonly controls: Record<SettingKey, { get: () => unknown; set: (value: unknown) => void }>;

    constructor(app: App, private plugin: FolderPinPlugin) {
        super(app, plugin);
        this.controls = {
            theme: {
                get: () => this.plugin.data.theme,
                set: value => this.plugin.setTheme(value === 'linear' || value === 'editorial' || value === 'native' ? value : 'tonal'),
            },
            layout: {
                get: () => this.plugin.data.layout,
                set: value => this.plugin.setLayout(value === 'vertical' ? 'vertical' : 'horizontal'),
            },
            showSubfolderBar: {
                get: () => this.plugin.data.showSubfolderBar,
                set: value => { this.plugin.setShowSubfolderBar(value === true); this.refreshDomState(); },
            },
            showParentFolders: {
                get: () => this.plugin.data.showParentFolders,
                set: value => this.plugin.setShowParentFolders(value === true),
            },
            showCounts: {
                get: () => this.plugin.data.showCounts,
                set: value => this.plugin.setShowCounts(value === true),
            },
            autoReveal: {
                get: () => this.plugin.data.autoReveal,
                set: value => this.plugin.setAutoReveal(value === true),
            },
            redirectBreadcrumbs: {
                get: () => this.plugin.data.redirectBreadcrumbs,
                set: value => { this.plugin.data.redirectBreadcrumbs = value === true; this.plugin.persist(); },
            },
            hiddenSubfolderNames: {
                get: () => this.plugin.data.hiddenSubfolderNames.join(', '),
                set: value => this.plugin.setHiddenSubfolderNames(typeof value === 'string' ? value : ''),
            },
            language: {
                get: () => this.plugin.data.language,
                set: value => {
                    this.plugin.data.language = value === 'zh' || value === 'en' ? value : 'auto';
                    this.plugin.refreshLanguage();
                    this.update();
                },
            },
        };
    }

    getSettingDefinitions(): SettingDefinitionItem[] {
        return [
            {
                type: 'group',
                heading: this.plugin.t('groupAppearance'),
                items: [
                    {
                        name: this.plugin.t('theme'),
                        desc: this.plugin.t('themeDesc'),
                        control: {
                            type: 'dropdown',
                            key: 'theme',
                            options: {
                                tonal: this.plugin.t('themeTonal'),
                                linear: this.plugin.t('themeLinear'),
                                editorial: this.plugin.t('themeEditorial'),
                                native: this.plugin.t('themeNative'),
                            },
                        },
                    },
                    {
                        name: this.plugin.t('layout'),
                        desc: this.plugin.t('layoutDesc'),
                        control: {
                            type: 'dropdown',
                            key: 'layout',
                            options: {
                                horizontal: this.plugin.t('horizontal'),
                                vertical: this.plugin.t('vertical'),
                            },
                        },
                    },
                    {
                        name: this.plugin.t('showSubfolderBar'),
                        desc: this.plugin.t('showSubfolderBarDesc'),
                        control: { type: 'toggle', key: 'showSubfolderBar' },
                    },
                    {
                        name: this.plugin.t('showParentFolders'),
                        desc: this.plugin.t('showParentFoldersDesc'),
                        visible: () => this.plugin.data.showSubfolderBar,
                        control: { type: 'toggle', key: 'showParentFolders' },
                    },
                    {
                        name: this.plugin.t('showCounts'),
                        desc: this.plugin.t('showCountsDesc'),
                        control: { type: 'toggle', key: 'showCounts' },
                    },
                ],
            },
            {
                type: 'group',
                heading: this.plugin.t('groupNavigation'),
                items: [
                    {
                        name: this.plugin.t('autoReveal'),
                        desc: this.plugin.t('autoRevealDesc'),
                        control: { type: 'toggle', key: 'autoReveal' },
                    },
                    {
                        name: this.plugin.t('redirectBreadcrumbs'),
                        desc: this.plugin.t('redirectBreadcrumbsDesc'),
                        control: { type: 'toggle', key: 'redirectBreadcrumbs' },
                    },
                ],
            },
            {
                type: 'group',
                heading: this.plugin.t('groupGeneral'),
                items: [
                    {
                        name: this.plugin.t('hiddenSubfolderNames'),
                        desc: this.plugin.t('hiddenSubfolderNamesDesc'),
                        control: {
                            type: 'text',
                            key: 'hiddenSubfolderNames',
                            placeholder: this.plugin.t('hiddenSubfolderNamesPlaceholder'),
                        },
                    },
                    {
                        name: this.plugin.t('language'),
                        desc: this.plugin.t('languageDesc'),
                        control: {
                            type: 'dropdown',
                            key: 'language',
                            options: {
                                auto: this.plugin.t('followApp'),
                                zh: '简体中文',
                                en: 'English',
                            },
                        },
                    },
                ],
            },
        ];
    }

    getControlValue(key: string): unknown {
        return key in this.controls ? this.controls[key as SettingKey].get() : undefined;
    }

    setControlValue(key: string, value: unknown): void {
        if (key in this.controls) this.controls[key as SettingKey].set(value);
    }
}
