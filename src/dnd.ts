import { App, Notice, TAbstractFile, TFolder } from 'obsidian';
import { containsPath, PluginData, zoneKey } from './model';
import type { TextKey } from './i18n';
import { planMove } from './move';
import { importExternalFiles, nativeDragPaths, startNativeDrag } from './native';

export interface DragHost {
    app: App;
    data(): PluginData;
    vaultRevision(): number;
    contentEl(): HTMLElement;
    parentRow(): HTMLElement;
    pinBar(): HTMLElement;
    subfolderBar(): HTMLElement;
    tree(): HTMLElement;
    rows(): Map<string, HTMLElement>;
    isBusy(): boolean;
    isClosed(): boolean;
    t(key: TextKey): string;
    reportError(error: unknown): void;
    views(): { drag: DragController }[];
    rootFolder(): TFolder | null;
    canDropInTree(): boolean;
    renderPins(): void;
    renderSubfolders(): void;
    expandFolderPreview(folder: TFolder, onHighlightRefresh: () => void): void;
    moveToFolder(paths: string[], target: TFolder, preferredRegion?: string | null): Promise<void>;
    pinFolder(path: string): Promise<void>;
    persist(): void;
    renderTree(capture?: boolean): void;
    runBatch<T>(fn: () => Promise<T>): Promise<T>;
}

export class DragController {
    private dropPreview?: { key: string; target: TFolder; plan: ReturnType<typeof planMove> };
    private dropRows: HTMLElement[] = [];
    private hoverTimer: number | undefined;
    private hoverParent: string | null = null;
    private folderHoverTimer: number | undefined;
    private hoverFolder: string | null = null;
    private dragScrollFrame: number | undefined;
    private dragScroll: { bar: HTMLElement; x: number; y: number } | null = null;
    private pinDragPath: string | null = null;
    private fileDrag: string[] | null = null;
    private endNativeDrag: (() => void) | null = null;

    dragPreviewParent: string | null = null;
    subfolderDrag: { parent: string; path: string } | null = null;

    constructor(private host: DragHost) {}

    hasSubfolderDrag(): boolean {
        return !!(this.subfolderDrag && this.fileDrag);
    }

    private isVertical(bar: HTMLElement): boolean {
        return bar === this.host.tree() || this.host.data().layout === 'vertical';
    }

    private midpointEdge(event: DragEvent, button: HTMLElement): 'before' | 'after' {
        const rect = button.getBoundingClientRect();
        const vertical = this.host.data().layout === 'vertical';
        const size = vertical ? rect.height : rect.width;
        const pos = vertical ? event.clientY - rect.top : event.clientX - rect.left;
        return size > 0 && pos > size / 2 ? 'after' : 'before';
    }

    private isExternalFiles(event: DragEvent): boolean {
        if (this.moveDragPaths() || this.pinDragPath) return false;
        const types = event.dataTransfer?.types;
        if (!types) return false;
        return Array.from(types).includes('Files');
    }

    moveDragPaths(): string[] | null {
        if (this.host.isBusy() || this.pinDragPath) return null;
        return this.fileDrag ?? nativeDragPaths(this.host.app);
    }

    subfolderDragSource(): { parent: string; path: string } | null {
        return this.host.views().find(v => v.drag.subfolderDrag && v.drag.fileDrag)?.drag.subfolderDrag ?? null;
    }

    beginFileDrag(event: DragEvent, paths: string[], elements: HTMLElement[]): void {
        if (!event.dataTransfer) return;
        this.fileDrag = paths;
        event.dataTransfer.setData('application/x-folder-pin-view', paths[0]);
        event.dataTransfer.effectAllowed = 'move';
        const files = paths
            .map(path => this.host.app.vault.getAbstractFileByPath(path))
            .filter((entry): entry is TAbstractFile => entry !== null);
        try {
            this.endNativeDrag = startNativeDrag(this.host.app, event, files, elements);
        } catch (error) {
            this.clear();
            event.preventDefault();
            this.host.reportError(error);
            return;
        }
        if (!this.endNativeDrag) new Notice(this.host.t('nativeDragUnavailable'));
        elements.forEach(el => el.addClass('is-dragging'));
    }

