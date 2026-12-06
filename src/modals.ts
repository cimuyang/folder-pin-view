import { App, FuzzySuggestModal, Modal, setIcon, TAbstractFile, TFolder, Vault } from 'obsidian';
import {
    MARKER_COLORS, MARKER_ICONS, MarkerColor, MarkerIcon, normalizeNameKey, PinMarker, validName,
} from './model';
import { canMoveRootsTo, resolveMoveRoots } from './move';

function allFolders(vault: Vault, includeRoot: boolean): TFolder[] {
    const withHelper = vault as Vault & { getAllFolders?: (includeRoot?: boolean) => TFolder[] };
    if (typeof withHelper.getAllFolders === 'function') {
        return withHelper.getAllFolders(includeRoot);
    }
    const items = includeRoot ? [vault.getRoot(), ...vault.getAllLoadedFiles()] : vault.getAllLoadedFiles();
    return [...new Set(items)].filter((file): file is TFolder => file instanceof TFolder && (includeRoot || !file.isRoot()));
}

/** A public-API picker shared by single and batch moves; cancellation has no side effects. */
export class MoveFolderModal extends FuzzySuggestModal<TFolder> {
    constructor(
        app: App,
        private paths: string[],
        private rootLabel: string,
        placeholder: string,
        private choose: (target: TFolder) => void,
        private recent: string[] = [],
    ) {
        super(app);
        this.setPlaceholder(placeholder);
    }

    getItems(): TFolder[] {
        const roots = resolveMoveRoots(this.app.vault, this.paths);
        if (!roots || !roots.length) return [];
        const rank = new Map(this.recent.map((path, index) => [path, index]));
        return allFolders(this.app.vault, true)
            .filter(folder => canMoveRootsTo(roots, folder))
            .sort((a, b) => (rank.get(a.path) ?? Infinity) - (rank.get(b.path) ?? Infinity)
                || a.path.localeCompare(b.path, undefined, { numeric: true }));
    }

    getItemText(folder: TFolder): string { return folder.isRoot() ? this.rootLabel : folder.path; }
    onChooseItem(folder: TFolder): void { this.choose(folder); }
}

/** Quick picker to pin any unpinned folder directly from the pin bar or command palette. */
export class PinFolderModal extends FuzzySuggestModal<TFolder> {
    constructor(
        app: App,
        private pinned: string[],
        placeholder: string,
        private choose: (folder: TFolder) => void,
    ) {
        super(app);
        this.setPlaceholder(placeholder);
    }

    getItems(): TFolder[] {
        const pinnedSet = new Set(this.pinned);
        return allFolders(this.app.vault, false)
            .filter(folder => !pinnedSet.has(folder.path))
            .sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));
    }

    getItemText(folder: TFolder): string { return folder.path; }
    onChooseItem(folder: TFolder): void { this.choose(folder); }
}

export interface BatchDeleteStrings {
    title: string;
    confirm: string;
    cancel: string;
    countLabel: string;
}

/** Single-prompt confirmation modal for batch deletion instead of N sequential dialogs. */
export class BatchDeleteModal extends Modal {
    private confirmed = false;

    constructor(
        app: App,
        private files: TAbstractFile[],
        private labels: BatchDeleteStrings,
        private onConfirm: () => Promise<void>,
    ) {
        super(app);
    }

    onOpen(): void {
        this.titleEl.setText(this.labels.title);
        const body = this.contentEl.createDiv({ cls: 'fpv-delete-modal' });
        body.createDiv({ cls: 'fpv-delete-summary', text: `${this.files.length} ${this.labels.countLabel}` });
        const list = body.createEl('ul', { cls: 'fpv-delete-list' });
        const maxPreview = 6;
        for (const file of this.files.slice(0, maxPreview)) {
            list.createEl('li', { text: file.path });
        }
        if (this.files.length > maxPreview) {
            list.createEl('li', { cls: 'fpv-delete-more', text: `… +${this.files.length - maxPreview}` });
        }
        const actions = body.createDiv({ cls: 'fpv-modal-actions' });
        const cancelBtn = actions.createEl('button', { text: this.labels.cancel, attr: { type: 'button' } });
        const deleteBtn = actions.createEl('button', {
            cls: 'mod-warning',
            text: `${this.labels.confirm} (${this.files.length})`,
            attr: { type: 'button' },
        });
        const submit = () => {
            if (this.confirmed) return;
            this.confirmed = true;
            this.close();
            void this.onConfirm();
        };
        cancelBtn.addEventListener('click', () => this.close());
        deleteBtn.addEventListener('click', submit);
        body.addEventListener('keydown', event => {
            if (event.key === 'Enter') { event.preventDefault(); submit(); }
        });
        deleteBtn.focus();
    }

    onClose(): void {
        this.contentEl.empty();
    }
}

export interface NewFolderMoveStrings {
    title: string;
    placeholder: string;
    confirm: string;
    cancel: string;
    invalidName: string;
    exists: string;
}

/** Creates a new folder under the chosen parent and moves all selected items into it. */
export class NewFolderMoveModal extends Modal {
    private submitted = false;

    constructor(
        app: App,
        private parent: TFolder,
        private labels: NewFolderMoveStrings,
        private onSubmit: (folderName: string) => Promise<void>,
    ) {
        super(app);
    }

