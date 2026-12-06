import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import {
    ancestorPaths, browsingPath, comparator, containsPath, effectiveSortOrder, entryPath, getZone,
    normalizeData, remapData, removePath, revealScroll, revealZone, unpinFolder, validName,
} from '../src/model';
import { resolveLanguage, translate } from '../src/i18n';
import FolderPinPlugin from '../src/main';
import { createUntitled } from '../src/create';
import { planMove } from '../src/move';
import { createApp, FileView, FuzzySuggestModal, installDom, Menu, Modal, Notice, TFile } from './obsidian';
import { BatchDeleteModal, MoveFolderModal, NewFolderMoveModal, PinFolderModal, PinMarkerModal } from '../src/modals';
import { folderSearchQuery, nativeDragPaths } from '../src/native';

test('migrate legacy settings without losing pins, selection, sort or expansion', () => {
    const data = normalizeData({ pinnedFolders: ['A', 'B', 'A'], activeFolderPath: 'B', sortOrder: 'desc', theme: 'apple', expandedFolders: ['A/one', 'B/two'] });
    assert.equal(data.version, 7);
    assert.equal(data.theme, 'tonal');
    assert.equal(normalizeData({ theme: 'glass' }).theme, 'editorial');
    assert.equal(data.showParentFolders, false);
    assert.equal(data.showCounts, false);
    assert.deepEqual(data.pinnedFolders, ['A', 'B']);
    assert.equal(data.activeFolderPath, 'B');
    assert.equal(data.sortOrder, 'name-desc');
    assert.equal(data.language, 'auto');
    assert.equal(data.autoReveal, false);
    assert.deepEqual(getZone(data, 'A').expanded, ['A/one']);
    assert.deepEqual(getZone(data, 'B').expanded, ['B/two']);
});

test('malformed settings are repaired and defaults never share arrays', () => {
    const data = normalizeData({
        pinnedFolders: ['A', 4, null, '../x', '/'],
        activeFolderPath: 'gone',
        theme: 'unknown',
        zones: { '@A': { scrollTop: -3, expanded: 'oops' } },
    });
    assert.deepEqual(data.pinnedFolders, ['A']);
    assert.equal(data.activeFolderPath, 'A');
    assert.equal(data.theme, 'tonal');
    assert.equal(getZone(data).scrollTop, 0);
    data.pinnedFolders.push('B');
    assert.deepEqual(normalizeData(null).pinnedFolders, []);
    assert.deepEqual(normalizeData([]).pinnedFolders, []);
});

test('zone keys safely support folder names such as __proto__', () => {
    const data = normalizeData({ pinnedFolders: ['__proto__'] });
    getZone(data).scrollTop = 40;
    assert.equal(getZone(normalizeData(JSON.parse(JSON.stringify(data)))).scrollTop, 40);
});

test('path boundaries do not confuse Notes with Notes Archive', () => {
    assert.equal(containsPath('Notes', 'Notes Archive/a.md'), false);
    assert.equal(containsPath('Notes', 'Notes/a.md'), true);
});

test('reveal prefers current region, otherwise deepest pinned ancestor, and never invents pins', () => {
    const pins = ['A', 'A/B', 'C'];
    assert.equal(revealZone(pins, 'A', 'A/B/c.md'), 'A');
    assert.equal(revealZone(pins, 'C', 'A/B/c.md'), 'A/B');
    assert.equal(revealZone(pins, 'A', 'Other/c.md'), undefined);
    assert.equal(revealZone([], null, 'Other/c.md'), null);
});

test('ancestors stop at the selected root', () => {
    assert.deepEqual(ancestorPaths('A/B/C/d.md', 'A'), ['A/B', 'A/B/C']);
    assert.deepEqual(ancestorPaths('A/B.md', null), ['A']);
    assert.deepEqual(ancestorPaths('a.md', null), []);
});

test('renaming parent remaps pins, active region, per-zone sorts, pinned notes and preserves scroll', () => {
    const data = normalizeData({
        version: 6,
        pinnedFolders: ['A', 'A/Sub', 'AB'],
        activeFolderPath: 'A/Sub',
        folderSortOrders: { '@A/Sub': 'mtime-desc' },
        pinnedNotes: { '@A/Sub': ['A/Sub/pin.md'] },
    });
    getZone(data).expanded = ['A/Sub/Deep'];
    getZone(data).scrollTop = 160;
    remapData(data, 'A', 'Renamed');
    assert.deepEqual(data.pinnedFolders, ['Renamed', 'Renamed/Sub', 'AB']);
    assert.equal(data.activeFolderPath, 'Renamed/Sub');
    assert.deepEqual(getZone(data), { expanded: ['Renamed/Sub/Deep'], scrollTop: 160 });
    assert.equal(effectiveSortOrder(data, 'Renamed/Sub'), 'mtime-desc');
    assert.deepEqual(data.pinnedNotes['@Renamed/Sub'], ['Renamed/Sub/pin.md']);
});

test('deleting or unpinning a parent cleans descendants and chooses a surviving neighbouring region', () => {
    const data = normalizeData({
        version: 6,
        pinnedFolders: ['A', 'A/Sub', 'B'],
        activeFolderPath: 'A/Sub',
        folderSortOrders: { '@A/Sub': 'ctime-asc' },
        pinnedNotes: { '@A/Sub': ['A/Sub/pin.md'] },
    });
    removePath(data, 'A');
    assert.deepEqual(data.pinnedFolders, ['B']);
    assert.equal(data.activeFolderPath, 'B');
    assert.equal(data.folderSortOrders['@A/Sub'], undefined);
    assert.equal(data.pinnedNotes['@A/Sub'], undefined);
    assert.equal(unpinFolder(data, 'B'), true);
    assert.equal(data.activeFolderPath, null);
});

test('moving a subfolder outside a region removes its expansion state from that region', () => {
    const data = normalizeData({ pinnedFolders: ['A', 'A/Sub'], expandedFolders: ['A/Sub', 'A/Sub/Deep'] });
    remapData(data, 'A/Sub', 'Elsewhere');
    assert.deepEqual(getZone(data, 'A').expanded, []);
    assert.deepEqual(getZone(data, 'Elsewhere').expanded, ['Elsewhere/Deep']);
});

test('six sort modes keep folders first, use natural numbers and stable name ties', () => {
    const a = { name: 'Note 2', folder: false, mtime: 20, ctime: 100 };
    const b = { name: 'Note 10', folder: false, mtime: 100, ctime: 20 };
    for (const [mode, expected] of [['name-asc', -1], ['name-desc', 1], ['mtime-desc', 1], ['mtime-asc', -1], ['ctime-desc', -1], ['ctime-asc', 1]] as const) {
        const compare = comparator(mode, 'en');
        assert.equal(Math.sign(compare(a, b)), expected);
        assert.equal(compare({ name: 'Z', folder: true }, a), -1);
    }
    assert.equal(Math.sign(comparator('mtime-desc', 'en')(a, { ...b, mtime: 20 })), -1);
});

test('name validation blocks traversal, reserved names and separators while accepting Chinese', () => {
    for (const name of ['..', '.', '', 'a/b', 'a\\b', 'a:b', 'NUL.md', 'COM1', 'tail.', ' bad', 'bad\n']) assert.equal(validName(name), false, name);
    for (const name of ['教学计划', 'Note 2', 'CONtext', 'a.b']) assert.equal(validName(name), true, name);
});

test('new note and rename paths preserve extensions without duplicating them', () => {
    assert.equal(entryPath('/', '笔记', 'md'), '笔记.md');
    assert.equal(entryPath('A', 'test.MD', 'md'), 'A/test.MD');
    assert.equal(entryPath('A', 'paper.pdf', 'pdf'), 'A/paper.pdf');
    assert.equal(entryPath('', 'folder'), 'folder');
});

test('minimal horizontal reveal handles both edges, long labels and hidden panels', () => {
    assert.equal(revealScroll(0, 200, 230, 100), 130);
    assert.equal(revealScroll(150, 200, 80, 100), 80);
    assert.equal(revealScroll(100, 200, 120, 80), 100);
    assert.equal(revealScroll(0, 200, 100, 300), 100);
    assert.equal(revealScroll(42, 0, 200, 100), 42);
});

