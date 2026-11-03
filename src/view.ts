import { ItemView, Menu, Notice, setIcon, setTooltip, TAbstractFile, TFile, TFolder, WorkspaceLeaf } from 'obsidian';
import type FolderPinPlugin from './main';
import { ancestorPaths, browsingPath, comparator, containsPath, directChild, entryPath, getZone, revealScroll, revealZone, SORT_ORDERS, validName, zoneKey } from './model';
import type { TextKey } from './i18n';
import { createUntitled } from './create';
import { planMove } from './move';
import { MoveFolderModal } from './move-picker';
import { FILE_MENU_SOURCE, nativeDragPaths, openFolderSearch, searchAvailable, startNativeDrag } from './native';

export const VIEW_TYPE = 'folder-pin-view';
let nextLabelId = 0;
interface EditorState { el: HTMLElement; input: HTMLInputElement; busy: boolean; commit: () => Promise<void> }

export class FolderPinView extends ItemView {
    private dropPreview?: { key: string; target: TFolder; plan: ReturnType<typeof planMove> };
    private dropRows: HTMLElement[] = [];
    private location!: HTMLElement;
    private locationPath!: HTMLElement;
    private locationBack!: HTMLButtonElement;
    private toolbar!: HTMLElement;
    private pinBar!: HTMLElement;
    private subfolderBar!: HTMLElement;
    private navigationEl!: HTMLElement;
    private subfolderColumn!: HTMLElement;
    private childEmpty!: HTMLElement;
    private separator!: HTMLElement;
    private resizeState: { pointer: number; startY: number; startHeight: number; height: number } | null = null;
    private hoverTimer: number | undefined;
    private hoverParent: string | null = null;
    private folderHoverTimer: number | undefined;
    private hoverFolder: string | null = null;
    private dragPreviewParent: string | null = null;
    private dragScrollFrame: number | undefined;
    private dragScroll: { bar: HTMLElement; x: number; y: number } | null = null;
    private subfolderSignature = '';
    private subfolderDrag: { parent: string; path: string } | null = null;
    private moving = false;
    private tree!: HTMLElement;
    private dragHint!: HTMLElement;
    private containerLabels: { el: HTMLElement; key: TextKey }[] = [];
    private pinSignature = '';
    private rows = new Map<string, HTMLElement>();
    private visible: TAbstractFile[] = [];
    private focusedPath: string | null = null;
    private selectedPaths = new Set<string>();
    private selectionAnchor: string | null = null;
    private selectionMode = false;
    private selectionBar!: HTMLElement;
    private selectionLabel!: HTMLElement;
    private selectionDone!: HTMLButtonElement;
    private renderedZone: string | null = null;
    private lastActive: string | null = null;
    private dragPath: string | null = null;
    private fileDrag: string[] | null = null;
    private endNativeDrag: (() => void) | null = null;
    private collapseButton!: HTMLButtonElement;
    private followButton!: HTMLButtonElement;
    private searchButton!: HTMLButtonElement;
    private editor: EditorState | null = null;
    private creationId = 0;
    private navigationId = 0;
    private openingPath: string | null = null;
    private deletingPaths = new Set<string>();
    private frame: number | undefined;
    private guideFrame: number | undefined;
    private resolutionQuery: MediaQueryList | undefined;
    private closed = false;
    private lastLanguage = '';

    constructor(leaf: WorkspaceLeaf, private plugin: FolderPinPlugin) { super(leaf); }
    get data() { return this.plugin.data; }
    private t = (key: TextKey): string => this.plugin.t(key);
    getViewType(): string { return VIEW_TYPE; }
    getDisplayText(): string { return this.t('title'); }
    getIcon(): string { return 'pin'; }