    clear(): void {
        this.dropPreview = undefined;
        this.clearDropRows();
        this.cancelDragHover();
        this.cancelFolderHover();
        this.stopDragScroll();
        this.endNativeDrag?.();
        this.endNativeDrag = null;
        this.fileDrag = null;
        this.subfolderDrag = null;
        this.pinDragPath = null;
        this.host.contentEl()
            .querySelectorAll('.fpv-drop-target, .fpv-drop-invalid, .is-dragging, .fpv-insert-before, .fpv-insert-after')
            .forEach(el => el.classList.remove('fpv-drop-target', 'fpv-drop-invalid', 'is-dragging', 'fpv-insert-before', 'fpv-insert-after'));
        const retainedSource = this.host.subfolderBar()?.querySelector('.fpv-drag-source');
        if (retainedSource) retainedSource.remove();
        if (this.dragPreviewParent !== null || retainedSource) {
            this.dragPreviewParent = null;
            this.host.pinBar().querySelectorAll('.is-drag-preview').forEach(el => el.classList.remove('is-drag-preview'));
            if (!this.host.isClosed()) this.host.renderSubfolders();
        }
    }

    private clearAllViews(): void {
        this.host.views().forEach(view => view.drag.clear());
    }

    private clearDropRows(): void {
        for (const row of this.dropRows) row.removeClass('fpv-drop-group', 'fpv-drop-first', 'fpv-drop-last');
        this.dropRows = [];
    }

    highlightDropFolder(folder: TFolder): void {
        const start = this.host.rows().get(folder.path);
        if (!start) return;
        for (let row: HTMLElement | null = start; row?.dataset.path &&
            containsPath(folder.path, row.dataset.path); row = row.nextElementSibling as HTMLElement | null) {
            this.dropRows.push(row);
            row.addClass('fpv-drop-group');
        }
        start.addClass('fpv-drop-first');
        this.dropRows[this.dropRows.length - 1]?.addClass('fpv-drop-last');
    }

    private cancelDragHover(): void {
        if (this.hoverTimer !== undefined) this.host.contentEl().win.clearTimeout(this.hoverTimer);
        this.hoverTimer = undefined;
        this.hoverParent = null;
    }

    cancelFolderHover(): void {
        if (this.folderHoverTimer !== undefined) this.host.contentEl().win.clearTimeout(this.folderHoverTimer);
        this.folderHoverTimer = undefined;
        this.hoverFolder = null;
    }

    private stopDragScroll(): void {
        this.dragScroll = null;
        if (this.dragScrollFrame !== undefined) this.host.contentEl().win.cancelAnimationFrame(this.dragScrollFrame);
        this.dragScrollFrame = undefined;
    }

    scrollDuringDrag(bar: HTMLElement, event: DragEvent): void {
        if (!this.moveDragPaths() && !this.pinDragPath && !this.subfolderDrag && !this.isExternalFiles(event)) return;
        this.dragScroll = { bar, x: event.clientX, y: event.clientY };
        if (this.dragScrollFrame !== undefined) return;
        const tick = () => {
            this.dragScrollFrame = undefined;
            const state = this.dragScroll;
            if (!state) return;
            const vertical = this.isVertical(state.bar);
            const rect = state.bar.getBoundingClientRect();
            const position = vertical ? state.y : state.x;
            const start = vertical ? rect.top : rect.left;
            const end = vertical ? rect.bottom : rect.right;
            const edge = Math.min(28, (end - start) / 3);
            const delta = edge > 0 && position < start + edge ? -Math.ceil((start + edge - position) / edge * 10)
                : edge > 0 && position > end - edge ? Math.ceil((position - end + edge) / edge * 10) : 0;
            if (!delta) return;
            if (vertical) state.bar.scrollTop += delta;
            else state.bar.scrollLeft += delta;
            this.dragScrollFrame = this.host.contentEl().win.requestAnimationFrame(tick);
        };
        this.dragScrollFrame = this.host.contentEl().win.requestAnimationFrame(tick);
    }