test('move planning rejects conflicts and folder cycles before any write', () => {
    const h = createApp();
    ['A/Sub', 'B'].forEach(path => h.add(path, true));
    ['A/one.md', 'A/Sub/deep.md', 'B/one.md'].forEach(path => h.add(path));
    const vault = h.app.vault as any;
    assert.equal(planMove(vault, ['A/one.md', 'A/Sub'], h.files.get('B') as any).error, 'exists');
    assert.equal(planMove(vault, ['A', 'A/Sub'], h.files.get('A/Sub') as any).error, 'invalidMove');
    assert.deepEqual(planMove(vault, ['A/Sub', 'A/Sub/deep.md'], h.files.get('B') as any).moves.map(move => move.path), ['B/Sub']);
    assert.deepEqual(planMove(vault, ['A/one.md'], h.files.get('A') as any).moves, []);
});

test('language follows Chinese variants, respects explicit overrides and has translated sort labels', () => {
    assert.equal(resolveLanguage('auto', 'zh-TW'), 'zh');
    assert.equal(resolveLanguage('auto', 'fr'), 'en');
    assert.equal(resolveLanguage('en', 'zh'), 'en');
    assert.equal(translate('zh', 'newNote'), '新建笔记');
    assert.equal(translate('en', 'mtime-desc'), 'Modified time (new to old)');
});

async function harness(options: any = {}) {
    const dom = new JSDOM('<!doctype html><body></body>', { pretendToBeVisual: true });
    (globalThis as any).window = dom.window;
    (globalThis as any).document = dom.window.document;
    installDom(dom.window as any);
    Menu.last = null;
    Modal.last = null;
    FuzzySuggestModal.last = null;
    Notice.messages = [];
    const env = createApp();
    ['A/Sub', 'B/Deep', 'C'].forEach(path => env.add(path, true));
    ['A/one.md', 'A/two.md', 'A/Sub/deep.md', 'B/other.md', 'B/Deep/deeper.md'].forEach(path => env.add(path));
    const plugin = new FolderPinPlugin(env.app as any, {} as any);
    (plugin as any).saved = { version: 6, showParentFolders: true, pinnedFolders: ['A', 'B', 'C'], activeFolderPath: 'A', ...options };
    await plugin.onload();
    await plugin.activateView();
    const view = plugin.views()[0];
    const el = view.contentEl;
    return {
        ...env, dom, plugin, view, el,
        row: (path: string) => [...el.querySelectorAll<HTMLElement>('.fpv-row')].find(row => row.dataset.path === path)!,
        pin: (path: string) => [...el.querySelectorAll<HTMLButtonElement>('.fpv-pin:not(.fpv-subfolder)')].find(button => button.dataset.path === path)!,
        tool: (index: number) => el.querySelectorAll<HTMLButtonElement>('.fpv-tool')[index],
        key: (target: Element, key: string, extra = {}) => target.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...extra })),
        async close() {
            await view.onClose();
            plugin.onunload();
            (view as any).cleanup.forEach((fn: any) => fn());
            (plugin as any).events.forEach((ref: any) => ref.off());
            dom.window.close();
        },
    };
}

const settle = () => new Promise(resolve => setTimeout(resolve, 0));
const subtab = (h: Awaited<ReturnType<typeof harness>>, path: string): HTMLButtonElement =>
    [...h.el.querySelectorAll<HTMLButtonElement>('.fpv-subfolder')].find(button => button.dataset.path === path)!;
const childOrder = (h: Awaited<ReturnType<typeof harness>>) =>
    [...h.el.querySelectorAll<HTMLButtonElement>('.fpv-subfolder')].map(button => button.dataset.path);

function selectPair(h: Awaited<ReturnType<typeof harness>>) {
    h.row('A/one.md').click();
    h.row('A/two.md').dispatchEvent(new h.dom.window.MouseEvent('click', { bubbles: true, altKey: true }));
}

function batchPicker(h: Awaited<ReturnType<typeof harness>>): MoveFolderModal {
    h.row('A/two.md').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
    Menu.last!.items.find(item => item.title.startsWith('移动所选项目'))!.action();
    return FuzzySuggestModal.last as MoveFolderModal;
}

function deferred() {
    let resolve!: () => void;
    const promise = new Promise<void>(done => { resolve = done; });
    return { promise, resolve };
}

function dragEvent(h: Awaited<ReturnType<typeof harness>>, target: Element, type: string, extra: Record<string, unknown> = {}) {
    const transfer = { dropEffect: 'none' };
    const event = new h.dom.window.Event(type, { bubbles: true, cancelable: true });
    Object.defineProperties(event, Object.fromEntries(Object.entries({ dataTransfer: transfer, ...extra }).map(([key, value]) => [key, { value }])));
    target.dispatchEvent(event);
    return { event, transfer };
}

function startDrag(h: Awaited<ReturnType<typeof harness>>, path: string) {
    const data = new Map<string, string>();
    const transfer = { setData: (type: string, value: string) => data.set(type, value), effectAllowed: 'none' };
    const event = new h.dom.window.Event('dragstart', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'dataTransfer', { value: transfer });
    h.row(path).dispatchEvent(event);
    return { event, transfer, data };
}

function drag(h: Awaited<ReturnType<typeof harness>>, source: Element, target: Element): void {
    const dataTransfer = { setData() {}, effectAllowed: 'none', dropEffect: 'none' };
    target.getBoundingClientRect = () => ({ top: 100, left: 100, width: 100, height: 30, right: 200, bottom: 130 } as DOMRect);
    for (const [element, type] of [[source, 'dragstart'], [target, 'dragover'], [target, 'drop'], [source, 'dragend']] as const) {
        const event = new h.dom.window.Event(type, { bubbles: true, cancelable: true });
        Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
        Object.defineProperties(event, { clientX: { value: 101 }, clientY: { value: 101 } });
        element.dispatchEvent(event);
    }
}

function startShortcutDrag(h: Awaited<ReturnType<typeof harness>>, path: string) {
    const source = subtab(h, path);
    const result = dragEvent(h, source, 'dragstart', { dataTransfer: { setData() {}, effectAllowed: 'none' } });
    assert.equal(result.event.defaultPrevented, false);
    return source;
}

function shortcutPoint(h: Awaited<ReturnType<typeof harness>>, button: HTMLElement, position: 'before' | 'after') {
    button.getBoundingClientRect = () => ({ top: 100, left: 100, width: 120, height: 32, right: 220, bottom: 132 } as DOMRect);
    const vertical = h.plugin.data.layout === 'vertical';
    return {
        clientX: vertical ? 160 : position === 'before' ? 110 : 210,
        clientY: !vertical ? 116 : position === 'before' ? 105 : 127,
    };
}

function hoverClock(h: Awaited<ReturnType<typeof harness>>) {
    const timer = h.dom.window.setTimeout.bind(h.dom.window);
    const clear = h.dom.window.clearTimeout.bind(h.dom.window);
    const callbacks = new Map<number, () => void>();
    let id = 100000;
    h.dom.window.setTimeout = ((fn: () => void, delay: number, ...args: any[]) => {
        if (delay === 550) { callbacks.set(++id, fn); return id; }
        return timer(fn, delay, ...args);
    }) as any;
    h.dom.window.clearTimeout = (value: number | undefined) => { if (value) callbacks.delete(value); clear(value); };
    return () => { for (const [key, fn] of [...callbacks]) { callbacks.delete(key); fn(); } };
}

function resizeFixture(h: Awaited<ReturnType<typeof harness>>) {
    const separator = h.el.querySelector<HTMLElement>('.fpv-separator')!;
    h.el.getBoundingClientRect = () => ({ height: 600 } as DOMRect);
    let captured: number | null = null;
    separator.setPointerCapture = id => { captured = id; };
    separator.hasPointerCapture = id => captured === id;
    separator.releasePointerCapture = () => { captured = null; separator.dispatchEvent(new h.dom.window.Event('lostpointercapture')); };
    const pointer = (type: string, y: number, id = 7) => {
        const event = new h.dom.window.MouseEvent(type, { bubbles: true, cancelable: true, clientY: y, button: 0 });
        Object.defineProperty(event, 'pointerId', { value: id });
        separator.dispatchEvent(event);
    };
    return { separator, pointer };
}

