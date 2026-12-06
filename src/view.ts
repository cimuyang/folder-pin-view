import { ItemView, Menu, Notice, setIcon, setTooltip, TAbstractFile, TFile, TFolder, WorkspaceLeaf } from 'obsidian';
import type FolderPinPlugin from './main';
import {
    ancestorPaths, browsingPath, containsPath, directChild, effectiveSortOrder,
    entryPath, getZone, hiddenNameSet, isSubfolderHidden, normalizeNameKey, PinMarker,
    revealScroll, revealZone, sortByOrder, SortOrder, zoneKey,
} from './model';
import type { TextKey } from './i18n';
import { createUntitled } from './create';
import { planMove } from './move';
import { MoveFolderModal, PinFolderModal } from './modals';
import { duplicateFile, openFolderSearch, searchAvailable, triggerHoverPreview } from './native';
import {
    buildFileMenu, buildFolderMenu, buildMultiSelectionMenu, buildSortMenu, buildViewOptionsMenu,
    FolderMenuContext, MenuHost, openBatchDelete,
} from './menus';
import { DragController, DragHost } from './dnd';
import { InlineEditorController } from './editor';
import { attachSeparatorResize } from './resize';
import { SelectionState } from './selection';

export const VIEW_TYPE = 'folder-pin-view';
const FILTER_RENDER_LIMIT = 200;
let nextLabelId = 0;

export class FolderPinView extends ItemView implements MenuHost {
    readonly drag: DragController;
    private readonly editor: InlineEditorController;
    private readonly selection = new SelectionState();

    private headerEl!: HTMLElement;
    private toolbar!: HTMLElement;
    private navigationEl!: HTMLElement;
    private parentRow!: HTMLElement;
    private pinBar!: HTMLElement;
    private pinAddBtn!: HTMLButtonElement;
    private subfolderColumn!: HTMLElement;
    private subfolderBar!: HTMLElement;
    private separator!: HTMLElement;
    private location!: HTMLElement;
    private locationBack!: HTMLButtonElement;
    private locationCrumbs!: HTMLElement;
    private locationPinBtn!: HTMLButtonElement;
    private filterBar!: HTMLElement;
    private filterInput!: HTMLInputElement;
    private filterCountEl!: HTMLElement;
    private filterClearBtn!: HTMLButtonElement;
    private filterGlobalBtn!: HTMLButtonElement;
    private tree!: HTMLElement;
    private actionIsland!: HTMLElement;
    private islandCount!: HTMLElement;
    private islandOpenBtn!: HTMLButtonElement;
    private islandMoveBtn!: HTMLButtonElement;
    private islandDeleteBtn!: HTMLButtonElement;
    private islandClearBtn!: HTMLButtonElement;
    private filterButton!: HTMLElement;

    private containerLabels: { el: HTMLElement; key: TextKey }[] = [];
    private rows = new Map<string, HTMLElement>();
    private visible: TAbstractFile[] = [];
    private currentSubfolderOrder: string[] = [];
    private pinSignature = '';
    private pinAddSignature = '';
    private subfolderSignature = '';
    private renderedZone: string | null = null;
    private lastActive: string | null = null;
    private countCacheRevision = -1;
    private countCache = new Map<string, number>();

    private filterOpen = false;
    private filterQuery = '';
    private filterTotalMatches = 0;
    private filterComposing = false;
    private filterTimer: number | undefined;
    private typeAhead = '';
    private typeAheadTimer: number | undefined;
    private hoverTarget: HTMLElement | null = null;

    private finishResize: (commit: boolean) => void = () => {};
    private moving = false;
    private creationId = 0;
    private navigationId = 0;
    private openingPath: string | null = null;
    private deletingPaths = new Set<string>();
    private frame: number | undefined;
    private resolutionQuery: MediaQueryList | undefined;
    private closed = false;
    private pendingSync = false;
    private lastLanguage = '';

