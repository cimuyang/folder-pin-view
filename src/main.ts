import { App, getLanguage, Menu, Notice, Plugin, PluginSettingTab, TAbstractFile, TFile, TFolder, WorkspaceLeaf } from 'obsidian';
import type { SettingDefinitionItem } from 'obsidian';
import { normalizeData, PluginData, remapData, removePath, zoneKey } from './model';
import { resolveLanguage, TextKey, translate } from './i18n';
import { FolderPinView, VIEW_TYPE } from './view';
import { FILE_MENU_SOURCE, revealNativeFolder } from './native';
import { BreadcrumbNavigation } from './breadcrumbs';

export default class FolderPinPlugin extends Plugin {
    data: PluginData = normalizeData(null);
    private saveTimer: number | undefined;
    private refreshTimer: number | undefined;
    private writeQueue: Promise<void> = Promise.resolve();
    private stopping = false;
    private ribbon: HTMLElement | undefined;
    private ownMenus = new WeakSet<Menu>();
    private breadcrumbs: BreadcrumbNavigation | undefined;
    private breadcrumbRequest = 0;
    private breadcrumbOpening: Promise<void> | undefined;
    get language(): 'zh' | 'en' { return resolveLanguage(this.data.language, getLanguage()); }
    t = (key: TextKey): string => translate(this.language, key);