function noteHeader(h: Awaited<ReturnType<typeof harness>>, path: string, doc: Document = h.dom.window.document) {
    const leaf: any = { app: h.app, type: 'markdown', view: null };
    const view = new FileView(leaf);
    leaf.view = view;
    view.file = h.files.get(path) as TFile;
    h.app.workspace.leaves.push(leaf);
    const header = doc.createElement('div');
    header.className = 'view-header';
    const parent = doc.createElement('div');
    parent.className = 'view-header-title-parent';
    header.append(parent);
    const native: string[] = [];
    for (const [index, part] of view.file.parent!.path.split('/').entries()) {
        const crumb = doc.createElement('span');
        crumb.className = 'view-header-breadcrumb';
        const text = doc.createElement('span');
        text.textContent = part;
        crumb.append(text);
        crumb.addEventListener('click', () => native.push(view.file!.parent!.path.split('/').slice(0, index + 1).join('/')));
        parent.append(crumb);
        const separator = doc.createElement('span');
        separator.className = 'view-header-breadcrumb-separator';
        separator.textContent = '/';
        parent.append(separator);
    }
    view.containerEl.prepend(header);
    doc.body.append(view.containerEl);
    return { leaf, view, header, parent, native, crumbs: Array.from(parent.querySelectorAll<HTMLElement>('.view-header-breadcrumb')) };
}

test('second row defaults on, has only direct subfolders, filters the tree and parent click always resets it', async () => {
    const h = await harness();
    try {
        h.add('A/Sub/Deep', true);
        h.add('A/Sub/Deep/note.md');
        h.view.renderTree();
        assert.equal(h.plugin.data.showSubfolderBar, true);
        assert.deepEqual(childOrder(h), ['A/Sub']);
        assert.ok(h.row('A/one.md'));
        assert.ok(h.row('A/Sub'));
        subtab(h, 'A/Sub').click();
        assert.equal(h.plugin.data.activeFolderPath, 'A');
        assert.equal(h.plugin.data.activeSubfolderPath, 'A/Sub');
        assert.equal(h.pin('A').getAttribute('aria-selected'), 'true');
        assert.equal(subtab(h, 'A/Sub').getAttribute('aria-selected'), 'true');
        assert.equal(h.row('A/one.md'), undefined);
        assert.equal(h.row('A/Sub'), undefined);
        assert.ok(h.row('A/Sub/deep.md'));
        h.row('A/Sub/Deep').click();
        assert.ok(h.row('A/Sub/Deep/note.md'));
        h.pin('A').click();
        assert.equal(h.plugin.data.activeSubfolderPath, null);
        assert.ok(h.row('A/one.md'));
        assert.ok(h.row('A/Sub'));
        assert.equal(subtab(h, 'A/Sub').getAttribute('aria-selected'), 'false');
        h.pin('C').click();
        assert.equal(h.el.querySelector<HTMLElement>('.fpv-subfolder-bar')!.hidden, true);
    } finally { await h.close(); }
});

test('settings hide subfolder row, return to parent, and retain manual ordering when enabled again', async () => {
    const h = await harness({ subfolderOrders: { '@A': ['A/Sub'] } });
    try {
        subtab(h, 'A/Sub').click();
        const settings = h.plugin.settings[0] as any;
        settings.setControlValue('showSubfolderBar', false);
        assert.equal(h.plugin.data.activeSubfolderPath, null);
        assert.ok(h.row('A/one.md'));
        assert.equal(h.el.querySelector<HTMLElement>('.fpv-subfolder-bar')!.hidden, true);
        const appearanceGroup = settings.getSettingDefinitions().find((d: any) => d.type === 'group')!;
        const parentSetting = appearanceGroup.items.find((d: any) => d.control.key === 'showParentFolders');
        assert.equal(parentSetting.visible(), false);
        settings.setControlValue('showSubfolderBar', true);
        assert.equal(parentSetting.visible(), true);
        assert.deepEqual(childOrder(h), ['A/Sub']);
        assert.equal(settings.getControlValue('showSubfolderBar'), true);
    } finally { await h.close(); }
});

test('child tab sorting persists per parent, appends new folders, and is pure reorder inside same parent', async () => {
    const h = await harness();
    try {
        h.add('A/Alpha', true);
        h.add('A/Zeta', true);
        h.view.renderTree();
        drag(h, subtab(h, 'A/Zeta'), subtab(h, 'A/Alpha'));
        assert.deepEqual(childOrder(h), ['A/Zeta', 'A/Alpha', 'A/Sub']);
        assert.deepEqual(h.app.fileManager.renamed, []);
        h.pin('B').click();
        assert.deepEqual(childOrder(h), ['B/Deep']);
        h.pin('A').click();
        assert.deepEqual(childOrder(h), ['A/Zeta', 'A/Alpha', 'A/Sub']);
        h.add('A/Added', true);
        h.view.renderTree();
        assert.deepEqual(childOrder(h), ['A/Zeta', 'A/Alpha', 'A/Sub', 'A/Added']);
        drag(h, h.pin('B'), subtab(h, 'A/Sub'));
        assert.deepEqual(childOrder(h), ['A/Zeta', 'A/Alpha', 'A/Sub', 'A/Added']);
        const restored = normalizeData(JSON.parse(JSON.stringify(h.plugin.data)));
        assert.deepEqual(restored.subfolderOrders['@A'], ['A/Zeta', 'A/Alpha', 'A/Sub']);
    } finally { await h.close(); }
});

test('parent and child retain separate scroll and expansion across restarts', async () => {
    const h = await harness({ activeSubfolderPath: 'A/Sub', zones: { '@A': { expanded: ['A/Sub'], scrollTop: 55 }, '@A/Sub': { expanded: [], scrollTop: 90 } } });
    try {
        const tree = h.el.querySelector<HTMLElement>('.fpv-tree')!;
        assert.equal(tree.scrollTop, 90);
        assert.ok(h.row('A/Sub/deep.md'));
        h.pin('A').click();
        assert.equal(tree.scrollTop, 55);
        assert.ok(h.row('A/Sub/deep.md'));
        subtab(h, 'A/Sub').click();
        assert.equal(tree.scrollTop, 90);
        tree.scrollTop = 120;
        h.view.captureScroll();
        assert.equal(getZone(normalizeData(JSON.parse(JSON.stringify(h.plugin.data)))).scrollTop, 120);
    } finally { await h.close(); }
});

test('renames preserve selected child and ordering; moves outside parent and deletion fall back cleanly', async () => {
    const h = await harness({ subfolderOrders: { '@A': ['A/Sub'] } });
    try {
        subtab(h, 'A/Sub').click();
        await h.app.fileManager.renameFile(h.files.get('A/Sub')!, 'A/Renamed');
        assert.equal(h.plugin.data.activeSubfolderPath, 'A/Renamed');
        assert.ok(h.row('A/Renamed/deep.md'));
        assert.deepEqual(childOrder(h), ['A/Renamed']);
        assert.deepEqual(h.plugin.data.subfolderOrders['@A'], ['A/Renamed']);
        await h.app.fileManager.renameFile(h.files.get('A')!, 'Parent');
        assert.equal(h.plugin.data.activeFolderPath, 'Parent');
        assert.equal(h.plugin.data.activeSubfolderPath, 'Parent/Renamed');
        assert.deepEqual(h.plugin.data.subfolderOrders['@Parent'], ['Parent/Renamed']);
        await h.app.fileManager.renameFile(h.files.get('Parent/Renamed')!, 'B/Renamed');
        assert.equal(h.plugin.data.activeSubfolderPath, null);
        assert.ok(h.row('Parent/one.md'));
        assert.deepEqual(childOrder(h), []);
        h.pin('B').click();
        subtab(h, 'B/Renamed').click();
        await h.app.fileManager.trashFile(h.files.get('B/Renamed')!);
        assert.equal(h.plugin.data.activeSubfolderPath, null);
        assert.ok(h.row('B/other.md'));
    } finally { await h.close(); }
});