    onOpen(): void {
        this.titleEl.setText(this.labels.title);
        const body = this.contentEl.createDiv({ cls: 'fpv-new-folder-modal' });
        const input = body.createEl('input', {
            cls: 'fpv-input',
            type: 'text',
            attr: { placeholder: this.labels.placeholder, spellcheck: 'false' },
        });
        const error = body.createDiv({ cls: 'fpv-input-message', attr: { hidden: '', role: 'status', 'aria-live': 'polite' } });
        const actions = body.createDiv({ cls: 'fpv-modal-actions' });
        const cancelBtn = actions.createEl('button', { text: this.labels.cancel, attr: { type: 'button' } });
        const confirmBtn = actions.createEl('button', { cls: 'mod-cta', text: this.labels.confirm, attr: { type: 'button' } });

        const submit = () => {
            if (this.submitted) return;
            const name = input.value.trim();
            if (!validName(name)) {
                error.setText(this.labels.invalidName);
                error.hidden = false;
                input.setAttribute('aria-invalid', 'true');
                input.focus();
                return;
            }
            const exists = this.parent.children.some(child => normalizeNameKey(child.name) === normalizeNameKey(name));
            if (exists) {
                error.setText(this.labels.exists);
                error.hidden = false;
                input.setAttribute('aria-invalid', 'true');
                input.focus();
                return;
            }
            this.submitted = true;
            this.close();
            void this.onSubmit(name);
        };

        input.addEventListener('input', () => {
            input.removeAttribute('aria-invalid');
            error.hidden = true;
            error.setText('');
        });
        input.addEventListener('keydown', event => {
            if (event.key === 'Enter') { event.preventDefault(); submit(); }
        });
        cancelBtn.addEventListener('click', () => this.close());
        confirmBtn.addEventListener('click', submit);
        input.focus();
    }

    onClose(): void {
        this.contentEl.empty();
    }
}

export interface PinMarkerStrings {
    title: string;
    color: string;
    icon: string;
    reset: string;
    done: string;
}

/** Lightweight picker for an optional color dot and/or line icon on a pinned folder tab. */
export class PinMarkerModal extends Modal {
    private color: MarkerColor | undefined;
    private icon: MarkerIcon | undefined;

    constructor(
        app: App,
        initial: PinMarker | undefined,
        private labels: PinMarkerStrings,
        private onChange: (marker: PinMarker | null) => void,
    ) {
        super(app);
        this.color = initial?.color;
        this.icon = initial?.icon;
    }

    onOpen(): void {
        this.titleEl.setText(this.labels.title);
        const body = this.contentEl.createDiv({ cls: 'fpv-marker-modal' });

        body.createDiv({ cls: 'fpv-marker-label', text: this.labels.color });
        const colorsRow = body.createDiv({ cls: 'fpv-marker-colors' });
        const colorBtns = new Map<MarkerColor, HTMLButtonElement>();
        for (const color of MARKER_COLORS) {
            const btn = colorsRow.createEl('button', {
                cls: 'fpv-color-swatch',
                attr: { type: 'button', 'data-color': color, 'aria-label': color },
            });
            btn.addEventListener('click', () => {
                this.color = this.color === color ? undefined : color;
                syncState();
                emit();
            });
            colorBtns.set(color, btn);
        }

        body.createDiv({ cls: 'fpv-marker-label', text: this.labels.icon });
        const iconsGrid = body.createDiv({ cls: 'fpv-marker-icons' });
        const iconBtns = new Map<MarkerIcon, HTMLButtonElement>();
        for (const icon of MARKER_ICONS) {
            const btn = iconsGrid.createEl('button', {
                cls: 'clickable-icon fpv-icon-swatch',
                attr: { type: 'button', 'data-icon-name': icon, 'aria-label': icon },
            });
            setIcon(btn, icon);
            btn.addEventListener('click', () => {
                this.icon = this.icon === icon ? undefined : icon;
                syncState();
                emit();
            });
            iconBtns.set(icon, btn);
        }

        const actions = body.createDiv({ cls: 'fpv-modal-actions' });
        const resetBtn = actions.createEl('button', { text: this.labels.reset, attr: { type: 'button' } });
        const doneBtn = actions.createEl('button', { cls: 'mod-cta', text: this.labels.done, attr: { type: 'button' } });

        const emit = () => {
            if (!this.color && !this.icon) this.onChange(null);
            else this.onChange({ ...(this.icon ? { icon: this.icon } : {}), ...(this.color ? { color: this.color } : {}) });
        };

        const syncState = () => {
            colorBtns.forEach((btn, key) => {
                const active = this.color === key;
                btn.toggleClass('is-active', active);
                btn.setAttribute('aria-pressed', String(active));
            });
            iconBtns.forEach((btn, key) => {
                const active = this.icon === key;
                btn.toggleClass('is-active', active);
                btn.setAttribute('aria-pressed', String(active));
            });
        };

        resetBtn.addEventListener('click', () => {
            this.color = undefined;
            this.icon = undefined;
            syncState();
            emit();
        });
        doneBtn.addEventListener('click', () => this.close());
        syncState();
    }

    onClose(): void {
        this.contentEl.empty();
    }
}
