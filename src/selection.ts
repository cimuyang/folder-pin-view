import type { TAbstractFile } from 'obsidian';

/** Differential selection, active highlight, and roving tabindex controller for the file tree. */
export class SelectionState {
    selectedPaths = new Set<string>();
    selectionAnchor: string | null = null;
    focusedPath: string | null = null;

    private activeRowEl: HTMLElement | null = null;
    private focusedRowEl: HTMLElement | null = null;
    private selectedRowEls = new Set<HTMLElement>();

    resetDom(): void {
        this.activeRowEl = null;
        this.focusedRowEl = null;
        this.selectedRowEls.clear();
    }

    prune(visiblePaths: ReadonlySet<string>): void {
        if (this.selectedPaths.size) {
            for (const path of [...this.selectedPaths]) {
                if (!visiblePaths.has(path)) this.selectedPaths.delete(path);
            }
        }
        if (this.selectionAnchor && !visiblePaths.has(this.selectionAnchor)) {
            this.selectionAnchor = null;
        }
    }

    selectOnly(path: string, rows: ReadonlyMap<string, HTMLElement>): void {
        this.selectedPaths.clear();
        this.selectedPaths.add(path);
        this.selectionAnchor = path;
        this.updateSelection(rows);
    }

    toggle(path: string, rows: ReadonlyMap<string, HTMLElement>): void {
        if (this.selectedPaths.has(path)) this.selectedPaths.delete(path);
        else this.selectedPaths.add(path);
        this.selectionAnchor = path;
        this.updateSelection(rows);
    }

    selectRange(
        visible: readonly TAbstractFile[],
        path: string,
        rows: ReadonlyMap<string, HTMLElement>,
        add = false,
    ): void {
        const end = visible.findIndex(file => file.path === path);
        const start = visible.findIndex(file => file.path === this.selectionAnchor);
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

    selectAll(visible: readonly TAbstractFile[], rows: ReadonlyMap<string, HTMLElement>): void {
        this.selectedPaths = new Set(visible.map(file => file.path));
        this.updateSelection(rows);
    }

    clear(rows: ReadonlyMap<string, HTMLElement>): void {
        this.selectedPaths.clear();
        this.selectionAnchor = null;
        this.updateSelection(rows);
    }

    updateHighlight(rows: ReadonlyMap<string, HTMLElement>, activePath: string | undefined): void {
        const nextRow = activePath ? rows.get(activePath) ?? null : null;
        if (this.activeRowEl && this.activeRowEl !== nextRow) {
            this.activeRowEl.removeClass('is-active');
        }
        if (nextRow && this.activeRowEl !== nextRow) {
            nextRow.addClass('is-active');
        }
        this.activeRowEl = nextRow;
    }

    updateTabStops(tree: HTMLElement, rows: ReadonlyMap<string, HTMLElement>): void {
        tree.tabIndex = rows.size ? -1 : 0;
        const nextRow = this.focusedPath ? rows.get(this.focusedPath) ?? null : null;
        if (this.focusedRowEl && this.focusedRowEl !== nextRow) {
            this.focusedRowEl.tabIndex = -1;
        }
        if (nextRow) {
            nextRow.tabIndex = 0;
        }
        this.focusedRowEl = nextRow;
    }

    updateSelection(rows: ReadonlyMap<string, HTMLElement>): void {
        for (const el of [...this.selectedRowEls]) {
            const path = el.dataset.path;
            if (!path || !this.selectedPaths.has(path) || rows.get(path) !== el) {
                el.removeClass('is-selected');
                el.setAttribute('aria-selected', 'false');
                this.selectedRowEls.delete(el);
            }
        }
        for (const path of this.selectedPaths) {
            const row = rows.get(path);
            if (row && !this.selectedRowEls.has(row)) {
                row.addClass('is-selected');
                row.setAttribute('aria-selected', 'true');
                this.selectedRowEls.add(row);
            }
        }
    }
}