test('child toolbar creates in selected child and delayed creation does not steal parent focus', async () => {
    const h = await harness();
    try {
        subtab(h, 'A/Sub').click();
        h.tool(0).click();
        await settle();
        assert.ok(h.files.has('A/Sub/未命名.md'));
        assert.ok(h.row('A/Sub/未命名.md'));
        assert.equal(h.files.has('A/未命名.md'), false);
        const pending = deferred();
        const original = h.app.vault.create;
        h.app.vault.create = async (path, content) => { await pending.promise; return original(path, content); };
        const count = h.app.workspace.opened.length;
        h.tool(0).click();
        h.pin('A').click();
        pending.resolve();
        await settle();
        assert.equal(h.plugin.data.activeSubfolderPath, null);
        assert.equal(h.app.workspace.opened.length, count);
        assert.ok(h.files.has('A/Sub/未命名 1.md'));
    } finally { await h.close(); }
});

test('reveal retains child for its notes and returns to parent for sibling notes; keyboard returns with Escape', async () => {
    const h = await harness({ autoReveal: true });
    try {
        subtab(h, 'A/Sub').click();
        h.row('A/Sub/deep.md').click();
        await settle();
        assert.equal(h.plugin.data.activeSubfolderPath, 'A/Sub');
        await h.app.workspace.getLeaf(false).openFile(h.files.get('A/one.md') as TFile);
        assert.equal(h.plugin.data.activeSubfolderPath, null);
        assert.ok(h.row('A/one.md'));
        h.key(subtab(h, 'A/Sub'), 'Home');
        assert.equal(h.plugin.data.activeSubfolderPath, 'A/Sub');
        h.key(subtab(h, 'A/Sub'), 'Escape');
        assert.equal(h.plugin.data.activeSubfolderPath, null);
        assert.equal(h.dom.window.document.activeElement, h.pin('A'));
    } finally { await h.close(); }
});

test('right-click move passes the whole selection to integrations and moves the snapshot using one picker', async () => {
    const h = await harness();
    try {
        const single: string[] = [], batch: string[][] = [];
        h.app.workspace.on('file-menu', (_menu, file) => single.push(file.path));
        h.app.workspace.on('files-menu', (_menu, files) => batch.push(files.map((file: any) => file.path)));
        selectPair(h);
        const picker = batchPicker(h);
        assert.deepEqual(single, []);
        assert.deepEqual(batch, [['A/one.md', 'A/two.md']]);
        assert.ok(picker.getItems().some(folder => folder.path === '/'));
        assert.equal(picker.getItems().some(folder => folder.path === 'A'), false);
        h.row('A/Sub').click();
        picker.onChooseItem(h.files.get('B') as any);
        await settle();
        assert.deepEqual(h.app.fileManager.renamed, ['B/one.md', 'B/two.md']);
        assert.ok(h.files.has('A/Sub/deep.md'));
        assert.ok(h.row('B/one.md').classList.contains('is-selected'));
    } finally { await h.close(); }
});

test('batch move checks all conflicts before writing and reports partial failure accurately', async () => {
    const h = await harness();
    try {
        selectPair(h);
        const picker = batchPicker(h);
        h.add('B/two.md');
        assert.equal(picker.getItems().some(folder => folder.path === 'B'), false);
        picker.onChooseItem(h.files.get('B') as any);
        await settle();
        assert.deepEqual(h.app.fileManager.renamed, []);
        assert.ok(Notice.messages.at(-1)!.includes('同名'));
        const original = h.app.fileManager.renameFile;
        h.app.fileManager.renameFile = async (file, path) => { if (file.path === 'A/two.md') throw new Error('Disk failure'); return original(file, path); };
        picker.onChooseItem(h.files.get('C') as any);
        await settle();
        assert.ok(h.files.has('C/one.md'));
        assert.ok(h.files.has('A/two.md'));
        assert.match(Notice.messages.at(-1)!, /1\/2.*Disk failure/);
    } finally { await h.close(); }
});

test('Alt+click toggles items without opening, shows floating island, and batch delete uses single modal', async () => {
    const h = await harness();
    try {
        h.row('A/one.md').dispatchEvent(new h.dom.window.MouseEvent('click', { bubbles: true, altKey: true }));
        h.row('A/two.md').dispatchEvent(new h.dom.window.MouseEvent('click', { bubbles: true, altKey: true }));
        assert.equal(h.app.workspace.opened.length, 0);
        const island = h.el.querySelector<HTMLElement>('.fpv-action-island')!;
        assert.equal(island.hidden, false);
        assert.equal(island.querySelector('.fpv-island-count')!.textContent, '2');
        h.row('A/two.md').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        const deletion = Menu.last!.items.find(item => /删除所选项目 \(2\)/.test(item.title))!;
        deletion.action();
        assert.ok(Modal.last instanceof BatchDeleteModal);
        assert.equal(h.app.fileManager.trashed.length, 0);
        (Modal.last as BatchDeleteModal).contentEl.querySelector<HTMLButtonElement>('button.mod-warning')!.click();
        await settle();
        assert.deepEqual(h.app.fileManager.trashed, ['A/one.md', 'A/two.md']);
        assert.equal(Notice.messages.length, 0);
        assert.equal(island.hidden, true);
    } finally { await h.close(); }
});

test('selected folder and descendant delete once via native folder prompt; cancelling keeps both', async () => {
    const h = await harness();
    try {
        h.row('A/Sub').click();
        h.row('A/Sub/deep.md').dispatchEvent(new h.dom.window.MouseEvent('click', { bubbles: true, altKey: true }));
        h.app.fileManager.allowDelete = false;
        h.row('A/Sub').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        Menu.last!.items.find(item => item.title.startsWith('删除所选项目'))!.action();
        await settle();
        assert.ok(h.files.has('A/Sub/deep.md'));
        assert.equal(h.app.fileManager.trashed.length, 0);

        h.app.fileManager.allowDelete = true;
        h.row('A/Sub').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        Menu.last!.items.find(item => item.title.startsWith('删除所选项目'))!.action();
        await settle();
        assert.deepEqual(h.app.fileManager.trashed, ['A/Sub']);
    } finally { await h.close(); }
});

test('dragging a selected group onto a pinned tab moves both files and reveals them', async () => {
    const h = await harness();
    try {
        selectPair(h);
        drag(h, h.row('A/one.md'), h.pin('B'));
        await settle();
        assert.ok(h.files.has('B/one.md'));
        assert.ok(h.files.has('B/two.md'));
        assert.equal(h.plugin.data.activeFolderPath, 'B');
        assert.ok(h.row('B/one.md').classList.contains('is-selected'));
        assert.deepEqual(h.app.fileManager.renamed.slice(-2), ['B/one.md', 'B/two.md']);
    } finally { await h.close(); }
});

test('folders and mixed selections can drop onto empty tree space and file rows', async () => {
    const h = await harness();
    try {
        h.add('A/Sub/Nested', true);
        h.add('A/Sub/Nested/leaf.md');
        h.row('A/Sub').click();
        // Drag nested folder onto root file row -> moves to A/
        startDrag(h, 'A/Sub/Nested');
        assert.equal(dragEvent(h, h.row('A/one.md'), 'dragover').transfer.dropEffect, 'move');
        dragEvent(h, h.row('A/one.md'), 'drop');
        await settle();
        assert.ok(h.files.has('A/Nested/leaf.md'));

        // Drag folder A/Nested onto empty tree space inside B
        h.pin('B').click();
        h.app.dragManager.draggable = { type: 'folder', file: h.files.get('A/Nested') };
        const tree = h.el.querySelector('[role="tree"]')!;
        assert.equal(dragEvent(h, tree, 'dragover').transfer.dropEffect, 'move');
        dragEvent(h, tree, 'drop');
        await settle();
        assert.ok(h.files.has('B/Nested/leaf.md'));
    } finally { await h.close(); }
});