    private previewParent(path: string): void {
        if (this.hoverParent === path) return;
        const data = this.host.data();
        if (!data.showSubfolderBar || (this.dragPreviewParent ?? data.activeFolderPath) === path) {
            this.cancelDragHover();
            return;
        }
        this.cancelDragHover();
        this.hoverParent = path;
        this.hoverTimer = this.host.contentEl().win.setTimeout(() => {
            this.hoverTimer = undefined;
            this.hoverParent = null;
            const currentData = this.host.data();
            if (!this.moveDragPaths() || !currentData.pinnedFolders.includes(path) ||
                !(this.host.app.vault.getAbstractFileByPath(path) instanceof TFolder)) return;
            // Preview only the shortcuts; rebuilding the source tree mid-drag detaches native drag sources.
            this.dragPreviewParent = path === currentData.activeFolderPath ? null : path;
            this.host.pinBar().querySelectorAll<HTMLElement>('.fpv-pin').forEach(button =>
                button.toggleClass('is-drag-preview', button.dataset.path === this.dragPreviewParent));
            this.host.renderSubfolders();
        }, 550);
    }

    private previewFolder(folder: TFolder): void {
        if (this.hoverFolder === folder.path) return;
        this.cancelFolderHover();
        const row = this.host.rows().get(folder.path);
        if (!row || row.getAttribute('aria-expanded') === 'true') return;
        this.hoverFolder = folder.path;
        this.folderHoverTimer = this.host.contentEl().win.setTimeout(() => {
            this.folderHoverTimer = undefined;
            this.hoverFolder = null;
            const paths = this.moveDragPaths();
            if (!paths || this.host.rows().get(folder.path) !== row) return;
            const plan = planMove(this.host.app.vault, paths, folder);
            if (plan.error || !plan.moves.length) return;
            this.host.expandFolderPreview(folder, () => {
                if (this.dropRows[0] === row) {
                    this.clearDropRows();
                    this.highlightDropFolder(folder);
                }
            });
        }, 550);
    }

    private evaluateMove(
        element: HTMLElement,
        event: DragEvent,
        target: TAbstractFile | null,
        opts: { isRow?: boolean; isTreeRoot?: boolean; parentPath?: string } = {},
    ): void {
        const paths = this.moveDragPaths();
        if (!paths) return;
        event.preventDefault();
        event.stopPropagation();
        if (!opts.isRow) this.cancelFolderHover();
        const tree = this.host.tree();
        if (element !== tree) tree.removeClass('fpv-drop-target', 'fpv-drop-invalid');

        const key = JSON.stringify([this.host.vaultRevision(), paths]);
        if (target instanceof TFolder && (this.dropPreview?.key !== key || this.dropPreview.target !== target)) {
            this.dropPreview = { key, target, plan: planMove(this.host.app.vault, paths, target) };
        }
        const plan = target instanceof TFolder ? this.dropPreview!.plan : null;
        const valid = !!plan && !plan.error && plan.moves.length > 0;
        const folderRow = target instanceof TFolder ? this.host.rows().get(target.path) : undefined;

        if (!valid || !folderRow || this.dropRows[0] !== folderRow || !opts.isRow) {
            this.clearDropRows();
            if (valid && target instanceof TFolder && opts.isRow) this.highlightDropFolder(target);
        }
        element.toggleClass('fpv-drop-target', valid && !this.dropRows.length && (!opts.isRow || element === tree || !folderRow));
        element.toggleClass('fpv-drop-invalid', !opts.isTreeRoot && (!plan || !!plan.error));
        if (event.dataTransfer) event.dataTransfer.dropEffect = valid ? 'move' : 'none';

        if (opts.parentPath) this.previewParent(opts.parentPath);
        if (opts.isRow && !opts.isTreeRoot && element.classList.contains('fpv-folder') && target instanceof TFolder && valid) {
            this.previewFolder(target);
        }
        const bar = element.closest<HTMLElement>('.fpv-bar');
        this.scrollDuringDrag(bar ?? tree, event);
    }