    async onload(): Promise<void> {
        this.data = normalizeData(await this.loadData());
        this.registerView(VIEW_TYPE, leaf => new FolderPinView(leaf, this));
        this.breadcrumbs = new BreadcrumbNavigation(this.app, () => !this.stopping && this.data.redirectBreadcrumbs,
            (folder, leaf) => this.navigateBreadcrumb(folder, leaf));
        this.breadcrumbs.watch(this.app.workspace.containerEl.ownerDocument);
        this.app.workspace.iterateAllLeaves(leaf => this.breadcrumbs?.watch(leaf.view.containerEl.ownerDocument));
        this.registerEvent(this.app.workspace.on('window-open', (_win, window) => this.breadcrumbs?.watch(window.document)));
        this.registerEvent(this.app.workspace.on('window-close', (_win, window) => this.breadcrumbs?.unwatch(window.document)));
        this.registerEvent(this.app.workspace.on('css-change', () => this.views().forEach(view => view.refreshGuides())));
        this.ribbon = this.addRibbonIcon('pin', this.t('title'), () => { void this.activateView(); });
        this.addCommand({ id: 'open-view', name: this.t('openView'), callback: () => { void this.activateView(); } });
        this.addCommand({ id: 'reveal-active-file', name: this.t('reveal'), callback: () => {
            void this.activateView().then(() => this.views().forEach(view => view.revealActive()));
        } });
        this.addCommand({ id: 'toggle-selection-mode', name: this.t('selectionMode'), callback: () => {
            void this.activateView().then(() => this.views()[0]?.toggleSelectionMode());
        } });
        this.addCommand({ id: 'toggle-folder-layout', name: this.t('toggleLayout'), callback: () => {
            this.setLayout(this.data.layout === 'vertical' ? 'horizontal' : 'vertical');
        } });
        this.addSettingTab(new FolderPinSettings(this.app, this));
        this.registerEvent(this.app.workspace.on('file-menu', (menu, file, source) => {
            if (source === VIEW_TYPE || this.ownMenus.has(menu) || !(file instanceof TFolder) || file.isRoot()) return;
            const pinned = this.data.pinnedFolders.includes(file.path);
            menu.addItem(item => item.setTitle(this.t(pinned ? 'unpin' : 'pin')).setIcon('pin')
                .onClick(() => { void this.setPinned(file.path, !pinned); }));
        }));
        this.registerEvent(this.app.vault.on('create', file => { this.vaultRevision++; this.scheduleRefresh(file); }));
        this.registerEvent(this.app.vault.on('delete', file => {
            this.vaultRevision++;
            this.views().forEach(view => view.captureScroll());
            removePath(this.data, file.path);
            this.persist();
            this.refreshViews();
        }));
        this.registerEvent(this.app.vault.on('rename', (file, oldPath) => {
            this.vaultRevision++;
            this.views().forEach(view => view.captureScroll());
            remapData(this.data, oldPath, file.path);
            this.persist();
            if (!this.moveBatches) this.refreshViews();
        }));
        this.registerEvent(this.app.vault.on('modify', file => {
            if (file instanceof TFile && this.data.sortOrder.startsWith('mtime')) this.scheduleRefresh(file);
        }));
        this.registerEvent(this.app.workspace.on('file-open', () => this.views().forEach(view => view.activeFileChanged())));
        this.registerEvent(this.app.workspace.on('active-leaf-change', () => this.views().forEach(view => view.activeFileChanged())));
        this.app.workspace.onLayoutReady(() => {
            if (this.stopping) return;
            for (const path of [...this.data.pinnedFolders]) {
                if (!(this.app.vault.getAbstractFileByPath(path) instanceof TFolder)) removePath(this.data, path);
            }
            for (const zone of Object.values(this.data.zones))
                zone.expanded = zone.expanded.filter(path => this.app.vault.getAbstractFileByPath(path) instanceof TFolder);
            this.refreshViews();
            if (!this.views().length) void this.activateView(false);
            this.persist();
        });
    }
    extendFileMenu(menu: Menu, file: TAbstractFile): void {
        this.ownMenus.add(menu);
        this.app.workspace.trigger('file-menu', menu, file, FILE_MENU_SOURCE);
    }
    views(): FolderPinView[] {
        return this.app.workspace.getLeavesOfType(VIEW_TYPE)
            .map(leaf => leaf.view).filter((view): view is FolderPinView => view instanceof FolderPinView);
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
            const created = this.app.workspace.getLeftLeaf(true);
            if (!created) return;
            leaf = created;
            await leaf.setViewState({ type: VIEW_TYPE, active: reveal });
        }
        await leaf.loadIfDeferred();
        if (this.stopping) return;
        if (reveal) await this.app.workspace.revealLeaf(leaf);
    }
    async setPinned(path: string, pinned: boolean): Promise<void> {
        if (pinned && !(this.app.vault.getAbstractFileByPath(path) instanceof TFolder)) return;
        const index = this.data.pinnedFolders.indexOf(path);
        if (!pinned && index === -1) return;
        this.views().forEach(view => view.captureScroll());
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
                this.data.activeFolderPath = this.data.pinnedFolders[Math.min(index, this.data.pinnedFolders.length - 1)] ?? null;
        }
        this.persist();
        this.refreshViews();
        if (pinned) await this.activateView();
    }
    private moveBatches = 0;
    beginMoveBatch(): void { this.moveBatches++; }
    endMoveBatch(): void {
        if (--this.moveBatches === 0 && !this.stopping) this.refreshViews();
    }
    refreshViews(): void { this.views().forEach(view => view.sync()); }
    setLayout(layout: PluginData['layout']): void {
        this.views().forEach(view => view.captureScroll());
        this.data.layout = layout;
        this.persist();
        this.views().forEach(view => view.refreshLayout());
    }
    refreshLanguage(): void {
        this.ribbon?.setAttribute('aria-label', this.t('title'));
        this.views().forEach(view => view.localize());
        this.persist();
    }
    vaultRevision = 0;
    recordMoveDestination(path: string): void {
        this.data.recentMoveFolders = [path, ...this.data.recentMoveFolders.filter(item => item !== path)].slice(0, 5);
        this.persist();
    }
    private pendingRefresh = new Set<TAbstractFile>();
    private scheduleRefresh(file: TAbstractFile): void {
        this.pendingRefresh.add(file);
        if (this.refreshTimer !== undefined) window.clearTimeout(this.refreshTimer);
        this.refreshTimer = window.setTimeout(() => {
            this.refreshTimer = undefined;
            const files = [...this.pendingRefresh];
            this.pendingRefresh.clear();
            if (!this.stopping) this.views().forEach(view => {
                if (files.some(file => view.needsRefresh(file))) view.renderTree();
            });
        }, 100);
    }
    persist = (): void => {
        if (this.stopping) return;
        if (this.saveTimer !== undefined) window.clearTimeout(this.saveTimer);
        this.saveTimer = window.setTimeout(() => { this.saveTimer = undefined; this.flushSave(); }, 200);
    };
    // Serialize snapshots so a slow previous write cannot overwrite newer settings.
    flushSave(): void {
        if (this.saveTimer !== undefined) { window.clearTimeout(this.saveTimer); this.saveTimer = undefined; }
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

class FolderPinSettings extends PluginSettingTab {
    constructor(app: App, private plugin: FolderPinPlugin) { super(app, plugin); }
    getSettingDefinitions(): SettingDefinitionItem[] {
        return [
            { name: this.plugin.t('language'), desc: this.plugin.t('languageDesc'),
                control: { type: 'dropdown', key: 'language', options: {
                    auto: this.plugin.t('followApp'), zh: '简体中文', en: 'English',
                } } },
            { name: this.plugin.t('autoReveal'), desc: this.plugin.t('autoRevealDesc'),
                control: { type: 'toggle', key: 'autoReveal' } },
            { name: this.plugin.t('redirectBreadcrumbs'), desc: this.plugin.t('redirectBreadcrumbsDesc'),
                control: { type: 'toggle', key: 'redirectBreadcrumbs' } },
            { name: this.plugin.t('showSubfolderBar'), desc: this.plugin.t('showSubfolderBarDesc'),
                control: { type: 'toggle', key: 'showSubfolderBar' } },
            { name: this.plugin.t('showParentFolders'), desc: this.plugin.t('showParentFoldersDesc'),
                control: { type: 'toggle', key: 'showParentFolders' } },
            { name: this.plugin.t('layout'), desc: this.plugin.t('layoutDesc'),
                control: { type: 'dropdown', key: 'layout', options: {
                    horizontal: this.plugin.t('horizontal'), vertical: this.plugin.t('vertical'),
                } } },
        ];
    }
    getControlValue(key: string): unknown {
        if (key === 'language') return this.plugin.data.language;
        if (key === 'autoReveal') return this.plugin.data.autoReveal;
        if (key === 'redirectBreadcrumbs') return this.plugin.data.redirectBreadcrumbs;
        if (key === 'showSubfolderBar') return this.plugin.data.showSubfolderBar;
        if (key === 'showParentFolders') return this.plugin.data.showParentFolders;
        if (key === 'layout') return this.plugin.data.layout;
        return undefined;
    }
    setControlValue(key: string, value: unknown): void {
        if (key === 'language') {
            this.plugin.data.language = value === 'zh' || value === 'en' ? value : 'auto';
            this.plugin.refreshLanguage();
            this.update();
        } else if (key === 'redirectBreadcrumbs') {
            this.plugin.data.redirectBreadcrumbs = value === true;
            this.plugin.persist();
        } else if (key === 'layout') {
            this.plugin.setLayout(value === 'vertical' ? 'vertical' : 'horizontal');
        } else if (key === 'showParentFolders') {
            this.plugin.data.showParentFolders = value === true;
            this.plugin.persist();
            this.plugin.refreshViews();
        } else if (key === 'showSubfolderBar') {
            this.plugin.views().forEach(view => view.captureScroll());
            this.plugin.data.showSubfolderBar = value === true;
            this.plugin.data.activeSubfolderPath = null;
            this.plugin.persist();
            this.plugin.refreshViews();
        } else if (key === 'autoReveal') {
            this.plugin.data.autoReveal = value === true;
            this.plugin.persist();
            this.plugin.views().forEach(view => {
                view.updateToolbar();
                if (this.plugin.data.autoReveal) view.revealActive();
            });
        }
    }
}
