import { App, TAbstractFile, TFile } from 'obsidian';
import { directChild, entryPath, normalizeNameKey, PluginData, validName } from './model';
import type { TextKey } from './i18n';

interface EditorState {
    el: HTMLElement;
    input: HTMLInputElement;
    busy: boolean;
    commit: () => Promise<void>;
    cancel: () => void;
}

export interface EditorHost {
    app: App;
    data(): PluginData;
    tree(): HTMLElement;
    pinBar(): HTMLElement;
    subfolderBar(): HTMLElement;
    rows(): Map<string, HTMLElement>;
    isClosed(): boolean;
    t(key: TextKey): string;
    captureScroll(): void;
    persist(): void;
    renderPins(): void;
    renderTree(capture?: boolean, editingPath?: string, syncSubfolders?: boolean): void;
    focusRow(path: string | null, reveal?: boolean): void;
    revealRow(row: HTMLElement): void;
    getFocusedPath(): string | null;
    setFocusedPath(path: string | null): void;
    onEditorEnd(): void;
}

/** Manages inline row and shortcut chip renaming with IME-safe keyboard/blur semantics. */
export class InlineEditorController {
    private editor: EditorState | null = null;

    constructor(private host: EditorHost) {}

    isActive(): boolean { return !!this.editor; }
    isBusy(): boolean { return !!this.editor?.busy; }

    cancel(): void {
        if (!this.editor) return;
        this.editor.el.remove();
        this.editor = null;
    }

    startRename(file: TAbstractFile): void {
        if (this.editor?.busy) return;
        this.cancel();

        const initial = file instanceof TFile && file.extension ? file.basename : file.name;
        const performRename = async (value: string) => {
            if (this.host.app.vault.getAbstractFileByPath(file.path) !== file) throw new Error(this.host.t('missing'));
            const parentFolder = file.parent;
            const path = entryPath(parentFolder?.path ?? '', value, file instanceof TFile ? file.extension : '');
            if (path === file.path) return;
            const candidateName = path.split('/').pop() ?? '';
            const collision = parentFolder?.children.some(child =>
                child !== file && normalizeNameKey(child.name) === normalizeNameKey(candidateName));
            if (collision || (this.host.app.vault.getAbstractFileByPath(path) && this.host.app.vault.getAbstractFileByPath(path) !== file)) {
                throw new Error(this.host.t('exists'));
            }
            await this.host.app.fileManager.renameFile(file, path);
            this.host.setFocusedPath(path);
        };

        const row = this.host.rows().get(file.path);
        if (row) {
            this.attachRowEditor(row, initial, performRename);
            return;
        }

        const subBar = this.host.subfolderBar();
        const pinBar = this.host.pinBar();
        const subChip = Array.from(subBar.querySelectorAll<HTMLElement>('.fpv-subfolder'))
            .find(el => el.dataset.path === file.path);
        const pinChip = !subChip ? Array.from(pinBar.querySelectorAll<HTMLElement>('.fpv-pin'))
            .find(el => el.dataset.path === file.path) : undefined;
        const chip = subChip ?? pinChip;
        if (chip) {
            const bar = subChip ? subBar : pinBar;
            const hostEl = bar.createDiv('fpv-chip-editor');
            chip.after(hostEl);
            chip.hidden = true;
            this.beginEditor(hostEl, initial, performRename, () => {
                chip.hidden = false;
                this.host.renderPins();
                this.host.renderTree(false, undefined, false);
            });
            return;
        }

        // Fallback if item wasn't currently rendered (e.g. collapsed): reveal in tree if possible.
        const data = this.host.data();
        if (data.activeFolderPath && directChild(data.activeFolderPath, file.path)) {
            this.host.captureScroll();
            data.activeSubfolderPath = null;
            data.browseFolderPath = null;
            this.host.persist();
        }
        this.host.renderTree(true, file.path);
        const fallbackRow = this.host.rows().get(file.path);
        if (fallbackRow) this.attachRowEditor(fallbackRow, initial, performRename);
    }

    private attachRowEditor(row: HTMLElement, initial: string, performRename: (value: string) => Promise<void>): void {
        const tree = this.host.tree();
        const hostEl = tree.createDiv('fpv-editor-row');
        const depth = Number(row.style.getPropertyValue('--fpv-depth')) || 0;
        hostEl.style.setProperty('--fpv-depth', String(depth));
        if (depth > 0) hostEl.addClass('has-guides');
        row.after(hostEl);
        row.hidden = true;
        this.beginEditor(hostEl, initial, performRename, () => {
            this.host.renderTree();
            this.host.focusRow(this.host.getFocusedPath(), false);
        });
    }

    private beginEditor(
        hostEl: HTMLElement,
        initial: string,
        action: (value: string) => Promise<void>,
        restore: () => void,
    ): void {
        const input = hostEl.createEl('input', {
            cls: 'fpv-input',
            type: 'text',
            value: initial,
            attr: { 'aria-label': this.host.t('rename'), spellcheck: 'false' },
        });
        const error = hostEl.createDiv({
            cls: 'fpv-input-message',
            attr: { hidden: '', role: 'status', 'aria-live': 'polite' },
        });
        let composing = false;

        const editor: EditorState = {
            el: hostEl,
            input,
            busy: false,
            cancel: () => {
                if (this.editor !== editor || editor.busy) return;
                this.editor = null;
                hostEl.remove();
                restore();
                this.host.onEditorEnd();
            },
            commit: async () => {
                if (editor.busy || this.editor !== editor) return;
                const value = input.value.trim();
                if (!validName(value)) {
                    error.setText(this.host.t('invalidName'));
                    error.hidden = false;
                    input.setAttribute('aria-invalid', 'true');
                    input.focus();
                    return;
                }
                editor.busy = true;
                input.disabled = true;
                try {
                    await action(value);
                    if (this.editor !== editor || this.host.isClosed()) return;
                    this.editor = null;
                    hostEl.remove();
                    restore();
                    const focused = this.host.getFocusedPath();
                    const row = focused ? this.host.rows().get(focused) : null;
                    if (row) this.host.revealRow(row);
                    this.host.persist();
                    this.host.onEditorEnd();
                } catch (failure) {
                    if (this.editor !== editor || this.host.isClosed()) return;
                    editor.busy = false;
                    input.disabled = false;
                    error.setText(this.host.t('operationFailed') + ': ' + (failure instanceof Error ? failure.message : String(failure)));
                    error.hidden = false;
                    input.setAttribute('aria-invalid', 'true');
                    input.focus();
                }
            },
        };
        this.editor = editor;

        input.addEventListener('keydown', event => {
            event.stopPropagation();
            if (event.isComposing || composing) return;
            if (event.key === 'Enter') {
                event.preventDefault();
                void editor.commit();
            } else if (event.key === 'Escape' && !editor.busy) {
                event.preventDefault();
                editor.cancel();
            }
        });
        input.addEventListener('compositionstart', () => { composing = true; });
        input.addEventListener('compositionend', () => { composing = false; });
        input.addEventListener('input', () => {
            input.removeAttribute('aria-invalid');
            error.hidden = true;
            error.setText('');
        });
        input.addEventListener('blur', () => {
            if (this.editor !== editor || editor.busy || this.host.isClosed()) return;
            const value = input.value.trim();
            if (!value || value === initial || !validName(value)) {
                editor.cancel();
            } else {
                void editor.commit();
            }
        });
        input.focus({ preventScroll: true });
        input.select();
        if (hostEl.parentElement === this.host.tree()) this.host.revealRow(hostEl);
    }
}