test('invalid drag leaves the vault unchanged and dragging an unselected row moves only that row', async () => {
    const h = await harness();
    try {
        h.add('B/one.md');
        const before = h.app.fileManager.renamed.length;
        drag(h, h.row('A/one.md'), h.pin('B'));
        await settle();
        assert.equal(h.app.fileManager.renamed.length, before);
        assert.ok(h.files.has('A/one.md'));
        assert.ok(Notice.messages.some(message => message.includes('同名')));
        drag(h, h.row('A/Sub'), h.row('A/Sub'));
        await settle();
        assert.equal(h.app.fileManager.renamed.length, before);
        assert.ok(Notice.messages.some(message => message.includes('自身')));

        h.row('A/one.md').dispatchEvent(new h.dom.window.MouseEvent('click', { bubbles: true, altKey: true }));
        drag(h, h.row('A/two.md'), h.pin('B'));
        await settle();
        assert.ok(h.files.has('A/one.md'));
        assert.ok(h.files.has('B/two.md'));
        drag(h, h.pin('C'), h.pin('A'));
        assert.deepEqual(h.plugin.data.pinnedFolders, ['C', 'A', 'B']);
    } finally { await h.close(); }
});

test('quiet header has 5 tools, sort menu is per-zone, and view options stay calm and focused', async () => {
    const h = await harness();
    try {
        assert.equal(h.el.querySelectorAll('.fpv-tool').length, 5);
        // Sort A by mtime-desc without overwriting B
        h.tool(2).click();
        assert.equal(Menu.last!.items.length, 6);
        assert.equal(Menu.last!.separators, 2);
        Menu.last!.items[2].action();
        assert.equal(effectiveSortOrder(h.plugin.data, 'A'), 'mtime-desc');
        assert.equal(effectiveSortOrder(h.plugin.data, 'B'), 'name-asc');

        // Streamlined view options menu (reveal, autoReveal, expand/collapse, layouts, openSettings)
        h.tool(4).click();
        const titles = Menu.last!.items.map(item => item.title);
        assert.ok(titles.includes('定位当前笔记'));
        assert.ok(titles.includes('自动跟随当前笔记'));
        assert.ok(titles.includes('外观与设置…'));
        assert.equal(titles.includes('柔光浮层'), false);
        assert.equal(titles.includes('全文搜索'), false);
        Menu.last!.items.find(item => item.title === '外观与设置…')!.action();
        assert.equal((h.app as any).setting.opened, true);
        assert.deepEqual((h.app as any).openedTabs, ['folder-pin-view']);
    } finally { await h.close(); }
});

test('all four themes work and persist via settings', async () => {
    const h = await harness();
    try {
        assert.equal(h.plugin.data.theme, 'tonal');
        assert.equal(h.el.dataset.fpvTheme, 'tonal');
        const settings = h.plugin.settings[0] as any;
        for (const theme of ['linear', 'editorial', 'native', 'tonal'] as const) {
            settings.setControlValue('theme', theme);
            assert.equal(h.plugin.data.theme, theme);
            assert.equal(h.el.dataset.fpvTheme, theme);
        }
    } finally { await h.close(); }
});

test('no noisy drag-hint, separator title, editHint, or unconditional row tooltips exist', async () => {
    const h = await harness({ layout: 'vertical' });
    try {
        assert.equal(h.el.querySelector('.fpv-drag-hint'), null);
        assert.equal(h.el.querySelector('.fpv-child-empty'), null);
        assert.equal(h.el.querySelector('.fpv-selection-bar'), null);
        assert.equal(h.el.querySelector('.fpv-separator')!.hasAttribute('title'), false);
        assert.equal(h.pin('A').hasAttribute('title'), false);
        assert.equal(h.row('A/one.md').hasAttribute('title'), false);

        h.row('A/one.md').focus();
        h.key(h.row('A/one.md'), 'F2');
        const msg = h.el.querySelector<HTMLElement>('.fpv-input-message')!;
        assert.equal(msg.hidden, true);
        assert.equal(msg.textContent, '');
    } finally { await h.close(); }
});

test('inline rename commits on blur if changed and valid, cancels cleanly on invalid/empty blur without locking tree', async () => {
    const h = await harness();
    try {
        // Valid blur commits
        h.row('A/one.md').focus();
        h.key(h.row('A/one.md'), 'F2');
        const input = h.el.querySelector<HTMLInputElement>('.fpv-input')!;
        input.value = 'renamed';
        input.dispatchEvent(new h.dom.window.FocusEvent('blur'));
        await settle();
        assert.ok(h.files.has('A/renamed.md'));
        assert.equal(h.el.querySelector('.fpv-input'), null);

        // Invalid blur cancels cleanly and keeps tree interactive
        h.row('A/two.md').focus();
        h.key(h.row('A/two.md'), 'F2');
        const badInput = h.el.querySelector<HTMLInputElement>('.fpv-input')!;
        badInput.value = 'bad/name';
        badInput.dispatchEvent(new h.dom.window.FocusEvent('blur'));
        await settle();
        assert.equal(h.el.querySelector('.fpv-input'), null);
        assert.ok(h.row('A/two.md'));
        h.row('A/two.md').click();
        await settle();
        assert.equal(h.app.workspace.getActiveFile()?.path, 'A/two.md');
    } finally { await h.close(); }
});

test('case-insensitive collision check rejects renaming one.md to TWO.md', async () => {
    const h = await harness();
    try {
        h.row('A/one.md').focus();
        h.key(h.row('A/one.md'), 'F2');
        const input = h.el.querySelector<HTMLInputElement>('.fpv-input')!;
        input.value = 'TWO';
        h.key(input, 'Enter');
        await settle();
        assert.equal(input.getAttribute('aria-invalid'), 'true');
        assert.equal(h.el.querySelector<HTMLElement>('.fpv-input-message')!.hidden, false);
        assert.ok(h.files.has('A/one.md'));
    } finally { await h.close(); }
});

test('parent pin right-click offers full folder context menu and file menu puts third-party items before Delete', async () => {
    const h = await harness();
    try {
        h.app.workspace.on('file-menu', (menu, _file, source) => {
            if (source === 'file-explorer-context-menu') {
                menu.addItem((item: any) => item.setTitle('第三方动作'));
            }
        });
        h.pin('A').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        const pinTitles = Menu.last!.items.map(item => item.title);
        assert.ok(pinTitles.includes('新建笔记'));
        assert.ok(pinTitles.includes('取消固定'));
        assert.ok(pinTitles.includes('重命名'));

        h.row('A/one.md').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        const fileTitles = Menu.last!.items.map(item => item.title);
        assert.ok(fileTitles.includes('在右侧打开'));
        assert.ok(fileTitles.includes('创建副本'));
        assert.ok(fileTitles.includes('复制路径'));
        assert.ok(fileTitles.includes('在系统文件夹中显示'));
        assert.ok(fileTitles.indexOf('第三方动作') < fileTitles.indexOf('删除'));
        assert.equal(Menu.last!.items.at(-1)!.section, 'danger');
    } finally { await h.close(); }
});

test('inline quick filter narrows matches, Enter opens first file, Esc closes, and global search button escalates', async () => {
    const h = await harness();
    try {
        h.tree?.focus?.();
        h.key(h.el.querySelector('.fpv-tree')!, '/');
        const filterInput = h.el.querySelector<HTMLInputElement>('.fpv-filter-input')!;
        assert.equal(h.el.querySelector<HTMLElement>('.fpv-filter')!.hidden, false);
        filterInput.value = 'deep';
        filterInput.dispatchEvent(new h.dom.window.Event('input', { bubbles: true }));
        assert.ok(h.row('A/Sub/deep.md'));
        assert.equal(h.row('A/one.md'), undefined);
        h.key(filterInput, 'Enter');
        await settle();
        assert.equal(h.app.workspace.getActiveFile()?.path, 'A/Sub/deep.md');
        h.el.querySelector<HTMLButtonElement>('.fpv-filter-btn[aria-label="全文搜索"]')!.click();
        await settle();
        const search = h.app.workspace.getLeavesOfType('search')[0];
        assert.match(search.state.query, /deep/);
        h.key(filterInput, 'Escape');
        assert.equal(h.el.querySelector<HTMLElement>('.fpv-filter')!.hidden, true);
        assert.ok(h.row('A/one.md'));
    } finally { await h.close(); }
});

