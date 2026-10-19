import { App, FileView, TFile, TFolder, WorkspaceLeaf } from 'obsidian';

/** Obsidian's header folders have no path attributes; resolve against their owning FileView. */
export function breadcrumbFolder(app: App, target: EventTarget | null): { folder: TFolder; leaf: WorkspaceLeaf } | null {
    const element = target as Element | null;
    if (typeof element?.closest !== 'function') return null;
    const crumb = element.closest('.view-header-breadcrumb');
    const parent = crumb?.parentElement;
    if (!crumb || !parent?.classList.contains('view-header-title-parent') || !parent.closest('.view-header')) return null;
    let result: { folder: TFolder; leaf: WorkspaceLeaf } | null = null;
    app.workspace.iterateAllLeaves(leaf => {
        const view = leaf.view;
        if (result || !(view instanceof FileView) || !view.containerEl.contains(crumb) || view.contentEl.contains(crumb)) return;
        const file = view.file;
        if (!(file instanceof TFile) || app.vault.getAbstractFileByPath(file.path) !== file || !file.parent || file.parent.isRoot()) return;
        const parts = file.parent.path.split('/');
        const crumbs = Array.from(parent.children).filter(el => el.classList.contains('view-header-breadcrumb'));
        const index = crumbs.indexOf(crumb);
        // A stale or foreign header must retain its own click behavior.
        if (index < 0 || crumbs.length !== parts.length || crumbs.some((el, i) => el.textContent !== parts[i])) return;
        const folder = app.vault.getAbstractFileByPath(parts.slice(0, index + 1).join('/'));
        if (folder instanceof TFolder) result = { folder, leaf };
    });
    return result;
}

/** Delegation handles rebuilt headers and pop-out windows without patching Obsidian methods. */
export class BreadcrumbNavigation {
    private documents = new Set<Document>();
    constructor(private app: App, private enabled: () => boolean,
        private navigate: (folder: TFolder, leaf: WorkspaceLeaf) => boolean) {}

    private onClick = (event: MouseEvent): void => {
        if (!this.enabled() || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
        const destination = breadcrumbFolder(this.app, event.target);
        if (!destination || !this.navigate(destination.folder, destination.leaf)) return;
        event.preventDefault();
        event.stopImmediatePropagation();
    };
    watch(doc: Document): void {
        if (this.documents.has(doc)) return;
        this.documents.add(doc);
        doc.addEventListener('click', this.onClick, true);
    }
    unwatch(doc: Document): void {
        doc.removeEventListener('click', this.onClick, true);
        this.documents.delete(doc);
    }
    dispose(): void { for (const doc of this.documents) this.unwatch(doc); }
}