    constructor(leaf: WorkspaceLeaf, private plugin: FolderPinPlugin) {
        super(leaf);
        const dragHost: DragHost = {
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
            t: key => this.t(key),
            reportError: error => this.reportError(error),
            views: () => this.plugin.views(),
            rootFolder: () => this.rootFolder(),
            canDropInTree: () => !this.filterQuery && !this.editor.isActive(),
            renderPins: () => this.renderPins(),
            renderSubfolders: () => this.renderSubfolders(),
            expandFolderPreview: (folder, onHighlight) => this.expandFolderPreview(folder, onHighlight),
            moveToFolder: (paths, target, region) => this.moveToFolder(paths, target, region),
            pinFolder: path => this.plugin.setPinned(path, true),
            persist: () => this.plugin.persist(),
            renderTree: capture => this.renderTree(capture),
            runBatch: fn => this.plugin.runBatch(fn),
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
            t: key => this.t(key),
            captureScroll: () => this.captureScroll(),
            persist: () => this.plugin.persist(),
            renderPins: () => this.renderPins(),
            renderTree: (capture, editingPath, syncSubfolders) => this.renderTree(capture, editingPath, syncSubfolders),
            focusRow: (path, reveal) => this.focusRow(path, reveal),
            revealRow: row => this.revealRow(row),
            getFocusedPath: () => this.selection.focusedPath,
            setFocusedPath: path => { this.selection.focusedPath = path; },
            onEditorEnd: () => this.onEditorEnd(),
        });
    }

    get pluginId(): string { return this.plugin.manifest.id || 'folder-pin-view'; }
    get data() { return this.plugin.data; }
    t = (key: TextKey | SortOrder): string => this.plugin.t(key);
    getViewType(): string { return VIEW_TYPE; }
    getDisplayText(): string { return this.t('title'); }
    getIcon(): string { return 'pin'; }

    async onOpen(): Promise<void> {
        this.closed = false;
        this.pendingSync = false;
        this.pinSignature = '';
        this.pinAddSignature = '';
        this.subfolderSignature = '';
        this.contentEl.empty();
        this.contentEl.addClass('fpv-root');
        this.applyTheme();

        this.headerEl = this.contentEl.createDiv({ cls: 'nav-header fpv-header' });
        this.toolbar = this.headerEl.createDiv({ cls: 'nav-buttons-container fpv-toolbar', attr: { role: 'toolbar' } });
        this.navigationEl = this.contentEl.createDiv({ cls: 'fpv-navigation' });
        const parentColumn = this.navigationEl.createDiv({ cls: 'fpv-column fpv-parent-column' });
        this.parentRow = parentColumn.createDiv({ cls: 'fpv-parent-row' });
        this.pinBar = this.parentRow.createDiv({ cls: 'fpv-bar fpv-parent-bar', attr: { role: 'tablist' } });
        this.pinAddBtn = this.parentRow.createEl('button', {
            cls: 'fpv-pin-add',
            attr: { type: 'button' },
        });
        this.pinAddBtn.addEventListener('click', () => {
            new PinFolderModal(
                this.app,
                this.data.pinnedFolders,
                this.t('choosePinFolder'),
                folder => { void this.plugin.setPinned(folder.path, true); },
            ).open();
        });
        this.subfolderColumn = this.navigationEl.createDiv({ cls: 'fpv-column fpv-child-column' });
        this.subfolderBar = this.subfolderColumn.createDiv({ cls: 'fpv-bar fpv-subfolder-bar', attr: { role: 'tablist' } });

        this.separator = this.contentEl.createDiv({
            cls: 'fpv-separator',
            attr: { role: 'separator', tabindex: '0', 'aria-orientation': 'horizontal', 'aria-valuemin': '20', 'aria-valuemax': '60' },
        });
        this.finishResize = attachSeparatorResize({
            contentEl: this.contentEl,
            separator: this.separator,
            isVertical: () => this.data.layout === 'vertical',
            getHeight: () => this.data.navigationHeight,
            setHeight: height => this.setNavigationHeight(height),
            persist: () => this.plugin.persist(),
            registerDomEvent: (el, type, cb) => this.registerDomEvent(el, type, cb),
        }).finish;

        this.location = this.contentEl.createDiv({ cls: 'fpv-location', attr: { hidden: '' } });
        this.locationBack = this.location.createEl('button', { cls: 'clickable-icon fpv-location-back', attr: { type: 'button' } });
        setIcon(this.locationBack, 'arrow-left');
        this.locationBack.addEventListener('click', () => {
            const pin = this.data.activeFolderPath ?? this.data.pinnedFolders[0];
            if (pin) this.selectRegion(pin);
            else this.browseFolder(this.app.vault.getRoot());
        });
        this.locationCrumbs = this.location.createDiv({ cls: 'fpv-location-crumbs' });
        this.locationPinBtn = this.location.createEl('button', { cls: 'clickable-icon fpv-location-pin', attr: { type: 'button', hidden: '' } });
        setIcon(this.locationPinBtn, 'pin');
        this.locationPinBtn.addEventListener('click', () => {
            const path = this.data.browseFolderPath;
            if (path) void this.plugin.setPinned(path, true);
        });

        this.buildFilterBar();
        this.actionIsland = this.contentEl.createEl('aside', { cls: 'fpv-action-island', attr: { hidden: '' } });
        this.buildActionIsland();

        this.containerLabels = [];
        for (const [container, key] of [
            [this.toolbar, 'title'],
            [this.pinBar, 'regions'],
            [this.subfolderBar, 'subfolders'],
        ] as const) {
            const id = `fpv-label-${++nextLabelId}`;
            const label = this.contentEl.createSpan({ attr: { id, hidden: '' } });
            container.setAttribute('aria-labelledby', id);
            this.containerLabels.push({ el: label, key });
        }

        // Keep .fpv-tree as the last child element inside .view-content for Baseline mobile compatibility.
        const treeLabelId = `fpv-label-${++nextLabelId}`;
        const treeLabel = this.contentEl.createSpan({ attr: { id: treeLabelId, hidden: '' } });
        this.tree = this.contentEl.createDiv({ cls: 'fpv-tree', attr: { role: 'tree', tabindex: '0' } });
        this.tree.setAttribute('aria-labelledby', treeLabelId);
        this.containerLabels.push({ el: treeLabel, key: 'files' });

        this.attachBarListeners();
        this.attachTreeListeners();
        this.drag.attachPinBar();
        this.drag.attachSubfolderBar(
            () => this.currentSubfolderOrder,
            () => this.drag.dragPreviewParent ?? this.data.activeFolderPath,
        );
        this.drag.attachTree(() => this.selection.selectedPaths);

        this.registerDomEvent(this.contentEl.doc, 'dragend', () => this.drag.clear());
        this.registerDomEvent(this.contentEl.doc, 'drop', () => this.drag.clear());
        this.registerDomEvent(this.contentEl.doc, 'keydown', event => {
            if (event.key === 'Escape') this.drag.clear();
        });
        this.registerDomEvent(this.contentEl.win, 'blur', () => this.drag.clear());

        this.watchResolution();
        this.syncHairlineWidth();
        this.localize();
        if (this.data.autoReveal) this.revealActive();
    }

    async onClose(): Promise<void> {
        this.creationId++;
        this.captureScroll();
        this.closed = true;
        this.finishResize(false);
        this.drag.clear();
        if (this.frame !== undefined) this.contentEl.win.cancelAnimationFrame(this.frame);
        if (this.filterTimer !== undefined) this.contentEl.win.clearTimeout(this.filterTimer);
        if (this.typeAheadTimer !== undefined) this.contentEl.win.clearTimeout(this.typeAheadTimer);
        this.resolutionQuery?.removeEventListener('change', this.onResolutionChange);
        this.editor.cancel();
        this.plugin.flushSave();
    }

    onResize(): void {
        this.schedulePinReveal();
    }

    localize(): void {
        if (!this.tree) return;
        this.lastLanguage = this.plugin.language;
        this.containerLabels.forEach(({ el, key }) => el.setText(this.t(key)));
        this.separator.setAttribute('aria-label', this.t('resizeNavigation'));
        this.filterInput.placeholder = this.t('filterPlaceholder');
        setTooltip(this.filterGlobalBtn, this.t('searchInGlobal'));
        setTooltip(this.locationPinBtn, this.t('pinThisFolder'));
        setTooltip(this.islandOpenBtn, this.t('openSelected'));
        setTooltip(this.islandMoveBtn, this.t('moveSelected'));
        setTooltip(this.islandDeleteBtn, this.t('deleteSelected'));
        setTooltip(this.islandClearBtn, this.t('clearSelection'));
        this.buildToolbar();
        this.sync();
    }

    sync(): void {
        if (!this.tree || this.closed) return;
        if (this.editor.isActive()) {
            this.pendingSync = true;
            return;
        }
        this.pendingSync = false;
        if (this.lastLanguage !== this.plugin.language) { this.localize(); return; }
        this.applyTheme();
        this.validateSubfolder();
        if (this.data.browseFolderPath && !(this.app.vault.getAbstractFileByPath(this.data.browseFolderPath) instanceof TFolder)) {
            this.data.browseFolderPath = null;
        }
        if (this.renderedZone !== zoneKey(browsingPath(this.data)) && !this.editor.isBusy()) {
            this.creationId++;
            this.editor.cancel();
        }
        this.renderPins();
        this.renderTree(false, undefined, false);
    }

    private onEditorEnd(): void {
        if (this.pendingSync && !this.closed) {
            this.pendingSync = false;
            this.sync();
        }
    }

    refreshTheme(): void {
        if (!this.contentEl || this.closed) return;
        this.applyTheme();
    }

    private applyTheme(): void {
        this.contentEl.dataset.fpvTheme = this.data.theme;
    }

    refreshLayout(): void {
        if (!this.navigationEl || this.closed) return;
        this.finishResize(false);
        this.drag.clear();
        this.applyLayout();
        this.schedulePinReveal();
    }

    private applyLayout(): void {
        const vertical = this.data.layout === 'vertical';
        this.contentEl.toggleClass('fpv-vertical', vertical);
        this.contentEl.style.setProperty('--fpv-navigation-height', `${this.data.navigationHeight}%`);
        const hasPins = this.data.pinnedFolders.length > 0;
        this.navigationEl.toggleClass('fpv-single-column', !hasPins || !this.data.showSubfolderBar);
        this.subfolderColumn.hidden = !hasPins || !this.data.showSubfolderBar || (!vertical && this.subfolderBar.hidden);
        this.separator.hidden = !vertical || !hasPins;
        this.separator.setAttribute('aria-valuenow', String(Math.round(this.data.navigationHeight)));
        this.separator.setAttribute('aria-valuetext', `${Math.round(this.data.navigationHeight)}%`);
        for (const bar of [this.pinBar, this.subfolderBar]) bar.setAttribute('aria-orientation', vertical ? 'vertical' : 'horizontal');
        this.updateOverflow();
    }

    private buildToolbar(): void {
        this.toolbar.empty();
        this.tool('square-pen', 'newNote', () => { void this.startCreate(false, this.rootPath()); });
        this.tool('folder-plus', 'newFolder', () => { void this.startCreate(true, this.rootPath()); });
        const sort = this.tool('arrow-up-narrow-wide', 'sort', () => {
            const rect = sort.getBoundingClientRect();
            buildSortMenu(this, browsingPath(this.data)).showAtPosition({ x: rect.left, y: rect.bottom });
        });
        this.filterButton = this.tool('search', 'searchFolder', () => this.toggleFilter());
        const options = this.tool('ellipsis', 'viewOptions', () => {
            const rect = options.getBoundingClientRect();
            buildViewOptionsMenu(this).showAtPosition({ x: rect.right, y: rect.bottom });
        });
        this.updateToolbar();
    }

    private tool(icon: string, key: TextKey, handler: (event: Event) => void): HTMLElement {
        const button = this.toolbar.createDiv({
            cls: 'clickable-icon nav-action-button fpv-tool',
            attr: { role: 'button', tabindex: '0' },
        });
        setIcon(button, icon);
        setTooltip(button, this.t(key));
        button.addEventListener('click', handler);
        button.addEventListener('keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                handler(event);
            }
        });
        return button;
    }

    private buildFilterBar(): void {
        this.filterBar = this.contentEl.createDiv({ cls: 'fpv-filter', attr: { hidden: '' } });
        const iconEl = this.filterBar.createSpan({ cls: 'fpv-filter-icon', attr: { 'aria-hidden': 'true' } });
        setIcon(iconEl, 'search');
        this.filterInput = this.filterBar.createEl('input', {
            cls: 'fpv-filter-input',
            attr: { type: 'search', spellcheck: 'false' },
        });
        this.filterCountEl = this.filterBar.createSpan({ cls: 'fpv-filter-count', attr: { hidden: '', 'aria-live': 'polite' } });
        this.filterClearBtn = this.filterBar.createEl('button', {
            cls: 'clickable-icon fpv-filter-btn',
            attr: { type: 'button', hidden: '' },
        });
        setIcon(this.filterClearBtn, 'x');
        this.filterGlobalBtn = this.filterBar.createEl('button', {
            cls: 'clickable-icon fpv-filter-btn',
            attr: { type: 'button' },
        });
        setIcon(this.filterGlobalBtn, 'arrow-up-right');

        const applyFilter = () => {
            this.filterQuery = this.filterInput.value.trim();
            this.filterClearBtn.hidden = !this.filterInput.value;
            this.renderTree(false);
        };
        this.filterInput.addEventListener('compositionstart', () => { this.filterComposing = true; });
        this.filterInput.addEventListener('compositionend', () => {
            this.filterComposing = false;
            if (this.filterTimer !== undefined) {
                this.contentEl.win.clearTimeout(this.filterTimer);
                this.filterTimer = undefined;
            }
            applyFilter();
        });
        this.filterInput.addEventListener('input', () => {
            if (this.filterComposing) return;
            if (this.filterTimer !== undefined) {
                this.contentEl.win.clearTimeout(this.filterTimer);
                this.filterTimer = undefined;
            }
            if (!this.filterInput.value.trim() || this.app.vault.getAllLoadedFiles().length <= 400) {
                applyFilter();
                return;
            }
            this.filterTimer = this.contentEl.win.setTimeout(() => {
                this.filterTimer = undefined;
                applyFilter();
            }, 60);
        });
        this.filterInput.addEventListener('keydown', event => {
            if (event.key === 'Escape') {
                event.preventDefault();
                this.toggleFilter(false);
                this.tree.focus({ preventScroll: true });
            } else if (event.key === 'Enter') {
                event.preventDefault();
                const first = this.visible[0];
                if (first instanceof TFile) void this.openFile(first, event.ctrlKey || event.metaKey ? 'tab' : false);
                else if (first instanceof TFolder) {
                    this.toggleFilter(false);
                    this.browseFolder(first);
                }
            } else if (event.key === 'ArrowDown' && this.visible.length) {
                event.preventDefault();
                this.focusRow(this.visible[0].path);
            }
        });
        this.filterClearBtn.addEventListener('click', () => {
            if (this.filterTimer !== undefined) {
                this.contentEl.win.clearTimeout(this.filterTimer);
                this.filterTimer = undefined;
            }
            this.filterInput.value = '';
            this.filterQuery = '';
            this.filterClearBtn.hidden = true;
            this.filterInput.focus();
            this.renderTree(false);
        });
        this.filterGlobalBtn.addEventListener('click', () => {
            void this.searchFolder(this.rootFolder(), this.filterInput.value);
        });
    }

    private buildActionIsland(): void {
        this.islandCount = this.actionIsland.createSpan({ cls: 'fpv-island-count', attr: { role: 'status', 'aria-live': 'polite' } });
        this.islandOpenBtn = this.actionIsland.createEl('button', { cls: 'clickable-icon fpv-island-btn', attr: { type: 'button' } });
        setIcon(this.islandOpenBtn, 'files');
        this.islandOpenBtn.addEventListener('click', () => {
            const files = [...this.selection.selectedPaths].filter(p => this.app.vault.getAbstractFileByPath(p) instanceof TFile);
            if (files.length) void this.openSelected(files);
        });
        this.islandMoveBtn = this.actionIsland.createEl('button', { cls: 'clickable-icon fpv-island-btn', attr: { type: 'button' } });
        setIcon(this.islandMoveBtn, 'folder-input');
        this.islandMoveBtn.addEventListener('click', () => {
            const paths = [...this.selection.selectedPaths];
            if (!paths.length) return;
            new MoveFolderModal(
                this.app, paths, this.t('vault'), this.t('chooseFolder'),
                target => { void this.moveToFolder(paths, target); },
                this.data.recentMoveFolders,
            ).open();
        });
        this.islandDeleteBtn = this.actionIsland.createEl('button', { cls: 'clickable-icon fpv-island-btn is-danger', attr: { type: 'button' } });
        setIcon(this.islandDeleteBtn, 'trash-2');
        this.islandDeleteBtn.addEventListener('click', () => openBatchDelete(this, [...this.selection.selectedPaths]));
        this.islandClearBtn = this.actionIsland.createEl('button', { cls: 'clickable-icon fpv-island-btn', attr: { type: 'button' } });
        setIcon(this.islandClearBtn, 'x');
        this.islandClearBtn.addEventListener('click', () => this.clearSelection());
    }

    toggleFilter(force?: boolean): void {
        const next = force ?? !this.filterOpen;
        this.filterOpen = next;
        this.filterBar.hidden = !next;
        this.updateToolbar();
        if (next) {
            this.filterInput.focus();
            this.filterInput.select();
        } else if (this.filterQuery || this.filterInput.value) {
            if (this.filterTimer !== undefined) {
                this.contentEl.win.clearTimeout(this.filterTimer);
                this.filterTimer = undefined;
            }
            this.filterInput.value = '';
            this.filterQuery = '';
            this.filterClearBtn.hidden = true;
            this.renderTree(false);
        }
    }

    updateToolbar(): void {
        if (!this.filterButton) return;
        this.filterButton.toggleClass('is-active', this.filterOpen);
        this.filterButton.setAttribute('aria-pressed', String(this.filterOpen));
        const root = this.rootFolder();
        this.filterGlobalBtn.hidden = !root || root.isRoot() || !searchAvailable(this.app);

        if (this.filterQuery) {
            const countText = this.filterTotalMatches > this.visible.length
                ? `${this.visible.length}/${this.filterTotalMatches}`
                : String(this.visible.length);
            this.filterCountEl.setText(countText);
            this.filterCountEl.hidden = false;
        } else {
            this.filterCountEl.hidden = true;
        }

        const temporary = this.data.browseFolderPath;
        this.location.hidden = !temporary;
        if (temporary) {
            const label = this.t(this.data.pinnedFolders.length ? 'returnToPins' : 'returnToRoot');
            this.locationBack.setAttribute('aria-label', label);
            setTooltip(this.locationBack, label);
            this.locationPinBtn.hidden = this.data.pinnedFolders.includes(temporary);
            this.renderLocationCrumbs(temporary);
        } else {
            this.locationCrumbs.empty();
            this.locationPinBtn.hidden = true;
        }
        this.updateActionIsland();
    }

    private renderLocationCrumbs(path: string): void {
        this.locationCrumbs.empty();
        const parts = path.split('/');
        parts.forEach((part, index) => {
            if (index > 0) this.locationCrumbs.createSpan({ cls: 'fpv-crumb-sep', text: '›', attr: { 'aria-hidden': 'true' } });
            const targetPath = parts.slice(0, index + 1).join('/');
            const btn = this.locationCrumbs.createEl('button', {
                cls: 'fpv-crumb' + (index === parts.length - 1 ? ' is-current' : ''),
                text: part,
                attr: { type: 'button' },
            });
            btn.addEventListener('click', () => {
                const folder = this.app.vault.getAbstractFileByPath(targetPath);
                if (folder instanceof TFolder) this.browseFolder(folder);
            });
        });
    }

    private updateActionIsland(): void {
        if (!this.actionIsland) return;
        const count = this.selection.selectedPaths.size;
        const open = count >= 2;
        this.actionIsland.hidden = !open;
        this.contentEl.toggleClass('has-action-island', open);
        if (!open) return;
        this.islandCount.setText(`${count}`);
        const hasFiles = [...this.selection.selectedPaths].some(p => this.app.vault.getAbstractFileByPath(p) instanceof TFile);
        this.islandOpenBtn.hidden = !hasFiles;
    }

    clearSelection(): void {
        this.selection.clear(this.rows);
        this.updateActionIsland();
    }

    async searchFolder(folder = this.rootFolder(), queryTerm = ''): Promise<void> {
        if (!folder || folder.isRoot()) { new Notice(this.t('searchNoFolder')); return; }
        if (!searchAvailable(this.app)) { new Notice(this.t('searchUnavailable')); return; }
        try { await openFolderSearch(this.app, folder.path, queryTerm); }
        catch (error) { this.reportError(error); }
    }

    private attachBarListeners(): void {
        for (const bar of [this.pinBar, this.subfolderBar]) {
            this.registerDomEvent(bar, 'wheel', event => {
                if (this.data.layout === 'vertical') return;
                if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || bar.scrollWidth <= bar.clientWidth) return;
                const old = bar.scrollLeft;
                bar.scrollLeft += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? bar.clientWidth : 1);
                if (old !== bar.scrollLeft) event.preventDefault();
            }, { passive: false });
            this.registerDomEvent(bar, 'scroll', () => this.updateBarOverflow(bar), { passive: true });
            this.registerDomEvent(bar, 'dragover', event => this.drag.scrollDuringDrag(bar, event));
            this.registerDomEvent(bar, 'dragleave', event => {
                if (!event.relatedTarget || !bar.contains(event.relatedTarget as Node)) this.updateBarOverflow(bar);
            });
            this.registerDomEvent(bar, 'mouseover', event => {
                const btn = (event.target as Element).closest<HTMLElement>('.fpv-pin[data-path]');
                if (!btn) return;
                const label = btn.querySelector<HTMLElement>('.fpv-pin-label') ?? btn;
                if (label.scrollWidth > label.clientWidth || btn.scrollWidth > btn.clientWidth) {
                    btn.setAttribute('title', btn.dataset.path ?? '');
                } else {
                    btn.removeAttribute('title');
                }
            });
        }

        // Delegated click, contextmenu, keyboard and conditional overflow tooltip for pinBar
        this.registerDomEvent(this.pinBar, 'click', event => {
            const btn = (event.target as Element).closest<HTMLElement>('.fpv-pin[data-path]');
            if (btn?.dataset.path) this.selectRegion(btn.dataset.path);
        });
        this.registerDomEvent(this.pinBar, 'contextmenu', event => {
            const btn = (event.target as Element).closest<HTMLElement>('.fpv-pin[data-path]');
            const path = btn?.dataset.path;
            if (!path) return;
            event.preventDefault();
            const folder = this.app.vault.getAbstractFileByPath(path);
            if (folder instanceof TFolder) buildFolderMenu(this, folder, 'pin').showAtMouseEvent(event);
            else {
                new Menu().addItem(item => item.setTitle(this.t('unpin')).setIcon('pin-off')
                    .onClick(() => { void this.plugin.setPinned(path, false); })).showAtMouseEvent(event);
            }
        });
        this.registerDomEvent(this.pinBar, 'keydown', event => {
            const btn = (event.target as Element).closest<HTMLElement>('.fpv-pin[data-path]');
            const path = btn?.dataset.path;
            if (!path) return;
            const pins = this.data.pinnedFolders;
            let index = pins.indexOf(path);
            const vertical = this.data.layout === 'vertical';
            if (vertical && event.key === 'ArrowRight') {
                (this.subfolderBar.querySelector<HTMLElement>('.is-active') ?? this.subfolderBar.querySelector<HTMLElement>('.fpv-pin'))?.focus();
                event.preventDefault();
                return;
            }
            if (event.key === (vertical ? 'ArrowUp' : 'ArrowLeft')) index = (index + pins.length - 1) % pins.length;
            else if (event.key === (vertical ? 'ArrowDown' : 'ArrowRight')) index = (index + 1) % pins.length;
            else if (event.key === 'Home') index = 0;
            else if (event.key === 'End') index = pins.length - 1;
            else return;
            event.preventDefault();
            this.selectRegion(pins[index]);
            this.activePin()?.focus({ preventScroll: true });
        });

        // Delegated listeners for subfolderBar
        this.registerDomEvent(this.subfolderBar, 'click', event => {
            const btn = (event.target as Element).closest<HTMLElement>('.fpv-subfolder[data-path]');
            if (btn?.dataset.path && !this.editor.isActive()) this.selectSubfolder(btn.dataset.path);
        });
        this.registerDomEvent(this.subfolderBar, 'contextmenu', event => {
            const btn = (event.target as Element).closest<HTMLElement>('.fpv-subfolder[data-path]');
            const path = btn?.dataset.path;
            if (!path) return;
            event.preventDefault();
            event.stopPropagation();
            const folder = this.app.vault.getAbstractFileByPath(path);
            if (folder instanceof TFolder) buildFolderMenu(this, folder, 'subfolder').showAtMouseEvent(event);
        });
        this.registerDomEvent(this.subfolderBar, 'keydown', event => {
            const btn = (event.target as Element).closest<HTMLElement>('.fpv-subfolder[data-path]');
            const path = btn?.dataset.path;
            if (!path || this.editor.isActive()) return;
            const order = this.currentSubfolderOrder;
            let index = order.indexOf(path);
            const vertical = this.data.layout === 'vertical';
            const parent = this.data.activeFolderPath;
            if (vertical && event.key === 'ArrowLeft') { event.preventDefault(); this.activePin()?.focus(); return; }
            if (event.key === (vertical ? 'ArrowUp' : 'ArrowLeft')) index = (index + order.length - 1) % order.length;
            else if (event.key === (vertical ? 'ArrowDown' : 'ArrowRight')) index = (index + 1) % order.length;
            else if (event.key === 'Home') index = 0;
            else if (event.key === 'End') index = order.length - 1;
            else if (event.key === 'Escape' && parent) { event.preventDefault(); this.selectRegion(parent); this.activePin()?.focus(); return; }
            else return;
            event.preventDefault();
            this.selectSubfolder(order[index]);
            this.subfolderBar.querySelector<HTMLButtonElement>('.is-active')?.focus({ preventScroll: true });
        });
    }

    private attachTreeListeners(): void {
        this.registerDomEvent(this.tree, 'scroll', () => { this.captureScroll(); this.plugin.persistScroll(); }, { passive: true });
        this.registerDomEvent(this.tree, 'keydown', event => this.onTreeKey(event));
        this.registerDomEvent(this.tree, 'focusin', event => {
            const row = (event.target as Element).closest<HTMLElement>('.fpv-row[data-path]');
            if (row?.dataset.path) {
                this.selection.focusedPath = row.dataset.path;
                this.updateTabStops();
            }
        });
        this.registerDomEvent(this.tree, 'mouseover', event => this.onTreeMouseOver(event));
        this.registerDomEvent(this.tree, 'mouseout', event => {
            if (this.hoverTarget && !this.hoverTarget.contains(event.relatedTarget as Node | null)) {
                this.hoverTarget = null;
            }
        });
        this.registerDomEvent(this.tree, 'click', event => this.onTreeClick(event));
        this.registerDomEvent(this.tree, 'auxclick', event => {
            if (event.button !== 1) return;
            const row = (event.target as Element).closest<HTMLElement>('.fpv-row[data-path]');
            const file = row?.dataset.path ? this.app.vault.getAbstractFileByPath(row.dataset.path) : null;
            if (file instanceof TFile) { event.preventDefault(); void this.openFile(file, 'tab'); }
        });
        this.registerDomEvent(this.tree, 'contextmenu', event => this.onTreeContextMenu(event));
    }

    private onTreeMouseOver(event: MouseEvent): void {
        const row = (event.target as Element).closest<HTMLElement>('.fpv-row[data-path]');
        if (!row || row === this.hoverTarget) return;
        this.hoverTarget = row;
        const nameEl = row.querySelector<HTMLElement>('.fpv-name');
        if (nameEl) {
            if (nameEl.scrollWidth > nameEl.clientWidth) row.setAttribute('title', row.dataset.path ?? '');
            else row.removeAttribute('title');
        }
        const path = row.dataset.path;
        if (!path) return;
        const file = this.app.vault.getAbstractFileByPath(path);
        if (file instanceof TFile) triggerHoverPreview(this.app, event, VIEW_TYPE, this, row, file);
    }

    private onTreeClick(event: MouseEvent): void {
        if (this.editor.isActive()) return;
        const targetEl = event.target as Element;
        const row = targetEl.closest<HTMLElement>('.fpv-row[data-path]');
        if (!row?.dataset.path) {
            if (this.selection.selectedPaths.size > 1) this.clearSelection();
            return;
        }
        const path = row.dataset.path;
        const file = this.app.vault.getAbstractFileByPath(path);
        if (!file) return;
        this.selection.focusedPath = path;

        // Arrow toggle on a folder
        if (targetEl.closest('.fpv-arrow') && file instanceof TFolder && !row.classList.contains('fpv-pinned-note')) {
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
            if (file instanceof TFile) {
                this.selectOnly(path);
                void this.openFile(file, event.altKey ? 'split' : 'tab');
            } else {
                this.toggleSelection(path);
                row.focus({ preventScroll: true });
            }
            return;
        }
        this.selectOnly(path);
        if (file instanceof TFolder) {
            row.focus({ preventScroll: true });
            this.toggleFolder(path);
        } else if (file instanceof TFile) {
            void this.openFile(file, false);
        }
    }

    private onTreeContextMenu(event: MouseEvent): void {
        const target = event.target as HTMLElement;
        const row = target.closest<HTMLElement>('.fpv-row[data-path]');
        if (!row?.dataset.path) {
            if (event.target === this.tree || target.closest('.fpv-empty, .fpv-subfolders-empty')) {
                event.preventDefault();
                const folder = this.rootFolder();
                if (folder) buildFolderMenu(this, folder, 'tree').showAtMouseEvent(event);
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
        this.fileMenu(file)?.showAtMouseEvent(event);
    }

    private setNavigationHeight(height: number): void {
        this.data.navigationHeight = Math.max(20, Math.min(60, height));
        this.plugin.views().forEach(view => view.applyLayout());
    }

    needsRefresh(file: TAbstractFile): boolean {
        const root = this.rootPath();
        const parent = this.drag.dragPreviewParent ?? this.data.activeFolderPath;
        return containsPath(root, file.path) ||
            (this.data.showSubfolderBar && file instanceof TFolder && !!parent && directChild(parent, file.path));
    }

    private rootPath(): string { return browsingPath(this.data) ?? ''; }

    rootFolder(): TFolder | null {
        const root = this.rootPath() ? this.app.vault.getAbstractFileByPath(this.rootPath()) : this.app.vault.getRoot();
        return root instanceof TFolder ? root : null;
    }

    private folderCount(folder: TFolder): number {
        if (this.countCacheRevision !== this.plugin.vaultRevision) {
            this.countCacheRevision = this.plugin.vaultRevision;
            this.countCache.clear();
        }
        const cached = this.countCache.get(folder.path);
        if (cached !== undefined) return cached;
        let total = 0;
        for (const child of folder.children) {
            if (child instanceof TFile) total++;
            else if (child instanceof TFolder) total += this.folderCount(child);
        }
        this.countCache.set(folder.path, total);
        return total;
    }

    private appendPinButton(
        bar: HTMLElement,
        path: string,
        cls: string,
        marker?: PinMarker,
        count?: number,
    ): HTMLButtonElement {
        const btn = bar.createEl('button', {
            cls,
            attr: { type: 'button', role: 'tab', draggable: 'true', 'data-path': path },
        });
        if (marker?.color) btn.dataset.color = marker.color;
        if (marker?.icon) {
            const iconEl = btn.createSpan({ cls: 'fpv-pin-marker', attr: { 'aria-hidden': 'true' } });
            setIcon(iconEl, marker.icon);
        } else if (marker?.color) {
            btn.createSpan({ cls: 'fpv-pin-marker fpv-pin-dot', attr: { 'aria-hidden': 'true' } });
        }
        btn.createSpan({ cls: 'fpv-pin-label', text: path.split('/').pop() || path });
        if (count !== undefined) {
            btn.createSpan({ cls: 'fpv-count', text: String(count), attr: { 'aria-hidden': 'true' } });
        }
        return btn;
    }

    private syncBarCounts(bar: HTMLElement): void {
        bar.querySelectorAll<HTMLElement>('.fpv-pin[data-path]').forEach(btn => {
            const path = btn.dataset.path;
            const folder = path ? this.app.vault.getAbstractFileByPath(path) : null;
            const countEl = btn.querySelector<HTMLElement>('.fpv-count');
            if (countEl && folder instanceof TFolder) {
                const text = String(this.folderCount(folder));
                if (countEl.textContent !== text) countEl.setText(text);
            }
        });
    }

    private renderPins(): void {
        const signature = JSON.stringify([this.data.pinnedFolders, this.data.pinMarkers, this.data.showCounts, this.plugin.language]);
        if (signature !== this.pinSignature) {
            const scroll = this.pinBar.scrollLeft;
            const scrollTop = this.pinBar.scrollTop;
            const hadFocus = this.pinBar.contains(this.contentEl.doc.activeElement);
            this.pinBar.empty();
            this.pinSignature = signature;
            this.data.pinnedFolders.forEach(path => {
                const folder = this.app.vault.getAbstractFileByPath(path);
                const count = this.data.showCounts && folder instanceof TFolder ? this.folderCount(folder) : undefined;
                this.appendPinButton(this.pinBar, path, 'fpv-pin', this.data.pinMarkers[path], count);
            });
            this.pinBar.scrollLeft = scroll;
            this.pinBar.scrollTop = scrollTop;
            this.updatePinSelection();
            if (hadFocus) this.activePin()?.focus({ preventScroll: true });
        } else {
            if (this.data.showCounts) this.syncBarCounts(this.pinBar);
            this.updatePinSelection();
        }
        const empty = this.data.pinnedFolders.length === 0;
        this.pinBar.hidden = empty;
        const addSignature = JSON.stringify([empty, this.plugin.language]);
        if (addSignature !== this.pinAddSignature) {
            this.pinAddSignature = addSignature;
            this.pinAddBtn.toggleClass('is-empty-cta', empty);
            this.pinAddBtn.setAttribute('aria-label', this.t('pinFolder'));
            this.pinAddBtn.empty();
            setIcon(this.pinAddBtn, 'plus');
            if (empty) {
                this.pinAddBtn.createSpan({ text: this.t('pinFolder') });
                this.pinAddBtn.removeAttribute('title');
            } else {
                setTooltip(this.pinAddBtn, this.t('pinFolder'));
            }
        }
        this.renderSubfolders();
        this.schedulePinReveal();
    }

    private validateSubfolder(): void {
        const path = this.data.activeSubfolderPath;
        if (path && (!this.data.showSubfolderBar || !this.data.activeFolderPath ||
            !directChild(this.data.activeFolderPath, path) ||
            isSubfolderHidden(this.data, path) ||
            !(this.app.vault.getAbstractFileByPath(path) instanceof TFolder))) {
            this.captureScroll();
            this.data.activeSubfolderPath = null;
            this.resetTransientState();
            this.plugin.persist();
        }
    }

    private renderSubfolders(): void {
        const parent = this.drag.dragPreviewParent ?? this.data.activeFolderPath;
        const folder = parent ? this.app.vault.getAbstractFileByPath(parent) : null;
        const nameKeys = hiddenNameSet(this.data);
        const children = folder instanceof TFolder
            ? folder.children.filter((file): file is TFolder => file instanceof TFolder && !isSubfolderHidden(this.data, file.path, nameKeys))
            : [];
        const paths = sortByOrder(
            children,
            'name-asc',
            this.plugin.language === 'zh' ? 'zh-CN' : 'en',
            child => ({ name: child.name, folder: true }),
        ).map(f => f.path);
        const saved = parent ? this.data.subfolderOrders[zoneKey(parent)] ?? [] : [];
        const currentPaths = new Set(paths);
        const savedPaths = new Set(saved);
        const order = [...saved.filter(p => currentPaths.has(p)), ...paths.filter(p => !savedPaths.has(p))];
        this.currentSubfolderOrder = order;

        const signature = JSON.stringify([parent, this.data.showSubfolderBar, order, this.data.showCounts, this.plugin.language]);
        if (signature !== this.subfolderSignature) {
            const sameParent = this.subfolderBar.dataset.parent === (parent ?? '');
            const scroll = sameParent ? this.subfolderBar.scrollLeft : 0;
            const scrollTop = sameParent ? this.subfolderBar.scrollTop : 0;
            const hadFocus = this.subfolderBar.contains(this.contentEl.doc.activeElement);
            const focusedTab = hadFocus && sameParent ? (this.contentEl.doc.activeElement as HTMLElement).dataset.path : null;
            // Keep native drag source connected while previewing another parent's children.
            const source = this.drag.hasSubfolderDrag()
                ? this.subfolderBar.querySelector<HTMLElement>('.is-dragging') : null;
            for (const child of Array.from(this.subfolderBar.children)) if (child !== source) child.remove();
            if (source) {
                source.addClass('fpv-drag-source');
                source.removeClass('is-active');
                source.setAttribute('aria-hidden', 'true');
                source.tabIndex = -1;
            }
            this.subfolderBar.dataset.parent = parent ?? '';
            this.subfolderSignature = signature;
            if (this.data.showSubfolderBar && parent) {
                for (const path of order) {
                    const subFolder = this.app.vault.getAbstractFileByPath(path);
                    const count = this.data.showCounts && subFolder instanceof TFolder ? this.folderCount(subFolder) : undefined;
                    this.appendPinButton(this.subfolderBar, path, 'fpv-pin fpv-subfolder', undefined, count);
                }
            }
            this.subfolderBar.scrollLeft = scroll;
            this.subfolderBar.scrollTop = scrollTop;
            if (hadFocus && !source) {
                (Array.from(this.subfolderBar.querySelectorAll<HTMLButtonElement>('.fpv-pin'))
                    .find(b => b.dataset.path === (focusedTab ?? this.data.activeSubfolderPath)) ?? this.activePin())
                    ?.focus({ preventScroll: true });
            }
        } else if (this.data.showCounts && this.data.showSubfolderBar && parent) {
            this.syncBarCounts(this.subfolderBar);
        }
        this.subfolderBar.hidden = !this.data.showSubfolderBar || (!order.length && !this.subfolderBar.querySelector('.fpv-drag-source'));
        this.subfolderBar.querySelectorAll<HTMLButtonElement>('.fpv-pin:not(.fpv-drag-source)').forEach((button, index) => {
            const active = button.dataset.path === this.data.activeSubfolderPath;
            button.toggleClass('is-active', active);
            button.setAttribute('aria-selected', String(active));
            button.tabIndex = active || (!this.data.activeSubfolderPath && index === 0) ? 0 : -1;
        });
        this.applyLayout();
    }

    private selectSubfolder(path: string): void {
        if (this.editor.isBusy() || this.moving || !this.data.showSubfolderBar || !this.data.activeFolderPath ||
            !directChild(this.data.activeFolderPath, path) || !(this.app.vault.getAbstractFileByPath(path) instanceof TFolder)) return;
        this.plugin.views().forEach(view => view.navigationId++);
        this.captureScroll();
        this.resetTransientState();
        this.data.browseFolderPath = null;
        this.data.activeSubfolderPath = path;
        this.plugin.persist();
        this.plugin.refreshViews();
    }

    private selectRegion(path: string): void {
        if (this.editor.isBusy() || !this.data.pinnedFolders.includes(path)) return;
        this.plugin.views().forEach(view => view.navigationId++);
        this.captureScroll();
        this.resetTransientState();
        this.data.browseFolderPath = null;
        this.data.activeFolderPath = path;
        this.data.activeSubfolderPath = null;
        this.plugin.persist();
        this.plugin.refreshViews();
    }

    private resetTransientState(): void {
        this.creationId++;
        this.pendingSync = false;
        this.editor.cancel();
        this.selection.focusedPath = null;
        this.selection.selectedPaths.clear();
        this.selection.selectionAnchor = null;
        if (this.filterTimer !== undefined) {
            this.contentEl.win.clearTimeout(this.filterTimer);
            this.filterTimer = undefined;
        }
        if (this.filterOpen && this.filterQuery) {
            this.filterInput.value = '';
            this.filterQuery = '';
            this.filterClearBtn.hidden = true;
        }
    }

    private updatePinSelection(): void {
        this.pinBar.querySelectorAll<HTMLButtonElement>('.fpv-pin').forEach(button => {
            const selected = button.dataset.path === this.data.activeFolderPath;
            button.toggleClass('is-active', selected);
            button.setAttribute('aria-selected', String(selected));
            button.tabIndex = selected ? 0 : -1;
        });
    }

    private activePin(): HTMLButtonElement | null { return this.pinBar.querySelector('.fpv-pin.is-active'); }

    private schedulePinReveal(): void {
        if (!this.pinBar || this.closed) return;
        if (this.frame !== undefined) this.contentEl.win.cancelAnimationFrame(this.frame);
        this.frame = this.contentEl.win.requestAnimationFrame(() => {
            this.frame = undefined;
            for (const container of [this.pinBar, this.subfolderBar]) {
                const button = container.querySelector<HTMLButtonElement>('.is-active');
                if (!button || container.hidden) continue;
                const bar = container.getBoundingClientRect();
                const rect = button.getBoundingClientRect();
                if (this.data.layout === 'vertical') {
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

    private updateBarOverflow(bar: HTMLElement): void {
        const vertical = this.data.layout === 'vertical';
        const scroll = vertical ? bar.scrollTop : bar.scrollLeft;
        const viewport = vertical ? bar.clientHeight : bar.clientWidth;
        const size = vertical ? bar.scrollHeight : bar.scrollWidth;
        bar.toggleClass('has-before', scroll > 1);
        bar.toggleClass('has-after', scroll + viewport < size - 1);
    }

    private updateOverflow(): void {
        this.updateBarOverflow(this.pinBar);
        this.updateBarOverflow(this.subfolderBar);
    }

    canBrowseFolder(): boolean { return !!this.tree && !this.closed && !this.moving && !this.editor.isBusy(); }

    browseFolder(folder: TFolder): boolean {
        if (!this.canBrowseFolder() || this.app.vault.getAbstractFileByPath(folder.path) !== folder) return false;
        const path = folder.isRoot() ? null : folder.path;
        const parent = path
            ? (this.data.pinnedFolders.includes(path) ? path : revealZone(this.data.pinnedFolders, this.data.activeFolderPath, path) ?? null)
            : null;
        this.plugin.views().forEach(view => {
            view.captureScroll();
            view.navigationId++;
            view.drag.clear();
            view.resetTransientState();
        });
        this.data.activeFolderPath = parent;
        const firstSub = path && parent && path !== parent && this.data.showSubfolderBar
            ? parent + '/' + path.slice(parent.length + 1).split('/')[0] : null;
        this.data.activeSubfolderPath = firstSub && !isSubfolderHidden(this.data, firstSub) ? firstSub : null;
        // Keep deep breadcrumbs inside a pinned subfolder within tree context instead of jumping to temporary mode.
        const coveredByPin = !!parent && (path === parent || (this.data.showSubfolderBar && !!this.data.activeSubfolderPath));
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

    captureScroll(): void {
        if (!this.tree || this.renderedZone === null || this.filterQuery) return;
        const zone = this.data.zones[this.renderedZone];
        if (zone) zone.scrollTop = this.tree.scrollTop;
    }

    private hidesParentFolders(): boolean {
        return !this.data.showParentFolders && this.data.showSubfolderBar &&
            !!this.data.activeFolderPath && !this.data.browseFolderPath && !this.data.activeSubfolderPath;
    }

    private containingSubfolder(parent: string | null, path: string): string | null {
        if (!parent || path === parent || !containsPath(parent, path)) return null;
        const child = parent + '/' + path.slice(parent.length + 1).split('/')[0];
        return this.app.vault.getAbstractFileByPath(child) instanceof TFolder ? child : null;
    }

    renderTree(capture = true, editingPath?: string, syncSubfolders = true): void {
        if (!this.tree || this.closed || this.editor.isActive()) return;
        this.validateSubfolder();
        if (syncSubfolders) this.renderSubfolders();
        if (capture) this.captureScroll();
        const hadFocus = this.tree.contains(this.contentEl.doc.activeElement);
        const previousIndex = this.visible.findIndex(file => file.path === this.selection.focusedPath);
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
            const pinnedSet = new Set(pinnedFiles.map(f => f.path));
            let dividerEl: HTMLElement | null = null;
            if (pinnedFiles.length) {
                pinnedFiles.forEach((file, index) => {
                    this.drawRow(frag, file, 0, index, pinnedFiles.length, false, undefined, true);
                });
                dividerEl = frag.createDiv({ cls: 'fpv-pinned-divider' });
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
                frag.createDiv({ cls: 'fpv-empty', text: root ? this.t('empty') : this.t('missing') });
            } else if (this.hidesParentFolders() && this.currentSubfolderOrder.length > 0) {
                const box = frag.createDiv({ cls: 'fpv-subfolders-empty' });
                box.createDiv({ cls: 'fpv-subfolders-empty-label', text: this.t('browseSubfoldersHint') });
                const chips = box.createDiv({ cls: 'fpv-empty-chips' });
                for (const subPath of this.currentSubfolderOrder) {
                    const chip = chips.createEl('button', {
                        cls: 'fpv-empty-chip',
                        text: subPath.split('/').pop() || subPath,
                        attr: { type: 'button', 'data-path': subPath },
                    });
                    chip.addEventListener('click', () => this.selectSubfolder(subPath));
                }
            } else if (this.hidesParentFolders()) {
                frag.createDiv({ cls: 'fpv-empty', text: this.t('empty') });
            }
        }

        this.tree.replaceChildren(frag);
        this.selection.prune(new Set(this.visible.map(file => file.path)));

        this.tree.scrollTop = this.filterQuery ? 0 : getZone(this.data).scrollTop;
        if (!this.selection.focusedPath || !this.rows.has(this.selection.focusedPath)) {
            const active = this.app.workspace.getActiveFile()?.path;
            this.selection.focusedPath = active && this.rows.has(active) ? active
                : this.visible[Math.max(0, Math.min(previousIndex, this.visible.length - 1))]?.path ?? null;
        }
        this.updateHighlight();
        this.updateSelection();
        this.updateTabStops();
        if (hadFocus && !this.filterOpen) this.focusRow(this.selection.focusedPath, false);
        this.updateToolbar();
    }

    private collectPinnedNotes(_root: TFolder, zonePath: string | null): TFile[] {
        const key = zoneKey(zonePath);
        const saved = this.data.pinnedNotes[key] ?? [];
        const pinnedFiles: TFile[] = [];
        for (const path of saved) {
            const file = this.app.vault.getAbstractFileByPath(path);
            if (file instanceof TFile && containsPath(zonePath, file.path)) pinnedFiles.push(file);
        }
        return pinnedFiles;
    }

    private drawFiltered(container: ParentNode, root: TFolder, query: string): void {
        const needle = normalizeNameKey(query);
        const matchPath = needle.includes('/');
        const matches: TAbstractFile[] = [];
        const walk = (folder: TFolder) => {
            for (const child of folder.children) {
                const candidate = matchPath ? child.path : child.name;
                if (normalizeNameKey(candidate).includes(needle)) matches.push(child);
                if (child instanceof TFolder) walk(child);
            }
        };
        walk(root);
        const sorted = sortByOrder(
            matches,
            effectiveSortOrder(this.data, browsingPath(this.data)),
            this.plugin.language === 'zh' ? 'zh-CN' : 'en',
            file => ({
                name: file.name,
                folder: file instanceof TFolder,
                mtime: file instanceof TFile ? file.stat.mtime : 0,
                ctime: file instanceof TFile ? file.stat.ctime : 0,
            }),
        );
        this.filterTotalMatches = sorted.length;
        const shown = sorted.slice(0, FILTER_RENDER_LIMIT);
        const rootPrefix = root.isRoot() ? '' : root.path + '/';
        shown.forEach((file, index) => {
            const relParent = file.parent && file.parent !== root
                ? (rootPrefix && file.parent.path.startsWith(rootPrefix) ? file.parent.path.slice(rootPrefix.length) : file.parent.path)
                : undefined;
            this.drawRow(container, file, 0, index, shown.length, false, relParent, false, matchPath ? undefined : needle);
        });
    }

    private drawChildren(
        container: ParentNode,
        root: TFolder,
        depth: number,
        expanded: Set<string>,
        hideRootFolders = false,
        editingPath?: string,
        skipRootPaths?: Set<string>,
    ): void {
        const order = effectiveSortOrder(this.data, browsingPath(this.data));
        const locale = this.plugin.language === 'zh' ? 'zh-CN' : 'en';
        const stack: { file: TAbstractFile; depth: number; index: number; count: number }[] = [];
        const pushChildren = (folder: TFolder, level: number) => {
            const children = folder.children.filter(file => {
                if (skipRootPaths?.has(file.path) && !this.rows.has(file.path)) return false;
                if (this.rows.has(file.path)) return false;
                if (hideRootFolders && folder === root && file instanceof TFolder && file.path !== editingPath) return false;
                return true;
            });
            const sorted = sortByOrder(children, order, locale, file => ({
                name: file.name,
                folder: file instanceof TFolder,
                mtime: file instanceof TFile ? file.stat.mtime : 0,
                ctime: file instanceof TFile ? file.stat.ctime : 0,
            }));
            for (let index = sorted.length - 1; index >= 0; index--) {
                stack.push({ file: sorted[index], depth: level, index, count: sorted.length });
            }
        };
        pushChildren(root, depth);
        while (stack.length) {
            const { file, depth: level, index, count } = stack.pop()!;
            this.drawRow(container, file, level, index, count, expanded.has(file.path));
            if (file instanceof TFolder && expanded.has(file.path)) pushChildren(file, level + 1);
        }
    }

    private appendHighlightedText(container: HTMLElement, text: string, needle?: string): void {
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
        container.createEl('mark', { cls: 'fpv-match', text: text.slice(start, end) });
        if (end < text.length) container.append(text.slice(end));
    }

    private drawRow(
        container: ParentNode,
        file: TAbstractFile,
        depth: number,
        index: number,
        count: number,
        expanded: boolean,
        subpath?: string,
        pinned = false,
        highlightNeedle?: string,
    ): void {
        const folder = file instanceof TFolder;
        const row = container.createDiv({
            cls: 'fpv-row' + (folder ? ' fpv-folder' : ' fpv-file') + (pinned ? ' fpv-pinned-note' : '') + (depth > 0 ? ' has-guides' : ''),
            attr: {
                role: 'treeitem',
                tabindex: '-1',
                draggable: 'true',
                'aria-selected': 'false',
                'data-path': file.path,
                'aria-level': String(depth + 1),
                'aria-posinset': String(index + 1),
                'aria-setsize': String(count),
            },
        });
        row.style.setProperty('--fpv-depth', String(depth));
        const arrow = row.createSpan({ cls: 'fpv-arrow', attr: { 'aria-hidden': 'true' } });
        if (folder && subpath === undefined) {
            setIcon(arrow, 'chevron-right');
            row.setAttribute('aria-expanded', String(expanded));
        }
        const hasExtBadge = file instanceof TFile && file.extension.toLowerCase() !== 'md' && !!file.extension;
        const displayName = file instanceof TFile && file.extension ? file.basename : file.name;
        const nameEl = row.createSpan({ cls: 'fpv-name' });
        this.appendHighlightedText(nameEl, displayName, highlightNeedle);
        if (hasExtBadge) {
            row.createSpan({ cls: 'fpv-ext', text: file.extension.toUpperCase() });
        }
        if (folder && this.data.showCounts) {
            row.createSpan({ cls: 'fpv-count', text: String(this.folderCount(file)), attr: { 'aria-hidden': 'true' } });
        }
        if (subpath) {
            row.createSpan({ cls: 'fpv-subpath', text: subpath });
        }
        if (pinned) {
            const badge = row.createSpan({ cls: 'fpv-pin-badge', attr: { 'aria-hidden': 'true' } });
            setIcon(badge, 'pin');
        }
        this.rows.set(file.path, row);
        this.visible.push(file);
    }

    private onResolutionChange = (): void => { this.watchResolution(); this.syncHairlineWidth(); };
    private watchResolution(): void {
        this.resolutionQuery?.removeEventListener('change', this.onResolutionChange);
        if (typeof this.contentEl.win.matchMedia !== 'function') return;
        this.resolutionQuery = this.contentEl.win.matchMedia(`(resolution: ${this.contentEl.win.devicePixelRatio}dppx)`);
        this.resolutionQuery.addEventListener('change', this.onResolutionChange);
    }

    private syncHairlineWidth(): void {
        if (this.closed || !this.contentEl) return;
        const ratio = this.contentEl.win.devicePixelRatio || 1;
        this.contentEl.style.setProperty('--fpv-hairline-px', `${1 / ratio}px`);
    }

    private expandFolderPreview(folder: TFolder, onHighlightRefresh: () => void): void {
        const row = this.rows.get(folder.path);
        if (!row) return;
        const zone = getZone(this.data);
        zone.expanded = [...new Set([...zone.expanded, folder.path])];
        const next = row.nextSibling;
        const frag = this.contentEl.doc.createDocumentFragment();
        // Insert only new rows; rebuilding the tree detaches the browser's native drag source.
        this.drawChildren(frag, folder, Number(row.style.getPropertyValue('--fpv-depth')) + 1, new Set(zone.expanded));
        this.tree.insertBefore(frag, next);
        const byPath = new Map(this.visible.map(file => [file.path, file]));
        this.visible = Array.from(this.tree.querySelectorAll<HTMLElement>('.fpv-row')).map(el => byPath.get(el.dataset.path!)!);
        row.setAttribute('aria-expanded', 'true');
        onHighlightRefresh();
        this.updateHighlight();
        this.updateSelection();
        this.updateTabStops();
        this.plugin.persist();
    }

    async moveToNewFolder(paths: string[], parent: TFolder, folderName: string): Promise<void> {
        if (this.moving || this.closed) return;
        const targetPath = entryPath(parent.isRoot() ? '' : parent.path, folderName);
        try {
            const folder = await this.app.vault.createFolder(targetPath);
            await this.moveToFolder(paths, folder);
        } catch (error) {
            this.reportError(error);
        }
    }

    async moveToFolder(paths: string[], target: TFolder, preferredRegion: string | null = null): Promise<void> {
        if (this.moving || this.closed) return;
        const plan = planMove(this.app.vault, paths, target);
        if (plan.error) { this.reportError(this.t(plan.error)); return; }
        if (!plan.moves.length) return;
        this.moving = true;
        const navigationId = this.navigationId;
        const originParent = this.data.activeFolderPath ? this.app.vault.getAbstractFileByPath(this.data.activeFolderPath) : null;
        let completed = 0;
        try {
            await this.plugin.runBatch(async () => {
                try {
                    for (const move of plan.moves) {
                        const { file, from } = move;
                        if (this.app.vault.getAbstractFileByPath(from) !== file) throw new Error(this.t('missing'));
                        const current = planMove(this.app.vault, [from], target);
                        if (current.error) throw new Error(this.t(current.error));
                        if (!current.moves.length) { move.path = file.path; continue; }
                        move.path = current.moves[0].path;
                        await this.app.fileManager.renameFile(file, move.path);
                        completed++;
                    }
                    if (completed > 0) this.plugin.recordMoveDestination(target.path);
                    if (this.closed || this.navigationId !== navigationId || this.data.activeFolderPath !== (originParent?.path ?? null)) return;
                    const region = this.data.pinnedFolders.includes(target.path) ? target.path
                        : preferredRegion && this.data.pinnedFolders.includes(preferredRegion) && containsPath(preferredRegion, target.path)
                            ? preferredRegion : this.data.activeFolderPath;
                    if (this.data.pinnedFolders.includes(target.path) || region !== this.data.activeFolderPath) {
                        this.captureScroll();
                        this.data.browseFolderPath = null;
                    }
                    if (region !== this.data.activeFolderPath) {
                        this.captureScroll();
                        this.data.activeFolderPath = region;
                        this.data.activeSubfolderPath = null;
                    }
                    const child = region && directChild(region, target.path) ? target.path
                        : !this.data.showParentFolders && !this.data.browseFolderPath
                            ? this.containingSubfolder(region, target.path) : null;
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
                        zone.expanded = [...new Set([...zone.expanded, ...ancestorPaths(plan.moves[0].path, root), ...(target.path !== root ? [target.path] : [])])];
                        this.selection.focusedPath = plan.moves[0].path;
                        this.selection.selectedPaths = new Set(plan.moves.map(m => m.path));
                        this.selection.selectionAnchor = plan.moves[0].path;
                    }
                    this.plugin.persist();
                } catch (error) {
                    if (completed > 0) this.plugin.recordMoveDestination(target.path);
                    this.reportError(`${this.t('moveProgress')}: ${completed}/${plan.moves.length}. ` + (error instanceof Error ? error.message : String(error)));
                }
            });
        } finally {
            this.moving = false;
            const row = this.rows.get(plan.moves[0].path);
            if (row && this.navigationId === navigationId) this.revealRow(row);
        }
    }

    private toggleFolder(path: string, open?: boolean): void {
        const zone = getZone(this.data);
        const expanded = new Set(zone.expanded);
        if (open ?? !expanded.has(path)) expanded.add(path); else expanded.delete(path);
        zone.expanded = [...expanded];
        this.plugin.persist();
        this.renderTree();
    }

    hasExpandableFolders(): boolean {
        const root = this.rootFolder();
        if (!root) return false;
        const hideRoot = this.hidesParentFolders();
        return root.children.some(child => child instanceof TFolder && !hideRoot);
    }

    hasExpandedFolders(): boolean {
        return getZone(this.data).expanded.length > 0;
    }

    toggleAll(): void {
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
                if (file instanceof TFolder) {
                    zone.expanded.push(file.path);
                    for (const child of file.children) stack.push(child);
                }
            }
        }
        this.plugin.persist();
        this.renderTree();
    }

    activeFileChanged(): void {
        if (!this.tree || this.closed) return;
        const current = this.app.workspace.getActiveFile()?.path ?? null;
        this.updateHighlight();
        if (!current || current === this.lastActive) return;
        if (current !== this.openingPath) this.creationId++;
        this.lastActive = current;
        if (this.data.autoReveal && !this.editor.isActive()) this.revealActive();
    }

    revealActive(explicit = false): void {
        const file = this.app.workspace.getActiveFile();
        if (!file || this.editor.isActive() || this.closed) return;
        const inTemporaryFolder = !!this.data.browseFolderPath && containsPath(this.data.browseFolderPath, file.path);
        const target = inTemporaryFolder ? this.data.activeFolderPath : revealZone(this.data.pinnedFolders, this.data.activeFolderPath, file.path);
        if (target === undefined) {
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
        if (switched) this.plugin.views().forEach(view => view.navigationId++);
        const zone = getZone(this.data);
        const expanded = new Set(zone.expanded);
        const size = expanded.size;
        ancestorPaths(file.path, root).forEach(path => expanded.add(path));
        zone.expanded = [...expanded];
        if (switched || size !== expanded.size || this.renderedZone !== zoneKey(root)) {
            this.renderPins();
            this.renderTree(!switched, undefined, false);
        }
        if (switched) this.plugin.views().forEach(view => { if (view !== this) view.sync(); });
        this.updateHighlight();
        const row = this.rows.get(file.path);
        if (row) this.revealRow(row);
        this.lastActive = file.path;
        this.plugin.persist();
    }

    private updateHighlight(): void {
        this.selection.updateHighlight(this.rows, this.app.workspace.getActiveFile()?.path);
    }

    private updateTabStops(): void {
        this.selection.updateTabStops(this.tree, this.rows);
    }

    private revealRow(row: HTMLElement): void {
        const viewport = this.tree.getBoundingClientRect();
        const rect = row.getBoundingClientRect();
        if (rect.top < viewport.top) this.tree.scrollTop -= viewport.top - rect.top;
        else if (rect.bottom > viewport.bottom) this.tree.scrollTop += rect.bottom - viewport.bottom;
        this.captureScroll();
    }

    private focusRow(path: string | null, reveal = true): void {
        this.selection.focusedPath = path;
        this.updateTabStops();
        const row = path ? this.rows.get(path) : null;
        (row ?? this.tree).focus({ preventScroll: true });
        if (row && reveal) this.revealRow(row);
    }

    private updateSelection(): void {
        this.selection.updateSelection(this.rows);
        this.updateActionIsland();
    }

    private selectOnly(path: string): void {
        this.selection.selectOnly(path, this.rows);
        this.updateActionIsland();
    }

    private toggleSelection(path: string): void {
        this.selection.toggle(path, this.rows);
        this.updateActionIsland();
    }

    private selectRange(path: string, add = false): void {
        this.selection.selectRange(this.visible, path, this.rows, add);
        this.updateActionIsland();
    }

    private onTreeKey(event: KeyboardEvent): void {
        if (this.editor.isActive() || event.isComposing) return;
        if (event.key === 'Escape') {
            event.preventDefault();
            if (this.filterOpen) this.toggleFilter(false);
            else this.clearSelection();
            return;
        }
        if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey) {
            event.preventDefault();
            this.toggleFilter(true);
            return;
        }
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
            event.preventDefault();
            this.selection.selectAll(this.visible, this.rows);
            this.updateActionIsland();
            return;
        }
        const index = this.visible.findIndex(file => file.path === this.selection.focusedPath);
        const file = this.visible[index];
        if (!file) return;

        // Printable character type-ahead jump
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && event.key !== ' ') {
            this.handleTypeAhead(event.key, index);
            return;
        }

        let target: TAbstractFile | undefined;
        switch (event.key) {
            case 'ArrowDown': target = this.visible[Math.min(index + 1, this.visible.length - 1)]; break;
            case 'ArrowUp': target = this.visible[Math.max(index - 1, 0)]; break;
            case 'Home': target = this.visible[0]; break;
            case 'End': target = this.visible[this.visible.length - 1]; break;
            case 'ArrowRight':
                if (file instanceof TFolder && !this.filterQuery) {
                    if (!getZone(this.data).expanded.includes(file.path)) this.toggleFolder(file.path, true);
                    else if (this.visible[index + 1]?.parent === file) target = this.visible[index + 1];
                }
                break;
            case 'ArrowLeft':
                if (file instanceof TFolder && !this.filterQuery && getZone(this.data).expanded.includes(file.path)) {
                    this.toggleFolder(file.path, false);
                } else if (file.parent && this.rows.has(file.parent.path)) {
                    target = file.parent;
                }
                break;
            case 'Enter':
                if (event.altKey && !(event.ctrlKey || event.metaKey)) this.toggleSelection(file.path);
                else if (file instanceof TFile) void this.openFile(file, (event.ctrlKey || event.metaKey) ? (event.altKey ? 'split' : 'tab') : false);
                else this.toggleFolder(file.path);
                break;
            case 'F2': this.startRename(file); break;
            case 'Delete':
            case 'Backspace':
                if (this.selection.selectedPaths.size > 1 && this.selection.selectedPaths.has(file.path)) {
                    openBatchDelete(this, [...this.selection.selectedPaths]);
                } else {
                    void this.deleteFile(file);
                }
                break;
            case 'ContextMenu': this.showKeyboardMenu(file); break;
            case 'F10': if (event.shiftKey) this.showKeyboardMenu(file); else return; break;
            default: return;
        }
        event.preventDefault();
        if (target) {
            if (event.shiftKey) this.selectRange(target.path, event.altKey || event.ctrlKey || event.metaKey);
            else this.selectOnly(target.path);
            this.focusRow(target.path);
        }
    }

    private handleTypeAhead(char: string, currentIndex: number): void {
        if (!this.visible.length) return;
        if (this.typeAheadTimer !== undefined) this.contentEl.win.clearTimeout(this.typeAheadTimer);
        this.typeAheadTimer = this.contentEl.win.setTimeout(() => { this.typeAhead = ''; }, 800);
        const nextBuffer = this.typeAhead + char.toLocaleLowerCase();
        const start = this.typeAhead ? Math.max(0, currentIndex) : (currentIndex + 1) % this.visible.length;
        const match = (q: string): TAbstractFile | undefined => {
            for (let offset = 0; offset < this.visible.length; offset++) {
                const item = this.visible[(start + offset) % this.visible.length];
                const name = (item instanceof TFile ? item.basename : item.name).toLocaleLowerCase();
                if (name.startsWith(q)) return item;
            }
            return undefined;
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

    private showKeyboardMenu(file: TAbstractFile): void {
        const rect = this.rows.get(file.path)?.getBoundingClientRect();
        if (!this.selection.selectedPaths.has(file.path)) this.selectOnly(file.path);
        if (rect) this.fileMenu(file)?.showAtPosition({ x: rect.left + 24, y: rect.bottom });
    }

    async openFile(file: TFile, mode: false | 'tab' | 'split' | 'window' = false): Promise<void> {
        try {
            await this.app.workspace.getLeaf(mode).openFile(file);
        } catch (error) {
            this.reportError(error);
        }
    }

    async openSelected(paths: string[]): Promise<void> {
        for (const path of paths) {
            const file = this.app.vault.getAbstractFileByPath(path);
            if (file instanceof TFile) await this.openFile(file, 'tab');
        }
    }

    extendFileMenu(menu: Menu, file: TAbstractFile): void {
        this.plugin.extendFileMenu(menu, file);
    }

    private fileMenu(file: TAbstractFile, context: FolderMenuContext = 'tree'): Menu | null {
        if (this.selection.selectedPaths.size > 1 && this.selection.selectedPaths.has(file.path)) {
            return buildMultiSelectionMenu(this, [...this.selection.selectedPaths]);
        }
        if (file instanceof TFolder) return buildFolderMenu(this, file, context);
        if (file instanceof TFile) return buildFileMenu(this, file);
        return null;
    }

    async duplicate(file: TFile): Promise<void> {
        try {
            const copy = await duplicateFile(this.app, file);
            this.selection.focusedPath = copy.path;
            this.renderTree();
            await this.openFile(copy, false);
        } catch (error) {
            this.reportError(error);
        }
    }

    setPinned(path: string, pinned: boolean): Promise<void> { return this.plugin.setPinned(path, pinned); }
    setPinMarker(path: string, marker: PinMarker | null): void { this.plugin.setPinMarker(path, marker); }
    hideSubfolder(path: string): void { this.plugin.hideSubfolder(path); }
    hiddenSubfolderCount(parentPath: string): number { return this.plugin.hiddenSubfolderCount(parentPath); }
    restoreHiddenSubfolders(parentPath: string): void { this.plugin.restoreHiddenSubfolders(parentPath); }
    togglePinNote(folderPath: string | null, notePath: string): void { this.plugin.togglePinNote(folderPath, notePath); }
    setSortOrder(order: SortOrder, rootPath: string | null): void { this.plugin.setSortOrder(order, rootPath); }
    setLayout(layout: 'horizontal' | 'vertical'): void { this.plugin.setLayout(layout); }
    setAutoReveal(enabled: boolean): void { this.plugin.setAutoReveal(enabled); }

    async deleteFile(file: TAbstractFile): Promise<void> {
        if (this.deletingPaths.has(file.path)) return;
        this.deletingPaths.add(file.path);
        try {
            if (this.app.vault.getAbstractFileByPath(file.path) !== file) throw new Error(this.t('missing'));
            await this.app.fileManager.promptForDeletion(file);
        } catch (error) {
            this.reportError(error);
        } finally {
            this.deletingPaths.delete(file.path);
        }
    }

    async deleteBatch(paths: string[]): Promise<void> {
        await this.plugin.runBatch(async () => {
            for (const path of paths) {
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

    private reportError(error: unknown): void {
        new Notice(this.t('operationFailed') + ': ' + (error instanceof Error ? error.message : String(error)));
    }

    async startCreate(folder: boolean, parentPath: string): Promise<void> {
        if (this.closed || this.editor.isBusy()) return;
        this.editor.cancel();
        if ((this.hidesParentFolders() || !containsPath(browsingPath(this.data), parentPath)) &&
            this.data.activeFolderPath && directChild(this.data.activeFolderPath, parentPath)) {
            this.selectSubfolder(parentPath);
        }
        this.renderTree();
        const parent = !parentPath || parentPath === '/' ? this.app.vault.getRoot() : this.app.vault.getAbstractFileByPath(parentPath);
        if (!(parent instanceof TFolder)) { this.reportError(this.t('missing')); return; }
        if (!containsPath(browsingPath(this.data), parent.path === '/' ? '' : parent.path)) return;
        const id = ++this.creationId;
        const region = browsingPath(this.data);
        try {
            const created = await createUntitled(this.app.vault, parent, folder, this.t(folder ? 'untitledFolder' : 'untitled'));
            if (this.closed || id !== this.creationId || region !== browsingPath(this.data)) return;
            if (this.app.vault.getAbstractFileByPath(created.path) !== created || !containsPath(region, created.path)) return;
            const zone = getZone(this.data);
            zone.expanded = [...new Set([...zone.expanded, ...ancestorPaths(created.path, region)])];
            this.selection.focusedPath = created.path;
            this.renderTree();
            const row = this.rows.get(created.path);
            if (row) this.revealRow(row);
            this.plugin.persist();
            if (created instanceof TFile) {
                const leaf = this.app.workspace.getLeaf(false);
                this.openingPath = created.path;
                try {
                    await leaf.openFile(created, { active: true, state: { mode: 'source' }, eState: { rename: 'all' } });
                    if (id === this.creationId && this.app.workspace.getActiveFile() === created) {
                        leaf.setEphemeralState({ rename: 'all' });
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

    startRename(file: TAbstractFile): void {
        this.creationId++;
        this.editor.startRename(file);
    }
}