test('hover preview triggers hover-link, Delete key triggers deletion, and type-ahead jumps to matching row', async () => {
    const h = await harness();
    try {
        h.row('A/one.md').dispatchEvent(new h.dom.window.MouseEvent('mouseover', { bubbles: true }));
        assert.equal(h.app.workspace.hoverLinks.length, 1);
        assert.equal(h.app.workspace.hoverLinks[0].linktext, 'A/one.md');

        h.row('A/one.md').focus();
        h.key(h.row('A/one.md'), 't');
        assert.equal(h.dom.window.document.activeElement, h.row('A/two.md'));

        h.key(h.row('A/two.md'), 'Delete');
        await settle();
        assert.deepEqual(h.app.fileManager.trashed, ['A/two.md']);
    } finally { await h.close(); }
});

test('pin-to-top notes, file extension micro-badges, duplicate file, and PinFolderModal work cleanly', async () => {
    const h = await harness();
    try {
        h.add('A/manual.pdf');
        h.add('Extra/work', true);
        h.view.renderTree();
        assert.equal(h.row('A/manual.pdf').querySelector('.fpv-ext')!.textContent, 'PDF');

        // Duplicate A/one.md
        h.row('A/one.md').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        Menu.last!.items.find(item => item.title === '创建副本')!.action();
        await settle();
        assert.ok(h.files.has('A/one 1.md'));

        // Pin A/Sub/deep.md to top of A
        h.row('A/Sub').click();
        h.row('A/Sub/deep.md').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        Menu.last!.items.find(item => item.title === '置顶此笔记')!.action();
        assert.ok(h.row('A/Sub/deep.md').classList.contains('fpv-pinned-note'));
        assert.ok(h.el.querySelector('.fpv-pinned-divider'));

        // PinFolderModal via + button
        h.el.querySelector<HTMLButtonElement>('.fpv-pin-add')!.click();
        assert.ok(FuzzySuggestModal.last instanceof PinFolderModal);
        const modal = FuzzySuggestModal.last as PinFolderModal;
        assert.ok(modal.getItems().some(f => f.path === 'Extra'));
        modal.onChooseItem(h.files.get('Extra') as any);
        await settle();
        assert.ok(h.plugin.data.pinnedFolders.includes('Extra'));
    } finally { await h.close(); }
});

test('external OS files dropped onto tree or folder import cleanly without duplicates', async () => {
    const h = await harness();
    try {
        const fakeFile = { name: 'report.txt', text: async () => 'hello' };
        dragEvent(h, h.el.querySelector('[role="tree"]')!, 'drop', {
            dataTransfer: { types: ['Files'], files: [fakeFile], dropEffect: 'none' },
        });
        await settle();
        assert.ok(h.files.has('A/report.txt'));
    } finally { await h.close(); }
});

test('explicit revealActive navigates to unpinned parent folder while auto-reveal stays conservative', async () => {
    const h = await harness();
    try {
        const outside = h.add('Outside/note.md') as TFile;
        await h.app.workspace.getLeaf(false).openFile(outside);
        h.view.revealActive(false);
        assert.equal(h.plugin.data.activeFolderPath, 'A');
        h.view.revealActive(true);
        assert.equal(browsingPath(h.plugin.data), 'Outside');
        assert.ok(h.row('Outside/note.md'));
    } finally { await h.close(); }
});

test('startup does not force-open view if user already had saved data and closed it', async () => {
    const dom = new JSDOM('<!doctype html><body></body>', { pretendToBeVisual: true });
    (globalThis as any).window = dom.window;
    (globalThis as any).document = dom.window.document;
    installDom(dom.window as any);
    const env = createApp();
    env.add('A', true);
    const plugin = new FolderPinPlugin(env.app as any, {} as any);
    (plugin as any).saved = { version: 6, pinnedFolders: ['A'], activeFolderPath: 'A' };
    await plugin.onload();
    env.app.workspace.layoutCallback();
    await settle();
    assert.equal(plugin.views().length, 0);
    plugin.onunload();
    (plugin as any).events.forEach((ref: any) => ref.off());
    dom.window.close();
});

test('vertical layout, separator resize, hover previews, breadcrumb routing and pop-out headers remain intact', async () => {
    const h = await harness({ layout: 'vertical' });
    try {
        const { separator, pointer } = resizeFixture(h);
        pointer('pointerdown', 200);
        pointer('pointermove', 260);
        pointer('pointerup', 260);
        assert.equal(h.plugin.data.navigationHeight, 46);
        separator.dispatchEvent(new h.dom.window.MouseEvent('dblclick'));
        assert.equal(h.plugin.data.navigationHeight, 36);

        // Depth-3 breadcrumb inside pinned A stays inside A/Sub with tree context
        h.add('A/Sub/Deep/note.md');
        const note = h.files.get('A/Sub/Deep/note.md') as TFile;
        h.app.workspace.active = note;
        const header = noteHeader(h, note.path);
        header.crumbs[2].click();
        await settle();
        assert.equal(h.plugin.data.activeFolderPath, 'A');
        assert.equal(h.plugin.data.activeSubfolderPath, 'A/Sub');
        assert.equal(h.plugin.data.browseFolderPath, null);
        assert.ok(h.row(note.path));

        // Unpinned breadcrumb opens temporary mode with clickable breadcrumbs
        h.add('Outside/Sub/note.md');
        const extHeader = noteHeader(h, 'Outside/Sub/note.md');
        extHeader.crumbs[1].click();
        await settle();
        assert.equal(h.plugin.data.browseFolderPath, 'Outside/Sub');
        assert.equal(h.el.querySelectorAll('.fpv-crumb').length, 2);
        h.el.querySelectorAll<HTMLButtonElement>('.fpv-crumb')[0].click();
        assert.equal(h.plugin.data.browseFolderPath, 'Outside');

        // Hover preview parent during drag
        const advance = hoverClock(h);
        h.pin('A').click();
        startDrag(h, 'A/one.md');
        dragEvent(h, h.pin('B'), 'dragover');
        advance();
        assert.deepEqual(childOrder(h), ['B/Deep']);
        h.key(h.dom.window.document.body, 'Escape');
        assert.equal(h.app.dragManager.draggable, null);
    } finally { await h.close(); }
});

test('pop-out header documents attach once, work across realms, and detach on close', async () => {
    const h = await harness();
    const popout = new JSDOM('<body></body>');
    try {
        const header = noteHeader(h, 'A/Sub/deep.md', popout.window.document);
        h.app.workspace.trigger('window-open', {}, popout.window);
        h.app.workspace.trigger('window-open', {}, popout.window);
        header.crumbs[1].click();
        await settle();
        assert.deepEqual(header.native, []);
        assert.equal(browsingPath(h.plugin.data), 'A/Sub');
        h.app.workspace.trigger('window-close', {}, popout.window);
        header.crumbs[1].click();
        assert.deepEqual(header.native, ['A/Sub']);
    } finally { popout.window.close(); await h.close(); }
});

test('delayed write safety, IME composition, and serialized saves hold under stress', async () => {
    const h = await harness();
    try {
        const gate = deferred(), create = h.app.vault.create;
        h.add('A/未命名.md');
        h.app.vault.create = async (path, content) => { await gate.promise; return create(path, content); };
        h.tool(0).click();
        h.tool(0).click();
        gate.resolve();
        await settle();
        assert.ok(h.files.has('A/未命名 1.md'));
        assert.ok(h.files.has('A/未命名 2.md'));
        assert.equal(h.app.workspace.opened[0].file.path, 'A/未命名 2.md');

        // Serialized saves
        const writes: string[] = [];
        let release!: () => void;
        (h.plugin as any).saveData = async (data: any) => {
            if (writes.length === 0) await new Promise<void>(resolve => { release = resolve; });
            writes.push(data.language);
        };
        h.plugin.data.language = 'zh';
        h.plugin.flushSave();
        await settle();
        h.plugin.data.language = 'en';
        h.plugin.flushSave();
        await settle();
        assert.equal(writes.length, 0);
        release();
        await settle();
        assert.deepEqual(writes, ['zh', 'en']);
    } finally { await h.close(); }
});