    private handleMoveDrop(event: DragEvent, target: TAbstractFile | null): void {
        const paths = this.moveDragPaths();
        if (!paths) return;
        event.preventDefault();
        event.stopPropagation();
        const destinationRegion = this.dragPreviewParent;
        // Release every FPV source before the first vault mutation.
        this.clearAllViews();
        if (!(target instanceof TFolder)) {
            this.host.reportError(this.host.t('missing'));
            return;
        }
        void this.host.moveToFolder(paths, target, destinationRegion);
    }

    private async handleExternalDrop(event: DragEvent, target: TAbstractFile | null): Promise<void> {
        const files = event.dataTransfer?.files;
        if (!files || !files.length || !(target instanceof TFolder)) return;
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

    attachPinBar(): void {
        const bar = this.host.pinBar();
        const container = this.host.parentRow();
        bar.addEventListener('dragstart', event => {
            const button = (event.target as Element).closest<HTMLElement>('.fpv-pin[data-path]');
            const path = button?.dataset.path;
            if (!button || !path || this.host.isBusy()) { event.preventDefault(); return; }
            this.clear();
            this.pinDragPath = path;
            button.addClass('is-dragging');
            event.dataTransfer?.setData('text/plain', path);
            if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
        });
        bar.addEventListener('dragend', () => this.clear());
        container.addEventListener('dragover', event => {
            const button = (event.target as Element).closest<HTMLElement>('.fpv-pin[data-path]');
            const addButton = (event.target as Element).closest<HTMLElement>('.fpv-pin-add');
            const targetPath = button?.dataset.path;
            if (this.pinDragPath) {
                if (!button || !targetPath || this.pinDragPath === targetPath) return;
                event.preventDefault();
                bar.querySelectorAll('.fpv-insert-before, .fpv-insert-after').forEach(el =>
                    el.classList.remove('fpv-insert-before', 'fpv-insert-after'));
                button.addClass(`fpv-insert-${this.midpointEdge(event, button)}`);
                if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
                this.scrollDuringDrag(bar, event);
                return;
            }
            const data = this.host.data();
            const paths = this.moveDragPaths();
            if (paths && (addButton || !button)) {
                const single = paths.length === 1 ? this.host.app.vault.getAbstractFileByPath(paths[0]) : null;
                if (single instanceof TFolder && !data.pinnedFolders.includes(single.path)) {
                    event.preventDefault();
                    event.stopPropagation();
                    (addButton ?? bar).addClass('fpv-drop-target');
                    if (event.dataTransfer) event.dataTransfer.dropEffect = 'link';
                    return;
                }
            }
            if (button && targetPath) {
                if (this.isExternalFiles(event)) {
                    event.preventDefault();
                    button.addClass('fpv-drop-target');
                    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
                    return;
                }
                this.evaluateMove(button, event, this.host.app.vault.getAbstractFileByPath(targetPath), { parentPath: targetPath });
            }
        });
        container.addEventListener('dragleave', event => {
            const related = event.relatedTarget as Node | null;
            if (!related || !container.contains(related)) {
                this.stopDragScroll();
                container.querySelectorAll('.fpv-insert-before, .fpv-insert-after, .fpv-drop-target, .fpv-drop-invalid')
                    .forEach(el => el.classList.remove('fpv-insert-before', 'fpv-insert-after', 'fpv-drop-target', 'fpv-drop-invalid'));
                bar.removeClass('fpv-drop-target');
                this.cancelDragHover();
                return;
            }
            const leaving = (event.target as Element).closest<HTMLElement>('.fpv-pin, .fpv-pin-add');
            if (leaving && !leaving.contains(related)) {
                leaving.removeClass('fpv-insert-before', 'fpv-insert-after', 'fpv-drop-target', 'fpv-drop-invalid');
                if (leaving.dataset.path && this.hoverParent === leaving.dataset.path) this.cancelDragHover();
            }
        });
        container.addEventListener('drop', event => {
            const button = (event.target as Element).closest<HTMLElement>('.fpv-pin[data-path]');
            const addButton = (event.target as Element).closest<HTMLElement>('.fpv-pin-add');
            const targetPath = button?.dataset.path;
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
                pins.splice(to + (edge === 'after' ? 1 : 0), 0, moved);
                this.host.persist();
                this.host.views().forEach(view => view.drag.host.renderPins());
                return;
            }
            const paths = this.moveDragPaths();
            if (paths && (addButton || !button)) {
                const single = paths.length === 1 ? this.host.app.vault.getAbstractFileByPath(paths[0]) : null;
                if (single instanceof TFolder && !data.pinnedFolders.includes(single.path)) {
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

    attachSubfolderBar(getOrder: () => string[], getParent: () => string | null): void {
        const bar = this.host.subfolderBar();
        bar.addEventListener('dragstart', event => {
            const button = (event.target as Element).closest<HTMLElement>('.fpv-subfolder[data-path]');
            const path = button?.dataset.path;
            const parent = getParent();
            if (!button || !path || !parent || this.host.isBusy() || !event.dataTransfer) { event.preventDefault(); return; }
            this.clear();
            this.subfolderDrag = { parent, path };
            this.beginFileDrag(event, [path], [button]);
        });
        bar.addEventListener('dragend', () => this.clear());
        bar.addEventListener('dragover', event => {
            const button = (event.target as Element).closest<HTMLElement>('.fpv-subfolder[data-path]');
            const path = button?.dataset.path;
            const parent = getParent();
            if (!button || !path || !parent) {
                this.scrollDuringDrag(bar, event);
                return;
            }
            const source = this.subfolderDragSource();
            if (source && source.parent === parent) {
                // Pure reorder inside the same subfolder bar: zero risk of accidental move!
                event.preventDefault();
                event.stopPropagation();
                this.cancelDragHover();
                this.cancelFolderHover();
                bar.querySelectorAll('.fpv-insert-before, .fpv-insert-after, .fpv-drop-target, .fpv-drop-invalid')
                    .forEach(el => el.classList.remove('fpv-insert-before', 'fpv-insert-after', 'fpv-drop-target', 'fpv-drop-invalid'));
                if (source.path !== path) {
                    button.addClass(`fpv-insert-${this.midpointEdge(event, button)}`);
                    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
                } else if (event.dataTransfer) {
                    event.dataTransfer.dropEffect = 'none';
                }
                this.scrollDuringDrag(bar, event);
                return;
            }
            if (this.isExternalFiles(event)) {
                event.preventDefault();
                button.addClass('fpv-drop-target');
                if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
                return;
            }
            this.evaluateMove(button, event, this.host.app.vault.getAbstractFileByPath(path));
        });
        bar.addEventListener('dragleave', event => {
            const related = event.relatedTarget as Node | null;
            if (!related || !bar.contains(related)) {
                this.stopDragScroll();
                bar.querySelectorAll('.fpv-insert-before, .fpv-insert-after, .fpv-drop-target, .fpv-drop-invalid')
                    .forEach(el => el.classList.remove('fpv-insert-before', 'fpv-insert-after', 'fpv-drop-target', 'fpv-drop-invalid'));
                return;
            }
            const leaving = (event.target as Element).closest<HTMLElement>('.fpv-subfolder');
            if (leaving && !leaving.contains(related)) {
                leaving.removeClass('fpv-insert-before', 'fpv-insert-after', 'fpv-drop-target', 'fpv-drop-invalid');
            }
        });
        bar.addEventListener('drop', event => {
            const button = (event.target as Element).closest<HTMLElement>('.fpv-subfolder[data-path]');
            const path = button?.dataset.path;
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
                const next = order.filter(entry => entry !== source.path);
                const to = next.indexOf(path);
                if (to < 0) return;
                next.splice(to + (edge === 'after' ? 1 : 0), 0, source.path);
                this.host.data().subfolderOrders[zoneKey(parent)] = next;
                this.host.persist();
                this.host.views().forEach(view => view.drag.host.renderPins());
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

    attachTree(getSelectedPaths: () => Set<string>): void {
        const tree = this.host.tree();
        tree.addEventListener('dragstart', event => {
            const row = (event.target as Element).closest<HTMLElement>('.fpv-row[data-path]');
            const path = row?.dataset.path;
            if (!row || !path || this.host.isBusy() || !event.dataTransfer) { event.preventDefault(); return; }
            this.clear();
            const selected = getSelectedPaths();
            const paths = selected.has(path) ? [...selected] : [path];
            const elements = paths.map(p => this.host.rows().get(p)).filter((el): el is HTMLElement => !!el);
            this.beginFileDrag(event, paths, elements);
        });
        tree.addEventListener('dragend', () => this.clear());
        tree.addEventListener('dragover', event => {
            this.scrollDuringDrag(tree, event);
            if (!this.host.canDropInTree()) return;
            const row = (event.target as Element).closest<HTMLElement>('.fpv-row[data-path]');
            if (!row?.classList.contains('fpv-folder')) this.cancelFolderHover();

            const target = this.resolveTreeDropTarget(row);
            if (this.isExternalFiles(event)) {
                if (!(target instanceof TFolder)) return;
                event.preventDefault();
                event.stopPropagation();
                this.clearDropRows();
                tree.removeClass('fpv-drop-target');
                if (row?.classList.contains('fpv-folder')) this.highlightDropFolder(target);
                else tree.addClass('fpv-drop-target');
                if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
                return;
            }

            if (!this.moveDragPaths()) return;
            const isFolderRow = !!row?.classList.contains('fpv-folder');
            this.evaluateMove(row ?? tree, event, target, {
                isRow: !!row,
                isTreeRoot: !isFolderRow && (!row || target === this.host.rootFolder()),
            });
        });
        tree.addEventListener('dragleave', event => {
            const related = event.relatedTarget as HTMLElement | null;
            if (!related || !tree.contains(related)) {
                this.stopDragScroll();
                this.cancelFolderHover();
                this.clearDropRows();
                tree.removeClass('fpv-drop-target', 'fpv-drop-invalid');
                tree.querySelectorAll('.fpv-drop-target, .fpv-drop-invalid').forEach(el =>
                    el.classList.remove('fpv-drop-target', 'fpv-drop-invalid'));
                return;
            }
            const leavingRow = (event.target as Element).closest<HTMLElement>('.fpv-row');
            if (leavingRow && !leavingRow.contains(related)) {
                leavingRow.removeClass('fpv-drop-target', 'fpv-drop-invalid');
                if (this.hoverFolder === leavingRow.dataset.path) this.cancelFolderHover();
                if (!this.dropRows.some(r => r.contains(related))) this.clearDropRows();
            }
        });
        tree.addEventListener('drop', event => {
            if (!this.host.canDropInTree()) return;
            const row = (event.target as Element).closest<HTMLElement>('.fpv-row[data-path]');
            const target = this.resolveTreeDropTarget(row);
            if (this.isExternalFiles(event)) {
                void this.handleExternalDrop(event, target);
                return;
            }
            this.handleMoveDrop(event, target);
        });
    }

    private resolveTreeDropTarget(row: HTMLElement | null): TAbstractFile | null {
        const path = row?.dataset.path;
        if (!path) return this.host.rootFolder();
        const file = this.host.app.vault.getAbstractFileByPath(path);
        if (file instanceof TFolder) return file;
        return file?.parent ?? this.host.rootFolder();
    }
}