    async onOpen(): Promise<void> {
        this.closed = false;
        this.contentEl.empty();
        this.contentEl.addClass('fpv-root');
        this.toolbar = this.contentEl.createDiv({ cls: 'nav-header fpv-toolbar', attr: { role: 'toolbar' } });
        this.navigationEl = this.contentEl.createDiv({ cls: 'fpv-navigation' });
        const parentColumn = this.navigationEl.createDiv({ cls: 'fpv-column' });
        this.pinBar = parentColumn.createDiv({ cls: 'fpv-bar', attr: { role: 'tablist' } });
        this.subfolderColumn = this.navigationEl.createDiv({ cls: 'fpv-column fpv-child-column' });
        this.subfolderBar = this.subfolderColumn.createDiv({ cls: 'fpv-bar fpv-subfolder-bar', attr: { role: 'tablist' } });
        this.childEmpty = this.subfolderColumn.createDiv({ cls: 'fpv-child-empty' });
        this.separator = this.contentEl.createDiv({ cls: 'fpv-separator', attr: {
            role: 'separator', tabindex: '0', 'aria-orientation': 'horizontal', 'aria-valuemin': '20', 'aria-valuemax': '60',
        } });
        this.setupResize();
        this.selectionBar = this.contentEl.createDiv({ cls: 'fpv-selection-bar', attr: { hidden: '' } });
        this.selectionLabel = this.selectionBar.createSpan({ attr: { role: 'status', 'aria-live': 'polite' } });
        this.selectionDone = this.selectionBar.createEl('button', { attr: { type: 'button' } });
        this.selectionDone.addEventListener('click', () => this.toggleSelectionMode(false));
        this.location = this.contentEl.createDiv('fpv-location');
        this.locationPath = this.location.createSpan();
        this.locationBack = this.location.createEl('button', { attr: { type: 'button' } });
        this.locationBack.addEventListener('click', () => {
            const pin = this.data.activeFolderPath ?? this.data.pinnedFolders[0];
            if (pin) this.selectRegion(pin);
            else this.browseFolder(this.app.vault.getRoot());
        });
        this.tree = this.contentEl.createDiv({ cls: 'fpv-tree', attr: { role: 'tree', tabindex: '0' } });
        this.dragHint = this.contentEl.createDiv({ cls: 'fpv-drag-hint', attr: { hidden: '', role: 'status', 'aria-live': 'polite' } });
        this.containerLabels = [];
        // Obsidian treats aria-label as a hover tooltip. Structural containers
        // need accessible names, but should not show a panel-sized tooltip.
        for (const [container, key] of [[this.toolbar, 'title'], [this.pinBar, 'regions'], [this.subfolderBar, 'subfolders'], [this.tree, 'files']] as const) {
            const id = `fpv-label-${++nextLabelId}`;
            const label = this.contentEl.createSpan({ attr: { id, hidden: '' } });
            container.setAttribute('aria-labelledby', id);
            this.containerLabels.push({ el: label, key });
        }
        this.registerDomEvent(this.tree, 'scroll', () => { this.captureScroll(); this.plugin.persist(); });
        this.registerDomEvent(this.tree, 'keydown', event => this.onTreeKey(event));
        this.registerDomEvent(this.tree, 'dragover', event => {
            this.scrollDuringDrag(this.tree, event);
            if (!(event.target as Element).closest('.fpv-folder')) this.cancelFolderHover();
        });
        this.attachMoveTarget(this.tree, () => this.rootFolder(), undefined, true);
        this.registerDomEvent(this.tree, 'dragleave', event => {
            if (!event.relatedTarget || !this.tree.contains(event.relatedTarget as Node)) this.stopDragScroll();
        });
        this.registerDomEvent(this.tree, 'contextmenu', event => {
            if (event.target === this.tree || (event.target as HTMLElement).closest('.fpv-empty')) {
                event.preventDefault();
                const menu = this.creationMenu(new Menu(), this.rootPath());
                const folder = this.rootFolder();
                if (folder) this.plugin.extendFileMenu(menu, folder);
                this.selectionMenu(menu).showAtMouseEvent(event);
            }
        });
        this.registerDomEvent(this.pinBar, 'wheel', event => {
            if (this.data.layout === 'vertical') return;
            if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || this.pinBar.scrollWidth <= this.pinBar.clientWidth) return;
            const old = this.pinBar.scrollLeft;
            this.pinBar.scrollLeft += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? this.pinBar.clientWidth : 1);
            if (old !== this.pinBar.scrollLeft) event.preventDefault();
        }, { passive: false });
        this.registerDomEvent(this.pinBar, 'scroll', () => this.updateOverflow());
        this.registerDomEvent(this.subfolderBar, 'wheel', event => {
            if (this.data.layout === 'vertical') return;
            const bar = this.subfolderBar;
            if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || bar.scrollWidth <= bar.clientWidth) return;
            const old = bar.scrollLeft;
            bar.scrollLeft += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? bar.clientWidth : 1);
            if (old !== bar.scrollLeft) event.preventDefault();
        }, { passive: false });
        this.registerDomEvent(this.subfolderBar, 'scroll', () => this.updateOverflow());
        for (const bar of [this.pinBar, this.subfolderBar]) {
            this.registerDomEvent(bar, 'dragover', event => this.scrollDuringDrag(bar, event));
            this.registerDomEvent(bar, 'dragleave', event => {
                if (!event.relatedTarget || !bar.contains(event.relatedTarget as Node)) this.stopDragScroll();
            });
        }
        this.registerDomEvent(this.contentEl.doc, 'dragend', () => this.clearFileDrag());
        this.registerDomEvent(this.contentEl.doc, 'drop', () => this.clearFileDrag());
        this.registerDomEvent(this.contentEl.doc, 'keydown', event => {
            if (event.key === 'Escape') this.clearFileDrag();
        });
        this.registerDomEvent(this.contentEl.win, 'blur', () => this.clearFileDrag());
        this.registerDomEvent(this.contentEl.win, 'resize', () => this.refreshGuides());
        this.watchResolution();
        this.localize();
        if (this.data.autoReveal) this.revealActive();
    }
    async onClose(): Promise<void> {
        this.creationId++;
        this.captureScroll();
        this.closed = true;
        this.finishResize(false);
        this.clearFileDrag();
        if (this.frame !== undefined) this.contentEl.win.cancelAnimationFrame(this.frame);
        if (this.guideFrame !== undefined) this.contentEl.win.cancelAnimationFrame(this.guideFrame);
        this.resolutionQuery?.removeEventListener('change', this.onResolutionChange);
        this.cancelEditor();
        this.plugin.flushSave();
    }
    onResize(): void { this.schedulePinReveal(); this.refreshGuides(); }
    localize(): void {
        if (!this.tree) return;
        this.lastLanguage = this.plugin.language;
        this.containerLabels.forEach(({ el, key }) => el.setText(this.t(key)));
        this.childEmpty.setText(this.t('noSubfolders'));
        this.separator.setAttribute('aria-label', this.t('resizeNavigation'));
        this.separator.title = this.t('resizeNavigationHint');
        this.buildToolbar();
        this.sync();
    }
    sync(): void {
        if (!this.tree || this.closed) return;
        if (this.lastLanguage !== this.plugin.language) { this.localize(); return; }
        this.validateSubfolder();
        if (this.data.browseFolderPath && !(this.app.vault.getAbstractFileByPath(this.data.browseFolderPath) instanceof TFolder)) this.data.browseFolderPath = null;
        if (this.renderedZone !== zoneKey(browsingPath(this.data)) && !this.editor?.busy) {
            this.creationId++;
            this.cancelEditor();
        }
        this.renderPins();
        this.renderTree(false);
    }
    refreshLayout(): void {
        if (!this.navigationEl || this.closed) return;
        this.finishResize(false);
        this.clearFileDrag();
        this.applyLayout();
        this.schedulePinReveal();
        this.refreshGuides();
    }
    private applyLayout(): void {
        const vertical = this.data.layout === 'vertical';
        this.contentEl.toggleClass('fpv-vertical', vertical);
        this.contentEl.style.setProperty('--fpv-navigation-height', `${this.data.navigationHeight}%`);
        this.navigationEl.hidden = !this.data.pinnedFolders.length;
        this.navigationEl.toggleClass('fpv-single-column', !this.data.showSubfolderBar);
        this.subfolderColumn.hidden = !this.data.showSubfolderBar || (!vertical && this.subfolderBar.hidden);
        this.childEmpty.hidden = !this.subfolderBar.hidden;
        this.separator.hidden = !vertical || this.navigationEl.hidden;
        this.separator.setAttribute('aria-valuenow', String(Math.round(this.data.navigationHeight)));
        this.separator.setAttribute('aria-valuetext', `${Math.round(this.data.navigationHeight)}%`);
        for (const bar of [this.pinBar, this.subfolderBar]) bar.setAttribute('aria-orientation', vertical ? 'vertical' : 'horizontal');
        this.updateOverflow();
    }
    private setNavigationHeight(height: number): void {
        this.data.navigationHeight = Math.max(20, Math.min(60, height));
        this.plugin.views().forEach(view => view.applyLayout());
    }
    private setupResize(): void {
        this.registerDomEvent(this.separator, 'pointerdown', event => {
            if (this.resizeState || event.button !== 0 || this.data.layout !== 'vertical') return;
            const height = this.contentEl.getBoundingClientRect().height;
            if (!height) return;
            event.preventDefault();
            this.separator.focus({ preventScroll: true });
            this.resizeState = { pointer: event.pointerId, startY: event.clientY, startHeight: this.data.navigationHeight, height };
            this.separator.setPointerCapture(event.pointerId);
            this.contentEl.addClass('fpv-resizing');
        });
        this.registerDomEvent(this.separator, 'pointermove', event => {
            const state = this.resizeState;
            if (state && state.pointer === event.pointerId)
                this.setNavigationHeight(state.startHeight + (event.clientY - state.startY) / state.height * 100);
        });
        this.registerDomEvent(this.separator, 'pointerup', event => {
            if (this.resizeState?.pointer === event.pointerId) this.finishResize(true);
        });
        this.registerDomEvent(this.separator, 'pointercancel', () => this.finishResize(false));
        this.registerDomEvent(this.separator, 'lostpointercapture', () => this.finishResize(true));
        this.registerDomEvent(this.separator, 'keydown', event => {
            if (event.key === 'Escape' && this.resizeState) { this.finishResize(false); return; }
            const step = event.shiftKey ? 5 : 2;
            const value = event.key === 'ArrowUp' ? this.data.navigationHeight - step
                : event.key === 'ArrowDown' ? this.data.navigationHeight + step
                : event.key === 'Home' ? 20 : event.key === 'End' ? 60 : null;
            if (value === null) return;
            event.preventDefault(); this.setNavigationHeight(value); this.plugin.persist();
        });
        this.registerDomEvent(this.separator, 'dblclick', () => { this.setNavigationHeight(36); this.plugin.persist(); });
    }
    private finishResize(commit: boolean): void {
        const state = this.resizeState;
        if (!state) return;
        this.resizeState = null;
        if (!commit) this.setNavigationHeight(state.startHeight);
        if (this.separator.hasPointerCapture?.(state.pointer)) this.separator.releasePointerCapture(state.pointer);
        this.contentEl.removeClass('fpv-resizing');
        this.plugin.persist();
    }
    private tool(icon: string, key: TextKey, handler: (event: MouseEvent) => void): HTMLButtonElement {
        const button = this.toolbar.createEl('button', { cls: 'clickable-icon nav-action-button fpv-tool', attr: { type: 'button' } });
        setIcon(button, icon);
        setTooltip(button, this.t(key));
        button.addEventListener('click', handler);
        return button;
    }
    private buildToolbar(): void {
        this.toolbar.empty();
        this.tool('square-pen', 'newNote', () => { void this.startCreate(false, this.rootPath()); });
        this.tool('folder-plus', 'newFolder', () => { void this.startCreate(true, this.rootPath()); });
        const sort = this.tool('arrow-up-narrow-wide', 'sort', () => {
            const menu = new Menu();
            SORT_ORDERS.forEach((order, index) => {
                if (index === 2 || index === 4) menu.addSeparator();
                menu.addItem(item => item.setTitle(this.t(order)).setChecked(this.data.sortOrder === order).onClick(() => {
                    this.data.sortOrder = order;
                    this.plugin.persist();
                    this.plugin.views().forEach(view => view.renderTree());
                }));
            });
            const rect = sort.getBoundingClientRect();
            menu.showAtPosition({ x: rect.left, y: rect.bottom });
        });
        this.followButton = this.tool('gallery-vertical', 'autoReveal', () => {
            this.data.autoReveal = !this.data.autoReveal;
            this.plugin.persist();
            this.plugin.views().forEach(view => {
                view.updateToolbar();
                if (this.data.autoReveal) view.revealActive();
            });
        });
        this.collapseButton = this.tool('chevrons-up-down', 'expand', () => this.toggleAll());
        this.searchButton = this.tool('search', 'searchFolder', () => { void this.searchFolder(); });
        this.updateToolbar();
    }
    updateToolbar(): void {
        if (!this.collapseButton) return;
        this.followButton.toggleClass('is-active', this.data.autoReveal);
        this.followButton.setAttribute('aria-pressed', String(this.data.autoReveal));
        const hasExpanded = getZone(this.data).expanded.length > 0;
        setIcon(this.collapseButton, hasExpanded ? 'chevrons-down-up' : 'chevrons-up-down');
        setTooltip(this.collapseButton, this.t(hasExpanded ? 'collapse' : 'expand'));
        const path = this.rootPath();
        this.searchButton.disabled = !path || !this.rootFolder();
        const temporary = this.data.browseFolderPath;
        this.location.hidden = !temporary;
        this.locationPath.setText(temporary ?? '');
        this.locationPath.title = temporary ?? '';
        this.locationBack.setText(this.t(this.data.pinnedFolders.length ? 'returnToPins' : 'returnToRoot'));
        setTooltip(this.searchButton, path ? `${this.t('searchFolder')}: ${path}` : this.t('searchNoFolder'));
        this.updateSelectionBar();
    }
    private async searchFolder(): Promise<void> {
        const folder = this.rootFolder();
        if (!folder || folder.isRoot()) { new Notice(this.t('searchNoFolder')); return; }
        if (!searchAvailable(this.app)) { new Notice(this.t('searchUnavailable')); return; }
        try { await openFolderSearch(this.app, folder.path); }
        catch (error) { this.reportError(error); }
    }
    toggleSelectionMode(enabled = !this.selectionMode): void {
        this.selectionMode = enabled;
        this.selectedPaths.clear();
        this.selectionAnchor = null;
        this.updateSelection();
        this.tree.focus({ preventScroll: true });
    }
    private updateSelectionBar(): void {
        if (!this.selectionBar) return;
        this.selectionBar.hidden = !this.selectionMode && this.selectedPaths.size < 2;
        this.selectionLabel.setText(`${this.selectionMode ? this.t('selectionMode') + ' · ' : ''}${this.t('selectionCount')} ${this.selectedPaths.size}`);
        this.selectionDone.setText(this.t('selectionDone'));
    }
    private selectionMenu(menu: Menu): Menu {
        menu.addSeparator();
        return menu.addItem(item => item.setTitle(this.t('selectionMode')).setIcon('list-checks')
            .setChecked(this.selectionMode).onClick(() => this.toggleSelectionMode()));
    }
    needsRefresh(file: TAbstractFile): boolean {
        const root = this.rootPath();
        const parent = this.dragPreviewParent ?? this.data.activeFolderPath;
        return containsPath(root, file.path) ||
            (this.data.showSubfolderBar && file instanceof TFolder && !!parent && directChild(parent, file.path));
    }
    private rootPath(): string { return browsingPath(this.data) ?? ''; }
    private rootFolder(): TFolder | null {
        const root = this.rootPath() ? this.app.vault.getAbstractFileByPath(this.rootPath()) : this.app.vault.getRoot();
        return root instanceof TFolder ? root : null;
    }
    private renderPins(): void {
        const signature = JSON.stringify([this.data.pinnedFolders, this.plugin.language]);
        if (signature !== this.pinSignature) {
            const scroll = this.pinBar.scrollLeft;
            const scrollTop = this.pinBar.scrollTop;
            const hadFocus = this.pinBar.contains(this.contentEl.doc.activeElement);
            this.pinBar.empty();
            this.pinSignature = signature;
            this.data.pinnedFolders.forEach(path => {
                const button = this.pinBar.createEl('button', {
                    cls: 'fpv-pin', text: path.split('/').pop() || path,
                    attr: { type: 'button', role: 'tab', draggable: 'true', 'data-path': path, 'aria-label': path },
                });
                setTooltip(button, path);
                button.addEventListener('click', () => this.selectRegion(path));
                button.addEventListener('contextmenu', event => {
                    event.preventDefault();
                    new Menu().addItem(item => item.setTitle(this.t('unpin')).setIcon('pin-off')
                        .onClick(() => { void this.plugin.setPinned(path, false); })).showAtMouseEvent(event);
                });
                button.addEventListener('keydown', event => {
                    const pins = this.data.pinnedFolders;
                    let index = pins.indexOf(path);
                    const vertical = this.data.layout === 'vertical';
                    if (vertical && event.key === 'ArrowRight') {
                        (this.subfolderBar.querySelector<HTMLElement>('.is-active') ?? this.subfolderBar.querySelector<HTMLElement>('.fpv-pin'))?.focus();
                        event.preventDefault(); return;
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
                button.addEventListener('dragstart', event => {
                    if (this.editor || this.moving) { event.preventDefault(); return; }
                    this.clearFileDrag();
                    this.subfolderDrag = null;
                    this.dragPath = path;
                    button.addClass('is-dragging');
                    event.dataTransfer?.setData('text/plain', path);
                    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
                });
                button.addEventListener('dragend', () => {
                    this.stopDragScroll();
                    this.dragPath = null;
                    this.pinBar.querySelectorAll('.is-dragging, .drag-over').forEach(el => el.classList.remove('is-dragging', 'drag-over'));
                });
                button.addEventListener('dragover', event => {
                    if (this.moveDragPaths()) return;
                    if (!this.dragPath || this.dragPath === path) return;
                    event.preventDefault();
                    button.addClass('drag-over');
                });
                button.addEventListener('dragleave', () => button.removeClass('drag-over'));
                button.addEventListener('drop', event => {
                    if (this.moveDragPaths()) return;
                    if (!this.dragPath) return;
                    event.preventDefault();
                    const from = this.data.pinnedFolders.indexOf(this.dragPath ?? '');
                    const to = this.data.pinnedFolders.indexOf(path);
                    this.dragPath = null;
                    button.removeClass('drag-over');
                    if (from < 0 || to < 0 || from === to) return;
                    const [moved] = this.data.pinnedFolders.splice(from, 1);
                    this.data.pinnedFolders.splice(to, 0, moved);
                    this.plugin.persist();
                    this.plugin.views().forEach(view => view.renderPins());
                });
                this.attachMoveTarget(button, () => this.app.vault.getAbstractFileByPath(path), path);
            });
            this.pinBar.scrollLeft = scroll;
            this.pinBar.scrollTop = scrollTop;
            this.updatePinSelection();
            if (hadFocus) this.activePin()?.focus({ preventScroll: true });
        } else this.updatePinSelection();
        this.pinBar.hidden = this.data.pinnedFolders.length === 0;
        this.renderSubfolders();
        this.schedulePinReveal();
    }
    private validateSubfolder(): void {
        const path = this.data.activeSubfolderPath;
        if (path && (!this.data.showSubfolderBar || !this.data.activeFolderPath ||
            !directChild(this.data.activeFolderPath, path) || !(this.app.vault.getAbstractFileByPath(path) instanceof TFolder))) {
            this.captureScroll();
            this.data.activeSubfolderPath = null;
            this.creationId++;
            if (!this.editor?.busy) this.cancelEditor();
            this.selectedPaths.clear();
            this.selectionMode = false;
            this.selectionAnchor = null;
            this.focusedPath = null;
            this.plugin.persist();
        }
    }
    private renderSubfolders(): void {
        this.childEmpty.setText(this.t(this.data.browseFolderPath && !this.data.activeFolderPath ? 'unpinnedLocation' : 'noSubfolders'));
        const parent = this.dragPreviewParent ?? this.data.activeFolderPath;
        const folder = parent ? this.app.vault.getAbstractFileByPath(parent) : null;
        const children = folder instanceof TFolder ? folder.children.filter((file): file is TFolder => file instanceof TFolder) : [];
        const names = comparator('name-asc', this.plugin.language === 'zh' ? 'zh-CN' : 'en');
        const paths = children.sort((a, b) => names({ name: a.name, folder: true }, { name: b.name, folder: true })).map(file => file.path);
        const saved = parent ? this.data.subfolderOrders[zoneKey(parent)] ?? [] : [];
        const currentPaths = new Set(paths);
        const savedPaths = new Set(saved);
        const order = [...saved.filter(path => currentPaths.has(path)), ...paths.filter(path => !savedPaths.has(path))];
        const signature = JSON.stringify([parent, this.data.showSubfolderBar, order, this.plugin.language]);
        if (signature !== this.subfolderSignature) {
            const sameParent = this.subfolderBar.dataset.parent === (parent ?? '');
            const scroll = sameParent ? this.subfolderBar.scrollLeft : 0;
            const scrollTop = sameParent ? this.subfolderBar.scrollTop : 0;
            const hadFocus = this.subfolderBar.contains(this.contentEl.doc.activeElement);
            const focusedTab = hadFocus && sameParent ? (this.contentEl.doc.activeElement as HTMLElement).dataset.path : null;
            // Keep the native drag source connected while previewing another parent's children.
            const source = this.subfolderDrag && this.fileDrag
                ? this.subfolderBar.querySelector<HTMLElement>('.is-dragging') : null;
            for (const child of Array.from(this.subfolderBar.children)) if (child !== source) child.remove();
            if (source) {
                source.addClass('fpv-drag-source'); source.removeClass('is-active');
                source.setAttribute('aria-hidden', 'true'); source.tabIndex = -1;
            }
            this.subfolderBar.dataset.parent = parent ?? '';
            this.subfolderSignature = signature;
            if (this.data.showSubfolderBar && parent) for (const path of order) {
                const button = this.subfolderBar.createEl('button', { cls: 'fpv-pin fpv-subfolder', text: path.split('/').pop(),
                    attr: { type: 'button', role: 'tab', draggable: 'true', 'data-path': path } });
                setTooltip(button, path);
                button.addEventListener('click', () => this.selectSubfolder(path));
                button.addEventListener('contextmenu', event => {
                    event.preventDefault(); event.stopPropagation();
                    const folder = this.app.vault.getAbstractFileByPath(path);
                    if (folder instanceof TFolder) this.fileMenu(folder, false).showAtMouseEvent(event);
                });
                button.addEventListener('keydown', event => {
                    let index = order.indexOf(path);
                    const vertical = this.data.layout === 'vertical';
                    if (vertical && event.key === 'ArrowLeft') { event.preventDefault(); this.activePin()?.focus(); return; }
                    if (event.key === (vertical ? 'ArrowUp' : 'ArrowLeft')) index = (index + order.length - 1) % order.length;
                    else if (event.key === (vertical ? 'ArrowDown' : 'ArrowRight')) index = (index + 1) % order.length;
                    else if (event.key === 'Home') index = 0;
                    else if (event.key === 'End') index = order.length - 1;
                    else if (event.key === 'Escape') { event.preventDefault(); this.selectRegion(parent); this.activePin()?.focus(); return; }
                    else return;
                    event.preventDefault();
                    this.selectSubfolder(order[index]);
                    this.subfolderBar.querySelector<HTMLButtonElement>('.is-active')?.focus({ preventScroll: true });
                });
                button.addEventListener('dragstart', event => {
                    if (this.editor || this.moving || !event.dataTransfer) { event.preventDefault(); return; }
                    this.clearFileDrag();
                    this.subfolderDrag = { parent, path };
                    this.beginFileDrag(event, [path], [button]);
                });
                button.addEventListener('dragend', () => this.clearFileDrag());
                button.addEventListener('dragover', event => {
                    const edge = this.subfolderDropEdge(event, button, parent, path);
                    button.removeClass('fpv-insert-before', 'fpv-insert-after');
                    if (!edge) return;
                    event.preventDefault(); event.stopImmediatePropagation();
                    this.cancelDragHover(); this.cancelFolderHover();
                    button.removeClass('fpv-drop-target', 'fpv-drop-invalid');
                    button.addClass(`fpv-insert-${edge}`);
                    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
                    this.showDragHint(event, this.t('reorderFolders'));
                    this.scrollDuringDrag(this.subfolderBar, event);
                });
                button.addEventListener('drop', event => {
                    const edge = this.subfolderDropEdge(event, button, parent, path);
                    if (!edge) return;
                    const source = this.subfolderDragSource()!;
                    event.preventDefault(); event.stopImmediatePropagation();
                    const next = order.filter(entry => entry !== source.path);
                    const to = next.indexOf(path);
                    if (to < 0 || !order.includes(source.path)) return;
                    next.splice(to + (edge === 'after' ? 1 : 0), 0, source.path);
                    this.plugin.views().forEach(view => view.clearFileDrag());
                    this.data.subfolderOrders[zoneKey(parent)] = next;
                    this.plugin.persist(); this.plugin.views().forEach(view => view.renderPins());
                });
                this.attachMoveTarget(button, () => this.app.vault.getAbstractFileByPath(path));
            }
            this.subfolderBar.scrollLeft = scroll;
            this.subfolderBar.scrollTop = scrollTop;
            if (hadFocus && !source) (Array.from(this.subfolderBar.querySelectorAll<HTMLButtonElement>('.fpv-pin')).find(button => button.dataset.path === (focusedTab ?? this.data.activeSubfolderPath)) ?? this.activePin())?.focus({ preventScroll: true });
        }
        this.subfolderBar.hidden = !this.data.showSubfolderBar || (!order.length && !this.subfolderBar.querySelector('.fpv-drag-source'));
        this.subfolderBar.querySelectorAll<HTMLButtonElement>('.fpv-pin:not(.fpv-drag-source)').forEach((button, index) => {
            const active = button.dataset.path === this.data.activeSubfolderPath;
            button.toggleClass('is-active', active); button.setAttribute('aria-selected', String(active));
            button.tabIndex = active || (!this.data.activeSubfolderPath && index === 0) ? 0 : -1;
        });
        this.applyLayout();
    }
    private selectSubfolder(path: string): void {
        if (this.editor?.busy || this.moving || !this.data.showSubfolderBar || !this.data.activeFolderPath ||
            !directChild(this.data.activeFolderPath, path) || !(this.app.vault.getAbstractFileByPath(path) instanceof TFolder)) return;
        this.plugin.views().forEach(view => view.navigationId++);
        this.creationId++; this.captureScroll(); this.cancelEditor();
        this.data.browseFolderPath = null;
        this.data.activeSubfolderPath = path;
        this.focusedPath = null; this.selectedPaths.clear(); this.selectionAnchor = null;
        this.selectionMode = false;
        this.plugin.persist(); this.plugin.refreshViews();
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
    private updateOverflow(): void {
        for (const bar of [this.pinBar, this.subfolderBar]) {
            const vertical = this.data.layout === 'vertical';
            const scroll = vertical ? bar.scrollTop : bar.scrollLeft;
            const viewport = vertical ? bar.clientHeight : bar.clientWidth;
            const size = vertical ? bar.scrollHeight : bar.scrollWidth;
            bar.toggleClass('has-before', scroll > 1);
            bar.toggleClass('has-after', scroll + viewport < size - 1);
        }
    }
    private selectRegion(path: string): void {
        if (this.editor?.busy || !this.data.pinnedFolders.includes(path)) return;
        this.plugin.views().forEach(view => view.navigationId++);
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
    canBrowseFolder(): boolean { return !!this.tree && !this.closed && !this.moving && !this.editor?.busy; }
    browseFolder(folder: TFolder): boolean {
        if (!this.canBrowseFolder() || this.app.vault.getAbstractFileByPath(folder.path) !== folder) return false;
        const path = folder.isRoot() ? null : folder.path;
        const parent = path ? this.data.pinnedFolders.includes(path) ? path
            : revealZone(this.data.pinnedFolders, this.data.activeFolderPath, path) ?? null : null;
        this.plugin.views().forEach(view => {
            view.captureScroll(); view.creationId++; view.navigationId++; view.cancelEditor(); view.clearFileDrag();
            view.focusedPath = null; view.selectedPaths.clear(); view.selectionAnchor = null; view.selectionMode = false;
        });
        this.data.activeFolderPath = parent;
        this.data.activeSubfolderPath = path && parent && path !== parent && this.data.showSubfolderBar
            ? parent + '/' + path.slice(parent.length + 1).split('/')[0] : null;
        this.data.browseFolderPath = path !== parent && path !== this.data.activeSubfolderPath ? path : null;
        const active = this.app.workspace.getActiveFile();
        if (active && containsPath(path, active.path)) {
            const zone = getZone(this.data);
            zone.expanded = [...new Set([...zone.expanded, ...ancestorPaths(active.path, path)])];
            this.focusedPath = active.path;
        }
        this.plugin.persist(); this.plugin.refreshViews();
        const row = this.focusedPath ? this.rows.get(this.focusedPath) : null;
        if (row) this.revealRow(row);
        this.schedulePinReveal();
        return true;
    }
    captureScroll(): void {
        if (!this.tree || this.renderedZone === null) return;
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
    renderTree(capture = true, editingPath?: string): void {
        if (!this.tree || this.closed || this.editor) return;
        this.validateSubfolder();
        this.renderSubfolders();
        if (capture) this.captureScroll();
        const hadFocus = this.tree.contains(this.contentEl.doc.activeElement);
        const previousIndex = this.visible.findIndex(file => file.path === this.focusedPath);
        this.tree.empty();
        this.rows.clear();
        this.visible = [];
        this.renderedZone = zoneKey(browsingPath(this.data));
        const root = this.rootFolder();
        const hideFolders = this.hidesParentFolders();
        if (root) this.drawChildren(root, 0, new Set(getZone(this.data).expanded), hideFolders, editingPath);
        if (!this.visible.length) this.tree.createDiv({ cls: 'fpv-empty', text: root ? this.t(hideFolders && root.children.some(file => file instanceof TFolder) ? 'parentNotesEmpty' : 'empty') : this.t('missing') });
        const visiblePaths = new Set(this.visible.map(file => file.path));
        this.selectedPaths = new Set([...this.selectedPaths].filter(path => visiblePaths.has(path)));
        if (this.selectionAnchor && !visiblePaths.has(this.selectionAnchor)) this.selectionAnchor = null;
        if (!this.data.pinnedFolders.length) this.tree.createDiv({ cls: 'fpv-empty fpv-hint', text: this.t('pinHint') });
        this.tree.scrollTop = getZone(this.data).scrollTop;
        if (!this.focusedPath || !this.rows.has(this.focusedPath)) {
            const active = this.app.workspace.getActiveFile()?.path;
            this.focusedPath = active && this.rows.has(active) ? active
                : this.visible[Math.max(0, Math.min(previousIndex, this.visible.length - 1))]?.path ?? null;
        }
        this.updateHighlight();
        this.updateSelection();
        this.updateTabStops();
        if (hadFocus) this.focusRow(this.focusedPath, false);
        this.updateToolbar();
        this.refreshGuides();
    }
    private drawChildren(root: TFolder, depth: number, expanded: Set<string>, hideRootFolders = false, editingPath?: string): void {
        const compare = comparator(this.data.sortOrder, this.plugin.language === 'zh' ? 'zh-CN' : 'en');
        const sortInfo = (file: TAbstractFile) => ({ name: file.name, folder: file instanceof TFolder,
            mtime: file instanceof TFile ? file.stat.mtime : 0, ctime: file instanceof TFile ? file.stat.ctime : 0 });
        const stack: { file: TAbstractFile; depth: number; index: number; count: number }[] = [];
        const pushChildren = (folder: TFolder, level: number) => {
            const children = hideRootFolders && folder === root
                ? folder.children.filter(file => !(file instanceof TFolder) || file.path === editingPath)
                : folder.children;
            const sorted = [...children].sort((a, b) => compare(sortInfo(a), sortInfo(b)));
            for (let index = sorted.length - 1; index >= 0; index--)
                stack.push({ file: sorted[index], depth: level, index, count: sorted.length });
        };
        pushChildren(root, depth);
        while (stack.length) {
            const { file, depth: level, index, count } = stack.pop()!;
            this.drawRow(file, level, index, count, expanded.has(file.path));
            if (file instanceof TFolder && expanded.has(file.path)) pushChildren(file, level + 1);
        }
    }
    private drawRow(file: TAbstractFile, depth: number, index: number, count: number, expanded: boolean): void {
        const folder = file instanceof TFolder;
        const row = this.tree.createDiv({ cls: 'tree-item-self fpv-row' + (folder ? ' fpv-folder' : ' fpv-file'),
            attr: { role: 'treeitem', tabindex: '-1', draggable: 'true', 'data-path': file.path, 'aria-level': String(depth + 1),
                'aria-posinset': String(index + 1), 'aria-setsize': String(count) } });
        row.style.setProperty('--fpv-depth', String(depth));
        this.drawGuides(row, depth);
        const arrow = row.createSpan({ cls: 'fpv-arrow', attr: { 'aria-hidden': 'true' } });
        if (folder) {
            setIcon(arrow, 'chevron-right'); row.setAttribute('aria-expanded', String(expanded));
            arrow.addEventListener('click', event => {
                event.stopPropagation();
                if (this.editor) return;
                this.focusedPath = file.path;
                row.focus({ preventScroll: true });
                this.toggleFolder(file.path);
            });
        }
        row.createSpan({ cls: 'fpv-name', text: file instanceof TFile && file.extension.toLowerCase() === 'md' ? file.basename : file.name });
        setTooltip(row, file.path);
        this.rows.set(file.path, row);
        this.visible.push(file);
        row.addEventListener('dragstart', event => {
            if (this.editor || this.moving || !event.dataTransfer) { event.preventDefault(); return; }
            this.clearFileDrag();
            const paths = this.selectedPaths.has(file.path) ? [...this.selectedPaths] : [file.path];
            const elements = paths.map(path => this.rows.get(path)).filter((el): el is HTMLElement => !!el);
            this.beginFileDrag(event, paths, elements);
        });
        row.addEventListener('dragend', () => this.clearFileDrag());
        if (folder) this.attachMoveTarget(row, () => this.app.vault.getAbstractFileByPath(file.path));
        else this.attachMoveTarget(row, () => file.parent, undefined, true);
        row.addEventListener('focus', () => { this.focusedPath = file.path; this.updateTabStops(); });
        row.addEventListener('click', event => {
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
                if (file instanceof TFile) { this.selectOnly(file.path); void this.openFile(file, true); }
                else { this.selectionMode = true; this.toggleSelection(file.path); row.focus({ preventScroll: true }); }
                return;
            }
            this.selectOnly(file.path);
            if (folder) { row.focus({ preventScroll: true }); this.toggleFolder(file.path); }
            else if (file instanceof TFile) void this.openFile(file);
        });
        row.addEventListener('auxclick', event => {
            if (event.button === 1 && file instanceof TFile) { event.preventDefault(); void this.openFile(file, true); }
        });
        row.addEventListener('contextmenu', event => {
            event.preventDefault(); event.stopPropagation();
            if (!this.selectedPaths.has(file.path)) this.selectOnly(file.path);
            this.focusedPath = file.path;
            row.focus({ preventScroll: true });
            this.fileMenu(file).showAtMouseEvent(event);
        });
    }
    private drawGuides(row: HTMLElement, depth: number): void {
        for (let level = 0; level < depth; level++) {
            const guide = row.createSpan({ cls: 'fpv-guide', attr: { 'aria-hidden': 'true' } });
            guide.style.setProperty('--fpv-guide-level', String(level));
        }
    }
    private onResolutionChange = (): void => { this.watchResolution(); this.refreshGuides(); };
    private watchResolution(): void {
        this.resolutionQuery?.removeEventListener('change', this.onResolutionChange);
        if (typeof this.contentEl.win.matchMedia !== 'function') return;
        this.resolutionQuery = this.contentEl.win.matchMedia(`(resolution: ${this.contentEl.win.devicePixelRatio}dppx)`);
        this.resolutionQuery.addEventListener('change', this.onResolutionChange);
    }
    refreshGuides(): void {
        if (this.closed || !this.tree) return;
        if (this.guideFrame !== undefined) this.contentEl.win.cancelAnimationFrame(this.guideFrame);
        this.guideFrame = this.contentEl.win.requestAnimationFrame(() => {
            this.guideFrame = undefined;
            const guides = this.tree.querySelectorAll<HTMLElement>('.fpv-guide');
            if (!guides.length) return;
            const first = this.tree.querySelector<HTMLElement>('.fpv-row[aria-level="1"]');
            const nested = this.tree.querySelector<HTMLElement>('.fpv-row[aria-level="2"]');
            const visible = this.tree.querySelector<HTMLElement>('.fpv-row:not([hidden]), .fpv-editor-row');
            if (!first || !visible || !visible.getBoundingClientRect().width) return;
            const win = this.contentEl.win;
            const padding = parseFloat(win.getComputedStyle(first).paddingLeft);
            const indent = nested ? parseFloat(win.getComputedStyle(nested).paddingLeft) - padding : 20;
            if (!Number.isFinite(padding) || !Number.isFinite(indent)) return;
            const ratio = win.devicePixelRatio || 1, origin = visible.getBoundingClientRect().left;
            // One physical pixel at every depth, with each left edge snapped to the same pixel grid.
            this.tree.style.setProperty('--fpv-guide-width', `${1 / ratio}px`);
            for (const guide of Array.from(guides)) {
                const level = Number(guide.style.getPropertyValue('--fpv-guide-level'));
                guide.style.left = `${Math.round((origin + padding + 7 + level * indent) * ratio) / ratio - origin}px`;
            }
        });
    }
    private beginFileDrag(event: DragEvent, paths: string[], elements: HTMLElement[]): void {
        if (!event.dataTransfer) return;
        this.fileDrag = paths;
        event.dataTransfer.setData('application/x-folder-pin-view', paths[0]);
        event.dataTransfer.effectAllowed = 'move';
        const files = paths.map(path => this.app.vault.getAbstractFileByPath(path))
            .filter((entry): entry is TAbstractFile => entry !== null);
        try { this.endNativeDrag = startNativeDrag(this.app, event, files, elements); }
        catch (error) { this.clearFileDrag(); event.preventDefault(); this.reportError(error); return; }
        if (!this.endNativeDrag) new Notice(this.t('nativeDragUnavailable'));
        elements.forEach(el => el.addClass('is-dragging'));
    }
    private subfolderDragSource(): { parent: string; path: string } | null {
        return this.plugin.views().find(view => view.subfolderDrag && view.fileDrag)?.subfolderDrag ?? null;
    }
    private subfolderDropEdge(event: DragEvent, button: HTMLElement, parent: string, path: string): 'before' | 'after' | null {
        const source = this.subfolderDragSource();
        if (!source || source.parent !== parent || source.path === path) return null;
        const rect = button.getBoundingClientRect();
        const vertical = this.data.layout === 'vertical';
        const size = vertical ? rect.height : rect.width;
        if (size <= 0) return null;
        const position = (vertical ? event.clientY - rect.top : event.clientX - rect.left);
        const edge = Math.min(vertical ? 8 : 20, size * .25);
        return position < edge ? 'before' : position > size - edge ? 'after' : null;
    }
    private showDragHint(event: DragEvent, text: string): void {
        if (this.dragHint.textContent !== text) this.dragHint.setText(text);
        this.dragHint.hidden = false;
        this.dragHint.style.left = `${Math.max(8, Math.min(event.clientX + 14, this.contentEl.win.innerWidth - this.dragHint.offsetWidth - 8))}px`;
        this.dragHint.style.top = `${Math.max(8, Math.min(event.clientY + 18, this.contentEl.win.innerHeight - this.dragHint.offsetHeight - 8))}px`;
    }
    private clearDropRows(): void {
        for (const row of this.dropRows) row.removeClass('fpv-drop-group', 'fpv-drop-first', 'fpv-drop-last');
        this.dropRows = [];
    }
    private highlightDropFolder(folder: TFolder): void {
        const start = this.rows.get(folder.path);
        if (!start) return;
        for (let row: HTMLElement | null = start; row?.dataset.path &&
            containsPath(folder.path, row.dataset.path); row = row.nextElementSibling as HTMLElement | null) {
            this.dropRows.push(row);
            row.addClass('fpv-drop-group');
        }
        start.addClass('fpv-drop-first');
        this.dropRows[this.dropRows.length - 1]?.addClass('fpv-drop-last');
    }
    private clearFileDrag(): void {
        this.dropPreview = undefined;
        this.clearDropRows();
        this.cancelDragHover();
        this.cancelFolderHover();
        this.stopDragScroll();
        this.endNativeDrag?.();
        this.endNativeDrag = null;
        this.fileDrag = null;
        this.subfolderDrag = null;
        this.dragPath = null;
        if (this.dragHint) this.dragHint.hidden = true;
        this.contentEl.querySelectorAll('.fpv-drop-target, .fpv-drop-invalid, .is-dragging, .fpv-insert-before, .fpv-insert-after, .drag-over')
            .forEach(el => el.classList.remove('fpv-drop-target', 'fpv-drop-invalid', 'is-dragging', 'fpv-insert-before', 'fpv-insert-after', 'drag-over'));
        const retainedSource = this.subfolderBar?.querySelector('.fpv-drag-source');
        if (retainedSource) { retainedSource.remove(); this.subfolderSignature = ''; }
        if (this.dragPreviewParent !== null) {
            this.dragPreviewParent = null;
            this.pinBar.querySelectorAll('.is-drag-preview').forEach(el => el.classList.remove('is-drag-preview'));
            if (!this.closed) this.renderSubfolders();
        } else if (retainedSource && !this.closed) this.renderSubfolders();
    }
    private moveDragPaths(): string[] | null {
        if (this.closed || this.moving || this.editor || this.dragPath) return null;
        return this.fileDrag ?? nativeDragPaths(this.app);
    }
    private cancelDragHover(): void {
        if (this.hoverTimer !== undefined) this.contentEl.win.clearTimeout(this.hoverTimer);
        this.hoverTimer = undefined;
        this.hoverParent = null;
    }
    private cancelFolderHover(): void {
        if (this.folderHoverTimer !== undefined) this.contentEl.win.clearTimeout(this.folderHoverTimer);
        this.folderHoverTimer = undefined; this.hoverFolder = null;
    }
    private previewFolder(folder: TFolder): void {
        if (this.hoverFolder === folder.path) return;
        this.cancelFolderHover();
        const row = this.rows.get(folder.path);
        if (!row || row.getAttribute('aria-expanded') === 'true') return;
        this.hoverFolder = folder.path;
        this.folderHoverTimer = this.contentEl.win.setTimeout(() => {
            this.folderHoverTimer = undefined; this.hoverFolder = null;
            const paths = this.moveDragPaths();
            if (!paths || this.rows.get(folder.path) !== row) return;
            const plan = planMove(this.app.vault, paths, folder);
            if (plan.error || !plan.moves.length) return;
            const zone = getZone(this.data);
            zone.expanded = [...new Set([...zone.expanded, folder.path])];
            const next = row.nextSibling, previousLength = this.visible.length;
            // Insert only new rows; rebuilding the tree would detach the browser's drag source.
            this.drawChildren(folder, Number(row.style.getPropertyValue('--fpv-depth')) + 1, new Set(zone.expanded));
            for (const file of this.visible.slice(previousLength)) this.tree.insertBefore(this.rows.get(file.path)!, next);
            const byPath = new Map(this.visible.map(file => [file.path, file]));
            this.visible = Array.from(this.tree.querySelectorAll<HTMLElement>('.fpv-row')).map(el => byPath.get(el.dataset.path!)!);
            row.setAttribute('aria-expanded', 'true');
            if (this.dropRows[0] === row) {
                this.clearDropRows();
                this.highlightDropFolder(folder);
            }
            this.updateHighlight(); this.updateSelection(); this.updateTabStops(); this.updateToolbar();
            this.refreshGuides();
            this.plugin.persist();
        }, 550);
    }
    private previewParent(path: string): void {
        if (this.hoverParent === path) return;
        if (!this.data.showSubfolderBar || (this.dragPreviewParent ?? this.data.activeFolderPath) === path) {
            this.cancelDragHover(); return;
        }
        this.cancelDragHover();
        this.hoverParent = path;
        this.hoverTimer = this.contentEl.win.setTimeout(() => {
            this.hoverTimer = undefined;
            this.hoverParent = null;
            if (!this.moveDragPaths() || !this.data.pinnedFolders.includes(path) ||
                !(this.app.vault.getAbstractFileByPath(path) instanceof TFolder)) return;
            // Preview only the shortcuts. Rebuilding the source tree mid-drag
            // detaches its native drag source and can cancel the browser drag.
            this.dragPreviewParent = path === this.data.activeFolderPath ? null : path;
            this.pinBar.querySelectorAll<HTMLElement>('.fpv-pin').forEach(button =>
                button.toggleClass('is-drag-preview', button.dataset.path === this.dragPreviewParent));
            this.renderSubfolders();
        }, 550);
    }
    private stopDragScroll(): void {
        this.dragScroll = null;
        if (this.dragScrollFrame !== undefined) this.contentEl.win.cancelAnimationFrame(this.dragScrollFrame);
        this.dragScrollFrame = undefined;
    }
    private scrollDuringDrag(bar: HTMLElement, event: DragEvent): void {
        if (!this.moveDragPaths() && !this.dragPath && !this.subfolderDrag) return;
        this.dragScroll = { bar, x: event.clientX, y: event.clientY };
        if (this.dragScrollFrame !== undefined) return;
        const tick = () => {
            this.dragScrollFrame = undefined;
            const state = this.dragScroll;
            if (!state || this.closed) return;
            const vertical = state.bar === this.tree || this.data.layout === 'vertical';
            const rect = state.bar.getBoundingClientRect();
            const position = vertical ? state.y : state.x;
            const start = vertical ? rect.top : rect.left;
            const end = vertical ? rect.bottom : rect.right;
            const edge = Math.min(28, (end - start) / 3);
            const delta = edge > 0 && position < start + edge ? -Math.ceil((start + edge - position) / edge * 10)
                : edge > 0 && position > end - edge ? Math.ceil((position - end + edge) / edge * 10) : 0;
            if (!delta) return;
            if (vertical) state.bar.scrollTop += delta; else state.bar.scrollLeft += delta;
            this.updateOverflow();
            this.dragScrollFrame = this.contentEl.win.requestAnimationFrame(tick);
        };
        this.dragScrollFrame = this.contentEl.win.requestAnimationFrame(tick);
    }
    private attachMoveTarget(element: HTMLElement, getTarget: () => TAbstractFile | null, parentPath?: string, content = false): void {
        const accepts = (event: DragEvent, paths: string[]) => !content ||
            (!this.editor && (element !== this.tree || event.target === this.tree ||
                (event.target as Element | null)?.closest('.fpv-empty')) &&
                paths.every(path => this.app.vault.getAbstractFileByPath(path) instanceof TFile));
        element.addEventListener('dragover', event => {
            const paths = this.moveDragPaths();
            if (!paths || !accepts(event, paths)) return;
            event.preventDefault();
            event.stopPropagation();
            if (content) this.cancelFolderHover();
            if (element !== this.tree) this.tree.removeClass('fpv-drop-target', 'fpv-drop-invalid');
            const target = getTarget();
            const key = JSON.stringify([this.plugin.vaultRevision, paths]);
            if (target instanceof TFolder && (this.dropPreview?.key !== key || this.dropPreview.target !== target)) {
                this.dropPreview = { key, target, plan: planMove(this.app.vault, paths, target) };
            }
            const plan = target instanceof TFolder ? this.dropPreview!.plan : null;
            const valid = !!plan && !plan.error && plan.moves.length > 0;
            const folderRow = target instanceof TFolder ? this.rows.get(target.path) : undefined;
            if (!valid || !folderRow || this.dropRows[0] !== folderRow || !element.classList.contains('fpv-row')) {
                this.clearDropRows();
                if (valid && target instanceof TFolder && element.classList.contains('fpv-row')) this.highlightDropFolder(target);
            }
            element.toggleClass('fpv-drop-target', valid && !this.dropRows.length && (!content || element === this.tree));
            element.toggleClass('fpv-drop-invalid', !content && (!plan || !!plan.error));
            if (event.dataTransfer) event.dataTransfer.dropEffect = plan && !plan.error && plan.moves.length ? 'move' : 'none';
            this.showDragHint(event, !plan ? this.t('missing') : plan.error ? this.t(plan.error)
                : !plan.moves.length ? this.t('sameFolder') : `${this.t('moveTo')}: ${target!.path}`);
            if (parentPath) this.previewParent(parentPath);
            if (!content && element.classList.contains('fpv-row') && target instanceof TFolder && plan && !plan.error && plan.moves.length) this.previewFolder(target);
            const bar = element.closest<HTMLElement>('.fpv-bar');
            this.scrollDuringDrag(bar ?? this.tree, event);
        });
        element.addEventListener('dragleave', event => {
            if (event.relatedTarget && element.contains(event.relatedTarget as Node)) return;
            if (this.hoverParent === parentPath) this.cancelDragHover();
            if (this.hoverFolder === element.dataset.path) this.cancelFolderHover();
            element.removeClass('fpv-drop-target', 'fpv-drop-invalid', 'fpv-insert-before', 'fpv-insert-after');
            const next = event.relatedTarget as HTMLElement | null;
            if (!next || !this.dropRows.some(row => row.contains(next))) this.clearDropRows();
            this.dragHint.hidden = true;
        });
        element.addEventListener('drop', event => {
            const paths = this.moveDragPaths();
            if (!paths || !accepts(event, paths)) return;
            event.preventDefault();
            event.stopPropagation();
            const target = getTarget();
            const destinationRegion = this.dragPreviewParent;
            // The move can refresh and detach the source row in another pane.
            // Release every FPV source before the first vault mutation.
            this.plugin.views().forEach(view => view.clearFileDrag());
            if (!(target instanceof TFolder)) { this.reportError(this.t('missing')); return; }
            void this.moveToFolder(paths, target, destinationRegion);
        });
    }
    private async moveToFolder(paths: string[], target: TFolder, preferredRegion: string | null = null): Promise<void> {
        if (this.moving || this.closed) return;
        const plan = planMove(this.app.vault, paths, target);
        if (plan.error) { this.reportError(this.t(plan.error)); return; }
        if (!plan.moves.length) return;
        this.moving = true;
        this.plugin.beginMoveBatch();
        // Track user navigation separately from path changes caused by the move itself.
        const navigationId = this.navigationId;
        const originParent = this.data.activeFolderPath ? this.app.vault.getAbstractFileByPath(this.data.activeFolderPath) : null;
        let completed = 0;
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
                this.plugin.recordMoveDestination(target.path);
            }
            if (this.closed || this.navigationId !== navigationId || this.data.activeFolderPath !== (originParent?.path ?? null)) return;
            const region = this.data.pinnedFolders.includes(target.path) ? target.path
                : preferredRegion && this.data.pinnedFolders.includes(preferredRegion) && containsPath(preferredRegion, target.path)
                    ? preferredRegion : this.data.activeFolderPath;
            if (this.data.pinnedFolders.includes(target.path) || region !== this.data.activeFolderPath) {
                this.captureScroll(); this.data.browseFolderPath = null;
            }
            if (region !== this.data.activeFolderPath) {
                this.captureScroll();
                this.data.activeFolderPath = region;
                this.data.activeSubfolderPath = null;
            }
            const child = region && directChild(region, target.path) ? target.path
                : !this.data.showParentFolders && !this.data.browseFolderPath
                    ? this.containingSubfolder(region, target.path) : null;
            if (this.data.showSubfolderBar && child) {
                this.captureScroll(); this.data.activeSubfolderPath = child;
            } else if (!containsPath(browsingPath(this.data), target.path)) {
                this.captureScroll(); this.data.activeSubfolderPath = null;
            }
            const root = browsingPath(this.data);
            if (containsPath(root, target.path)) {
                const zone = getZone(this.data);
                zone.expanded = [...new Set([...zone.expanded, ...ancestorPaths(plan.moves[0].path, root), ...(target.path !== root ? [target.path] : [])])];
                this.focusedPath = plan.moves[0].path;
                this.selectedPaths = new Set(plan.moves.map(move => move.path));
                this.selectionAnchor = plan.moves[0].path;
            }
            this.plugin.persist();
        } catch (error) {
            this.reportError(this.t('moveProgress') + `: ${completed}/${plan.moves.length}. ` + (error instanceof Error ? error.message : String(error)));
        } finally {
            this.moving = false;
            this.plugin.endMoveBatch();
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
    private toggleAll(): void {
        if (this.editor) return;
        const zone = getZone(this.data);
        if (zone.expanded.length) zone.expanded = [];
        else {
            const root = this.rootFolder();
            const stack = root ? [...root.children] : [];
            while (stack.length) {
                const file = stack.pop();
                if (file instanceof TFolder) { zone.expanded.push(file.path); for (const child of file.children) stack.push(child); }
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
        if (this.data.autoReveal && !this.editor) this.revealActive();
    }
    revealActive(): void {
        const file = this.app.workspace.getActiveFile();
        if (!file || this.editor || this.closed) return;
        const inTemporaryFolder = !!this.data.browseFolderPath && containsPath(this.data.browseFolderPath, file.path);
        const target = inTemporaryFolder ? this.data.activeFolderPath : revealZone(this.data.pinnedFolders, this.data.activeFolderPath, file.path);
        if (target === undefined) return;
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
        if (switched) this.plugin.views().forEach(view => view.navigationId++);
        const zone = getZone(this.data);
        const expanded = new Set(zone.expanded);
        const size = expanded.size;
        ancestorPaths(file.path, root).forEach(path => expanded.add(path));
        zone.expanded = [...expanded];
        if (switched || size !== expanded.size || this.renderedZone !== zoneKey(root)) {
            this.renderPins();
            this.renderTree(!switched);
        }
        if (switched) this.plugin.views().forEach(view => { if (view !== this) view.sync(); });
        this.updateHighlight();
        const row = this.rows.get(file.path);
        if (row) this.revealRow(row);
        this.lastActive = file.path;
        this.plugin.persist();
    }
    private updateHighlight(): void {
        const path = this.app.workspace.getActiveFile()?.path;
        this.rows.forEach((row, rowPath) => {
            row.toggleClass('is-active', rowPath === path);
        });
    }
    private updateTabStops(): void {
        this.tree.tabIndex = this.rows.size ? -1 : 0;
        this.rows.forEach((row, path) => { row.tabIndex = path === this.focusedPath ? 0 : -1; });
    }
    private revealRow(row: HTMLElement): void {
        const viewport = this.tree.getBoundingClientRect();
        const rect = row.getBoundingClientRect();
        if (rect.top < viewport.top) this.tree.scrollTop -= viewport.top - rect.top;
        else if (rect.bottom > viewport.bottom) this.tree.scrollTop += rect.bottom - viewport.bottom;
        this.captureScroll();
    }
    private focusRow(path: string | null, reveal = true): void {
        this.focusedPath = path;
        this.updateTabStops();
        const row = path ? this.rows.get(path) : null;
        (row ?? this.tree).focus({ preventScroll: true });
        if (row && reveal) this.revealRow(row);
    }
    private updateSelection(): void {
        this.rows.forEach((row, path) => {
            const selected = this.selectedPaths.has(path);
            row.toggleClass('is-selected', selected);
            row.setAttribute('aria-selected', String(selected));
        });
        this.updateSelectionBar();
    }
    private selectOnly(path: string): void {
        this.selectedPaths = new Set([path]);
        this.selectionAnchor = path;
        this.updateSelection();
    }
    private toggleSelection(path: string): void {
        if (this.selectedPaths.has(path)) this.selectedPaths.delete(path);
        else this.selectedPaths.add(path);
        this.selectionAnchor = path;
        this.updateSelection();
    }
    private selectRange(path: string, add = false): void {
        const end = this.visible.findIndex(file => file.path === path);
        const start = this.visible.findIndex(file => file.path === this.selectionAnchor);
        if (start < 0 || end < 0) { this.selectOnly(path); return; }
        const selected = add ? new Set(this.selectedPaths) : new Set<string>();
        for (let index = Math.min(start, end); index <= Math.max(start, end); index++) selected.add(this.visible[index].path);
        this.selectedPaths = selected;
        this.updateSelection();
    }
    private onTreeKey(event: KeyboardEvent): void {
        if (this.editor || event.isComposing) return;
        if (event.key === 'Escape') {
            event.preventDefault(); this.toggleSelectionMode(false); return;
        }
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
            event.preventDefault();
            this.selectionMode = true;
            this.selectedPaths = new Set(this.visible.map(file => file.path));
            this.updateSelection(); return;
        }
        const index = this.visible.findIndex(file => file.path === this.focusedPath);
        const file = this.visible[index];
        if (!file) return;
        let target: TAbstractFile | undefined;
        switch (event.key) {
            case 'ArrowDown': target = this.visible[Math.min(index + 1, this.visible.length - 1)]; break;
            case 'ArrowUp': target = this.visible[Math.max(index - 1, 0)]; break;
            case 'Home': target = this.visible[0]; break;
            case 'End': target = this.visible[this.visible.length - 1]; break;
            case 'ArrowRight':
                if (file instanceof TFolder) {
                    if (!getZone(this.data).expanded.includes(file.path)) this.toggleFolder(file.path, true);
                    else if (this.visible[index + 1]?.parent === file) target = this.visible[index + 1];
                }
                break;
            case 'ArrowLeft':
                if (file instanceof TFolder && getZone(this.data).expanded.includes(file.path)) this.toggleFolder(file.path, false);
                else if (file.parent && this.rows.has(file.parent.path)) target = file.parent;
                break;
            case 'Enter':
                if (this.selectionMode && !(event.ctrlKey || event.metaKey)) this.toggleSelection(file.path);
                else if (file instanceof TFile) void this.openFile(file, event.ctrlKey || event.metaKey);
                else this.toggleFolder(file.path);
                break;
            case ' ': if (this.selectionMode) this.toggleSelection(file.path); else return; break;
            case 'F2': this.startRename(file); break;
            case 'ContextMenu': this.showKeyboardMenu(file); break;
            case 'F10': if (event.shiftKey) this.showKeyboardMenu(file); else return; break;
            default: return;
        }
        event.preventDefault();
        if (target) {
            if (event.shiftKey) this.selectRange(target.path, event.ctrlKey || event.metaKey);
            else if (!this.selectionMode) this.selectOnly(target.path);
            this.focusRow(target.path);
        }
    }
    private showKeyboardMenu(file: TAbstractFile): void {
        const rect = this.rows.get(file.path)?.getBoundingClientRect();
        if (!this.selectedPaths.has(file.path)) this.selectOnly(file.path);
        if (rect) this.fileMenu(file).showAtPosition({ x: rect.left + 24, y: rect.bottom });
    }
    private async openFile(file: TFile, newTab = false): Promise<void> {
        try { await this.app.workspace.getLeaf(newTab ? 'tab' : false).openFile(file); }
        catch (error) { this.reportError(error); }
    }
    private creationMenu(menu: Menu, parent: string): Menu {
        return menu.addItem(item => item.setTitle(this.t('newNote')).setSection('action').setIcon('square-pen').onClick(() => { void this.startCreate(false, parent); }))
            .addItem(item => item.setTitle(this.t('newFolder')).setSection('action').setIcon('folder-plus').onClick(() => { void this.startCreate(true, parent); }));
    }
    private fileMenu(file: TAbstractFile, contextSelection = true): Menu {
        const menu = new Menu();
        const selected = contextSelection && this.selectedPaths.size > 1 && this.selectedPaths.has(file.path);
        if (selected) {
            // Snapshot the selection: opening a modal or a later click must not change this operation.
            const paths = [...this.selectedPaths];
            const filePaths = paths.filter(path => this.app.vault.getAbstractFileByPath(path) instanceof TFile);
            if (filePaths.length) menu.addItem(item => item.setTitle(`${this.t('openSelected')} (${filePaths.length})`).setIcon('files')
                .onClick(() => { void this.openSelected(filePaths); }));
            menu.addItem(item => item.setTitle(this.t('moveSelected') + ` (${paths.length})…`).setIcon('folder-input')
                .onClick(() => {
                    new MoveFolderModal(this.app, paths, this.t('vault'), this.t('chooseFolder'),
                        target => { void this.moveToFolder(paths, target); }, this.data.recentMoveFolders).open();
                }));
            menu.addItem(item => item.setTitle(this.t('deleteSelected') + ` (${this.selectedPaths.size})`).setIcon('trash-2').setWarning(true)
                .onClick(() => { void this.deleteSelected(paths); }));
            const files = paths.map(path => this.app.vault.getAbstractFileByPath(path)).filter((item): item is TAbstractFile => item !== null);
            this.app.workspace.trigger('files-menu', menu, files, FILE_MENU_SOURCE);
            return this.selectionMenu(menu);
        }
        if (file instanceof TFolder) {
            this.creationMenu(menu, file.path);
            // Let native/core/third-party creation actions join the leading action section.
            this.plugin.extendFileMenu(menu, file);
            menu.addSeparator();
            const pinned = this.data.pinnedFolders.includes(file.path);
            menu.addItem(item => item.setTitle(this.t(pinned ? 'unpin' : 'pin')).setIcon(pinned ? 'pin-off' : 'pin')
                .onClick(() => { void this.plugin.setPinned(file.path, !pinned); }));
        } else if (file instanceof TFile) {
            menu.addItem(item => item.setTitle(this.t('openTab')).setIcon('file-plus').onClick(() => { void this.openFile(file, true); }));
        }
        menu.addSeparator();
        menu.addItem(item => item.setTitle(this.t('moveItem') + '…').setIcon('folder-input').onClick(() => {
            new MoveFolderModal(this.app, [file.path], this.t('vault'), this.t('chooseFolder'),
                target => { void this.moveToFolder([file.path], target); }, this.data.recentMoveFolders).open();
        }));
        menu.addItem(item => item.setTitle(this.t('rename')).setIcon('pencil').onClick(() => this.startRename(file)));
        menu.addItem(item => item.setTitle(this.t('delete')).setIcon('trash-2').setWarning(true).onClick(() => { void this.deleteFile(file); }));
        if (!(file instanceof TFolder)) this.plugin.extendFileMenu(menu, file);
        return contextSelection ? this.selectionMenu(menu) : menu;
    }
    private async openSelected(paths: string[]): Promise<void> {
        for (const path of paths) {
            const file = this.app.vault.getAbstractFileByPath(path);
            if (file instanceof TFile) await this.openFile(file, true);
        }
    }
    private async deleteFile(file: TAbstractFile): Promise<void> {
        if (this.deletingPaths.has(file.path)) return;
        this.deletingPaths.add(file.path);
        try {
            if (this.app.vault.getAbstractFileByPath(file.path) !== file) throw new Error(this.t('missing'));
            await this.app.fileManager.promptForDeletion(file);
        } catch (error) { this.reportError(error); }
        finally { this.deletingPaths.delete(file.path); }
    }
    private async deleteSelected(paths = [...this.selectedPaths]): Promise<void> {
        for (const path of paths) {
            // Deleting a selected folder also removes selected descendants.
            if (paths.some(other => other !== path && containsPath(other, path))) continue;
            const file = this.app.vault.getAbstractFileByPath(path);
            if (file) await this.deleteFile(file);
        }
    }
    private reportError(error: unknown): void {
        new Notice(this.t('operationFailed') + ': ' + (error instanceof Error ? error.message : String(error)));
    }
    private async startCreate(folder: boolean, parentPath: string): Promise<void> {
        if (this.closed || this.editor?.busy) return;
        this.cancelEditor();
        if ((this.hidesParentFolders() || !containsPath(browsingPath(this.data), parentPath)) &&
            this.data.activeFolderPath && directChild(this.data.activeFolderPath, parentPath))
            this.selectSubfolder(parentPath);
        this.renderTree();
        const parent = !parentPath || parentPath === '/' ? this.app.vault.getRoot() : this.app.vault.getAbstractFileByPath(parentPath);
        if (!(parent instanceof TFolder)) { this.reportError(this.t('missing')); return; }
        if (!containsPath(browsingPath(this.data), parent.path === '/' ? '' : parent.path)) return;
        const id = ++this.creationId;
        const region = browsingPath(this.data);
        try {
            const created = await createUntitled(this.app.vault, parent, folder, this.t(folder ? 'untitledFolder' : 'untitled'));
            // A completed write must not pull the user back after they moved on.
            if (this.closed || id !== this.creationId || region !== browsingPath(this.data)) return;
            if (this.app.vault.getAbstractFileByPath(created.path) !== created || !containsPath(region, created.path)) return;
            const zone = getZone(this.data);
            zone.expanded = [...new Set([...zone.expanded, ...ancestorPaths(created.path, region)])];
            this.focusedPath = created.path;
            this.renderTree();
            const row = this.rows.get(created.path);
            if (row) this.revealRow(row);
            this.plugin.persist();
            if (created instanceof TFile) {
                const leaf = this.app.workspace.getLeaf(false);
                this.openingPath = created.path;
                try {
                    await leaf.openFile(created, {
                        active: true, state: { mode: 'source' }, eState: { rename: 'all' },
                    });
                    if (id === this.creationId && this.app.workspace.getActiveFile() === created) {
                        // The view may focus the body while finishing the open transition.
                        leaf.setEphemeralState({ rename: 'all' });
                    }
                } finally {
                    this.openingPath = null;
                }
            } else this.startRename(created);
        } catch (error) {
            this.reportError(error);
        }
    }
    private startRename(file: TAbstractFile): void {
        if (this.editor?.busy) return;
        this.creationId++;
        this.cancelEditor();
        if (!this.rows.has(file.path) && this.data.activeFolderPath && directChild(this.data.activeFolderPath, file.path)) {
            this.captureScroll(); this.data.activeSubfolderPath = null; this.data.browseFolderPath = null; this.plugin.persist();
        }
        this.renderTree(true, file.path);
        const row = this.rows.get(file.path);
        if (!row) return;
        const host = this.tree.createDiv('fpv-editor-row');
        host.style.setProperty('--fpv-depth', row.style.getPropertyValue('--fpv-depth'));
        this.drawGuides(host, Number(row.style.getPropertyValue('--fpv-depth')));
        row.after(host);
        row.hidden = true;
        const initial = file instanceof TFile && file.extension ? file.basename : file.name;
        this.beginEditor(host, initial, async value => {
            if (this.app.vault.getAbstractFileByPath(file.path) !== file) throw new Error(this.t('missing'));
            const path = entryPath(file.parent?.path ?? '', value, file instanceof TFile ? file.extension : '');
            if (path === file.path) return;
            const existing = this.app.vault.getAbstractFileByPath(path);
            if (existing && existing !== file) throw new Error(this.t('exists'));
            await this.app.fileManager.renameFile(file, path);
            this.focusedPath = path;
        });
        this.refreshGuides();
    }
    private beginEditor(host: HTMLElement, initial: string, action: (value: string) => Promise<void>): void {
        const input = host.createEl('input', { cls: 'fpv-input', type: 'text', value: initial,
            attr: { 'aria-label': this.t('rename'), spellcheck: 'false' } });
        this.tree.querySelectorAll<HTMLElement>('.fpv-empty').forEach(el => { el.hidden = true; });
        const error = host.createDiv({ cls: 'fpv-input-message', text: this.t('editHint'), attr: { role: 'status', 'aria-live': 'polite' } });
        const editor: EditorState = { el: host, input, busy: false, commit: async () => {
            if (editor.busy || this.editor !== editor) return;
            const value = input.value.trim();
            if (!validName(value)) {
                error.setText(this.t('invalidName')); input.setAttribute('aria-invalid', 'true'); input.focus(); return;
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
                error.setText(this.t('operationFailed') + ': ' + (failure instanceof Error ? failure.message : String(failure)));
                input.setAttribute('aria-invalid', 'true'); input.focus();
            }
        } };
        this.editor = editor;
        input.addEventListener('keydown', event => {
            event.stopPropagation();
            if (event.isComposing || composing) return;
            if (event.key === 'Enter') { event.preventDefault(); void editor.commit(); }
            else if (event.key === 'Escape' && !editor.busy) {
                event.preventDefault(); this.cancelEditor(); this.renderTree(); this.focusRow(this.focusedPath, false);
            }
        });
        let composing = false;
        input.addEventListener('compositionstart', () => { composing = true; });
        input.addEventListener('compositionend', () => { composing = false; });
        // Leaving the editor cancels only the rename; the existing item is retained.
        input.addEventListener('input', () => { input.removeAttribute('aria-invalid'); error.setText(this.t('editHint')); });
        input.focus({ preventScroll: true });
        input.select();
        this.revealRow(host);
    }
    private cancelEditor(): void {
        if (!this.editor) return;
        this.editor.el.remove();
        this.editor = null;
    }
}