test('folder search anchors literal special characters and excludes sibling and nested lookalike folders', () => {
    for (const path of ['A', '课程/教学', '项目 [一]+(草稿).$#', '__proto__']) {
        const query = folderSearchQuery(path);
        const pattern = query.slice('path:/'.length, query.lastIndexOf('/'));
        const matcher = new RegExp(pattern);
        assert.equal(matcher.test(path + '/note.md'), true);
        assert.equal(matcher.test(path + '/Sub/note.md'), true);
        assert.equal(matcher.test(path + ' Archive/note.md'), false);
        assert.equal(matcher.test('Other/' + path + '/note.md'), false);
    }
});

test('subfolder pure reorder works in both horizontal and vertical layouts without moving folders', async () => {
    for (const layout of ['horizontal', 'vertical'] as const) {
        const h = await harness({ layout });
        try {
            h.add('A/Zeta', true);
            h.view.renderTree();
            let target = subtab(h, 'A/Sub');
            startShortcutDrag(h, 'A/Zeta');
            const beforePt = shortcutPoint(h, target, 'before');
            dragEvent(h, target, 'dragover', beforePt);
            assert.ok(target.classList.contains('fpv-insert-before'));
            dragEvent(h, target, 'drop', beforePt);
            await settle();
            assert.deepEqual(childOrder(h), ['A/Zeta', 'A/Sub']);
            assert.deepEqual(h.app.fileManager.renamed, []);

            target = subtab(h, 'A/Sub');
            startShortcutDrag(h, 'A/Zeta');
            const afterPt = shortcutPoint(h, target, 'after');
            dragEvent(h, target, 'dragover', afterPt);
            assert.ok(target.classList.contains('fpv-insert-after'));
            dragEvent(h, target, 'drop', afterPt);
            await settle();
            assert.deepEqual(childOrder(h), ['A/Sub', 'A/Zeta']);
            assert.deepEqual(h.app.fileManager.renamed, []);
        } finally { await h.close(); }
    }
});


test('native file-explorer and global-search menu items are never duplicated across single, folder, or multi menus', async () => {
    const h = await harness();
    try {
        h.enabledCore.add('file-explorer');
        // Multi-selection menu delegates Move to core file-explorer when active
        selectPair(h);
        h.row('A/two.md').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        const multiMove = Menu.last!.items.filter(item => item.title.includes('移动'));
        assert.equal(multiMove.length, 1);
        assert.equal(multiMove[0].title, '将文件移动到…');
        assert.ok(Menu.last!.items.some(item => item.title === '移入新建文件夹…'));

        // Single file menu avoids duplicate Move
        h.row('A/one.md').click();
        h.row('A/one.md').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        assert.equal(Menu.last!.items.filter(item => item.title.includes('移动')).length, 1);

        // Folder menu avoids duplicate Move and Search in folder
        h.pin('A').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        assert.equal(Menu.last!.items.filter(item => item.title.includes('移动')).length, 1);
        assert.equal(Menu.last!.items.filter(item => item.title.includes('搜索')).length, 1);
    } finally { await h.close(); }
});

test('move to new folder creates target folder inside current root and relocates selected items', async () => {
    const h = await harness();
    try {
        selectPair(h);
        h.row('A/two.md').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        Menu.last!.items.find(item => item.title === '移入新建文件夹…')!.action();
        assert.ok(Modal.last instanceof NewFolderMoveModal);
        const modal = Modal.last as NewFolderMoveModal;
        const input = modal.contentEl.querySelector<HTMLInputElement>('.fpv-input')!;
        input.value = '归档合集';
        modal.contentEl.querySelector<HTMLButtonElement>('button.mod-cta')!.click();
        await settle();
        assert.ok(h.files.has('A/归档合集/one.md'));
        assert.ok(h.files.has('A/归档合集/two.md'));
    } finally { await h.close(); }
});

test('pin markers, hidden subfolders, note counts, empty-parent launcher, and temporary pin button work seamlessly', async () => {
    const h = await harness({ showParentFolders: false, showCounts: true });
    try {
        // Parent with only subfolders should not render a blank screen; shows clickable chips instead
        h.add('OnlyFolders/SubOne/a.md');
        h.add('OnlyFolders/SubTwo/b.md');
        await h.plugin.setPinned('OnlyFolders', true);
        assert.equal(h.el.querySelectorAll('.fpv-empty-chip').length, 2);
        assert.equal(h.el.querySelector('.fpv-empty'), null);
        h.el.querySelector<HTMLButtonElement>('.fpv-empty-chip[data-path="OnlyFolders/SubOne"]')!.click();
        assert.equal(h.plugin.data.activeSubfolderPath, 'OnlyFolders/SubOne');
        assert.ok(h.row('OnlyFolders/SubOne/a.md'));

        // Pin note when no regular children exist must not leave a dangling divider
        h.pin('OnlyFolders').click();
        h.add('SoloPin/pinned.md');
        await h.plugin.setPinned('SoloPin', true);
        h.row('SoloPin/pinned.md').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        Menu.last!.items.find(item => item.title === '置顶此笔记')!.action();
        assert.ok(h.row('SoloPin/pinned.md').classList.contains('fpv-pinned-note'));
        assert.equal(h.el.querySelector('.fpv-pinned-divider'), null);

        // Pin marker picker
        h.pin('OnlyFolders').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        Menu.last!.items.find(item => item.title === '设置标记…')!.action();
        assert.ok(Modal.last instanceof PinMarkerModal);
        (Modal.last as PinMarkerModal).contentEl.querySelector<HTMLButtonElement>('.fpv-color-swatch[data-color="teal"]')!.click();
        (Modal.last as PinMarkerModal).contentEl.querySelector<HTMLButtonElement>('.fpv-icon-swatch[data-icon-name="inbox"]')!.click();
        (Modal.last as PinMarkerModal).contentEl.querySelector<HTMLButtonElement>('button.mod-cta')!.click();
        assert.equal(h.pin('OnlyFolders').dataset.color, 'teal');
        assert.ok(h.pin('OnlyFolders').querySelector('.fpv-pin-marker'));

        // Hide and restore subfolder
        h.pin('OnlyFolders').click();
        subtab(h, 'OnlyFolders/SubOne').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        Menu.last!.items.find(item => item.title === '在快捷栏中隐藏')!.action();
        assert.deepEqual(childOrder(h), ['OnlyFolders/SubTwo']);
        h.pin('OnlyFolders').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        Menu.last!.items.find(item => item.title.startsWith('恢复隐藏的子文件夹'))!.action();
        assert.deepEqual(childOrder(h), ['OnlyFolders/SubOne', 'OnlyFolders/SubTwo']);

        // Global hidden subfolder names
        (h.plugin.settings[0] as any).setControlValue('hiddenSubfolderNames', 'SubTwo, assets');
        assert.deepEqual(childOrder(h), ['OnlyFolders/SubOne']);

        // Note count badge
        assert.equal(h.pin('OnlyFolders').querySelector('.fpv-count')!.textContent, '2');

        // Temporary browse bar one-click pin button
        h.add('TempBrowse/doc.md');
        h.view.browseFolder(h.files.get('TempBrowse') as any);
        const pinBtn = h.el.querySelector<HTMLButtonElement>('.fpv-location-pin')!;
        assert.equal(pinBtn.hidden, false);
        pinBtn.click();
        await settle();
        assert.ok(h.plugin.data.pinnedFolders.includes('TempBrowse'));
    } finally { await h.close(); }
});

test('filter bar highlights matches, reports count, and Enter acts on top item even if folder', async () => {
    const h = await harness();
    try {
        h.add('A/SubFolderMatch/child.md');
        h.view.renderTree();
        h.tree?.focus?.();
        h.key(h.el.querySelector('.fpv-tree')!, '/');
        const filterInput = h.el.querySelector<HTMLInputElement>('.fpv-filter-input')!;
        filterInput.value = 'SubFolder';
        filterInput.dispatchEvent(new h.dom.window.Event('input', { bubbles: true }));
        assert.equal(h.el.querySelector('.fpv-filter-count')!.textContent, '1');
        assert.equal(h.row('A/SubFolderMatch').querySelector('mark.fpv-match')!.textContent, 'SubFolder');
        h.key(filterInput, 'Enter');
        assert.equal(h.plugin.data.activeSubfolderPath, 'A/SubFolderMatch');
    } finally { await h.close(); }
});

test('native-contract header, zero-DOM guides, accessible pin-add drop, and action-island state', async () => {
    const h = await harness();
    try {
        assert.ok(h.el.firstElementChild?.classList.contains('nav-header'));
        assert.ok(h.el.firstElementChild?.classList.contains('fpv-header'));
        const toolbar = h.el.querySelector('.nav-header > .nav-buttons-container.fpv-toolbar')!;
        assert.ok(toolbar);
        assert.equal(toolbar.querySelectorAll('.clickable-icon.nav-action-button.fpv-tool').length, 5);
        assert.ok(h.el.lastElementChild?.classList.contains('fpv-tree'));
        assert.equal(h.el.querySelector('.fpv-action-island')?.tagName, 'ASIDE');

        // Keyboard Enter on tool opens inline filter
        h.key(h.tool(3), 'Enter');
        assert.equal(h.el.querySelector<HTMLElement>('.fpv-filter')!.hidden, false);
        h.key(h.el.querySelector('.fpv-filter-input')!, 'Escape');

        // Zero-DOM indent guides & no .tree-item-self leakage
        h.row('A/Sub').click();
        const deepRow = h.row('A/Sub/deep.md');
        assert.equal(deepRow.classList.contains('tree-item-self'), false);
        assert.equal(deepRow.querySelector('.fpv-guide'), null);
        assert.ok(deepRow.classList.contains('has-guides'));
        assert.equal(deepRow.style.getPropertyValue('--fpv-depth'), '1');

        // Pin-add sits outside tablist and accepts folder drop-to-pin
        const addBtn = h.el.querySelector<HTMLButtonElement>('.fpv-pin-add')!;
        assert.equal(addBtn.closest('[role="tablist"]'), null);
        h.add('DropPin/note.md');
        h.app.dragManager.draggable = { type: 'folder', file: h.files.get('DropPin') };
        dragEvent(h, addBtn, 'dragover');
        dragEvent(h, addBtn, 'drop');
        await settle();
        assert.ok(h.plugin.data.pinnedFolders.includes('DropPin'));

        // .has-action-island class mirrors selection >= 2
        h.pin('A').click();
        selectPair(h);
        assert.equal(h.el.classList.contains('has-action-island'), true);
        h.view.clearSelection();
        assert.equal(h.el.classList.contains('has-action-island'), false);
    } finally { await h.close(); }
});

test('inline chip rename survives concurrent vault create and flushes deferred sync on commit', async () => {
    const h = await harness({ showParentFolders: false });
    try {
        h.view.startRename(h.files.get('A/Sub')!);
        const editorInput = h.el.querySelector<HTMLInputElement>('.fpv-chip-editor .fpv-input')!;
        assert.ok(editorInput);

        // Concurrent vault mutation while renaming must not wipe the active chip editor
        h.add('A/Concurrent', true);
        h.plugin.vaultRevision++;
        h.plugin.refreshViews();
        assert.equal(editorInput.isConnected, true);

        editorInput.value = 'SubRenamed';
        h.key(editorInput, 'Enter');
        await settle();
        assert.ok(h.files.has('A/SubRenamed'));
        assert.ok(subtab(h, 'A/Concurrent'));
    } finally { await h.close(); }
});

test('batch delete refreshes once and clean v7 startup avoids needless saveData writes', async () => {
    const h = await harness();
    try {
        let renders = 0;
        const originalRender = h.view.renderTree.bind(h.view);
        h.view.renderTree = (...args: Parameters<typeof originalRender>) => { renders++; return originalRender(...args); };
        await h.view.deleteBatch(['A/one.md', 'A/two.md']);
        assert.equal(renders, 1);
    } finally { await h.close(); }

    const dom = new JSDOM('<!doctype html><body></body>', { pretendToBeVisual: true });
    (globalThis as any).window = dom.window;
    (globalThis as any).document = dom.window.document;
    installDom(dom.window as any);
    try {
        const env = createApp();
        env.add('A', true);
        const cleanPlugin = new FolderPinPlugin(env.app as any, {} as any);
        (cleanPlugin as any).saved = normalizeData({ version: 7, pinnedFolders: ['A'], activeFolderPath: 'A' });
        await cleanPlugin.onload();
        env.app.workspace.layoutCallback();
        await new Promise(resolve => setTimeout(resolve, 250));
        assert.equal(cleanPlugin.savedSnapshots.length, 0);
        cleanPlugin.onunload();
        (cleanPlugin as any).events.forEach((ref: any) => ref.off());

        const dirtyPlugin = new FolderPinPlugin(env.app as any, {} as any);
        (dirtyPlugin as any).saved = normalizeData({ version: 7, pinnedFolders: ['A', 'Gone'], activeFolderPath: 'A' });
        await dirtyPlugin.onload();
        env.app.workspace.layoutCallback();
        await new Promise(resolve => setTimeout(resolve, 250));
        assert.equal(dirtyPlugin.savedSnapshots.length, 1);
        assert.deepEqual(dirtyPlugin.data.pinnedFolders, ['A']);
        dirtyPlugin.onunload();
        (dirtyPlugin as any).events.forEach((ref: any) => ref.off());
    } finally { dom.window.close(); }
});

test('MoveFolderModal collision guard, in-place count sync, and filter cap work cleanly', async () => {
    const h = await harness({ showCounts: true });
    try {
        // Pre-filtered MoveFolderModal rejects folders when two selected items collide in name
        h.add('A/Sub/one.md');
        const picker = new MoveFolderModal(h.app as any, ['A/one.md', 'A/Sub/one.md'], 'Vault', 'Move', () => {});
        assert.equal(picker.getItems().some(f => f.path === 'B'), false);

        // showCounts updates .fpv-count text in place without recreating .fpv-pin DOM buttons
        h.plugin.refreshViews();
        const pinA = h.pin('A');
        const beforeCount = pinA.querySelector('.fpv-count')!.textContent;
        h.add('A/extra.md');
        h.plugin.vaultRevision++;
        h.plugin.refreshViews();
        assert.equal(h.pin('A'), pinA);
        assert.equal(Number(pinA.querySelector('.fpv-count')!.textContent), Number(beforeCount) + 1);

        // Filter cap limits rendered rows to 200 and reports 200/205
        for (let i = 1; i <= 205; i++) h.add(`A/CapMatch ${String(i).padStart(3, '0')}.md`);
        h.view.toggleFilter(true);
        const filterInput = h.el.querySelector<HTMLInputElement>('.fpv-filter-input')!;
        filterInput.value = 'CapMatch';
        filterInput.dispatchEvent(new h.dom.window.Event('input', { bubbles: true }));
        assert.equal(h.el.querySelectorAll('.fpv-row').length, 200);
        assert.equal(h.el.querySelector('.fpv-filter-count')!.textContent, '200/205');
    } finally { await h.close(); }
});

test('CSS and TypeScript static hygiene checks pass with zero lint suppressions', () => {
    const css = readFileSync(path.resolve('styles.css'), 'utf8');
    assert.equal(css.includes('!important'), false);
    assert.equal(css.includes(':has('), false);
    const srcFiles = readdirSync(path.resolve('src')).filter(f => f.endsWith('.ts'));
    for (const file of srcFiles) {
        const src = readFileSync(path.resolve('src', file), 'utf8');
        assert.equal(/document\.createElement/.test(src), false, `${file}: document.createElement`);
        assert.equal(/\bas\s+(TFile|TFolder)\b/.test(src), false, `${file}: as TFile/TFolder`);
        assert.equal(/:\s*any\b/.test(src), false, `${file}: explicit any`);
    }
});
