import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { ancestorPaths, browsingPath, comparator, containsPath, entryPath, getZone, normalizeData, remapData, removePath, revealScroll, revealZone, validName } from '../src/model';
import { resolveLanguage, translate } from '../src/i18n';
import FolderPinPlugin from '../src/main';
import { createUntitled } from '../src/create';
import { planMove } from '../src/move';
import { createApp, FileView, FuzzySuggestModal, installDom, Menu, Notice, TFile } from './obsidian';
import { MoveFolderModal } from '../src/move-picker';
import { folderSearchQuery, nativeDragPaths } from '../src/native';

test('migrate legacy settings without losing pins, selection, sort or expansion', () => {
    const data = normalizeData({ pinnedFolders: ['A', 'B', 'A'], activeFolderPath: 'B', sortOrder: 'desc', expandedFolders: ['A/one', 'B/two'] });
    assert.deepEqual(data.pinnedFolders, ['A', 'B']); assert.equal(data.activeFolderPath, 'B');
    assert.equal(data.sortOrder, 'name-desc'); assert.equal(data.language, 'auto'); assert.equal(data.autoReveal, false);
    assert.deepEqual(getZone(data, 'A').expanded, ['A/one']); assert.deepEqual(getZone(data, 'B').expanded, ['B/two']);
});
test('malformed settings are repaired and defaults never share arrays', () => {
    const data = normalizeData({ pinnedFolders: ['A', 4, null, '../x', '/'], activeFolderPath: 'gone', zones: { '@A': { scrollTop: -3, expanded: 'oops' } } });
    assert.deepEqual(data.pinnedFolders, ['A']); assert.equal(data.activeFolderPath, 'A'); assert.equal(getZone(data).scrollTop, 0);
    data.pinnedFolders.push('B'); assert.deepEqual(normalizeData(null).pinnedFolders, []);
    assert.deepEqual(normalizeData([]).pinnedFolders, []);
});
test('zone keys safely support folder names such as __proto__', () => {
    const data = normalizeData({ pinnedFolders: ['__proto__'] }); getZone(data).scrollTop = 40;
    assert.equal(getZone(normalizeData(JSON.parse(JSON.stringify(data)))).scrollTop, 40);
});
test('path boundaries do not confuse Notes with Notes Archive', () => {
    assert.equal(containsPath('Notes', 'Notes Archive/a.md'), false); assert.equal(containsPath('Notes', 'Notes/a.md'), true);
});
test('reveal prefers current region, otherwise deepest pinned ancestor, and never invents pins', () => {
    const pins = ['A', 'A/B', 'C'];
    assert.equal(revealZone(pins, 'A', 'A/B/c.md'), 'A'); assert.equal(revealZone(pins, 'C', 'A/B/c.md'), 'A/B');
    assert.equal(revealZone(pins, 'A', 'Other/c.md'), undefined); assert.equal(revealZone([], null, 'Other/c.md'), null);
});
test('ancestors stop at the selected root', () => {
    assert.deepEqual(ancestorPaths('A/B/C/d.md', 'A'), ['A/B', 'A/B/C']);
    assert.deepEqual(ancestorPaths('A/B.md', null), ['A']); assert.deepEqual(ancestorPaths('a.md', null), []);
});
test('renaming parent remaps pins, active region and every nested zone but preserves scroll', () => {
    const data = normalizeData({ pinnedFolders: ['A', 'A/Sub', 'AB'], activeFolderPath: 'A/Sub' });
    getZone(data).expanded = ['A/Sub/Deep']; getZone(data).scrollTop = 160;
    remapData(data, 'A', 'Renamed');
    assert.deepEqual(data.pinnedFolders, ['Renamed', 'Renamed/Sub', 'AB']); assert.equal(data.activeFolderPath, 'Renamed/Sub');
    assert.deepEqual(getZone(data), { expanded: ['Renamed/Sub/Deep'], scrollTop: 160 });
});
test('deleting a parent cleans descendants and chooses a surviving neighbouring region', () => {
    const data = normalizeData({ pinnedFolders: ['A', 'A/Sub', 'B'], activeFolderPath: 'A/Sub' });
    removePath(data, 'A'); assert.deepEqual(data.pinnedFolders, ['B']); assert.equal(data.activeFolderPath, 'B');
    removePath(data, 'B'); assert.equal(data.activeFolderPath, null);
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
        const compare = comparator(mode, 'en'); assert.equal(Math.sign(compare(a, b)), expected);
        assert.equal(compare({ name: 'Z', folder: true }, a), -1);
    }
    assert.equal(Math.sign(comparator('mtime-desc', 'en')(a, { ...b, mtime: 20 })), -1);
});
test('name validation blocks traversal, reserved names and separators while accepting Chinese', () => {
    for (const name of ['..', '.', '', 'a/b', 'a\\b', 'a:b', 'NUL.md', 'COM1', 'tail.', ' bad', 'bad\n']) assert.equal(validName(name), false, name);
    for (const name of ['教学计划', 'Note 2', 'CONtext', 'a.b']) assert.equal(validName(name), true, name);
});
test('new note and rename paths preserve extensions without duplicating them', () => {
    assert.equal(entryPath('/', '笔记', 'md'), '笔记.md'); assert.equal(entryPath('A', 'test.MD', 'md'), 'A/test.MD');
    assert.equal(entryPath('A', 'paper.pdf', 'pdf'), 'A/paper.pdf'); assert.equal(entryPath('', 'folder'), 'folder');
});
test('minimal horizontal reveal handles both edges, long labels and hidden panels', () => {
    assert.equal(revealScroll(0, 200, 230, 100), 130); assert.equal(revealScroll(150, 200, 80, 100), 80);
    assert.equal(revealScroll(100, 200, 120, 80), 100); assert.equal(revealScroll(0, 200, 100, 300), 100);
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
    assert.equal(resolveLanguage('auto', 'zh-TW'), 'zh'); assert.equal(resolveLanguage('auto', 'fr'), 'en');
    assert.equal(resolveLanguage('en', 'zh'), 'en'); assert.equal(translate('zh', 'newNote'), '新建笔记');
    assert.equal(translate('en', 'mtime-desc'), 'Modified time (new to old)');
});

async function harness(options: any = {}) {
    const dom = new JSDOM('<!doctype html><body></body>', { pretendToBeVisual: true });
    (globalThis as any).window = dom.window; (globalThis as any).document = dom.window.document;
    installDom(dom.window as any); Menu.last = null; Notice.messages = [];
    const env = createApp();
    ['A/Sub', 'B/Deep', 'C'].forEach(path => env.add(path, true));
    ['A/one.md', 'A/two.md', 'A/Sub/deep.md', 'B/other.md', 'B/Deep/deeper.md'].forEach(path => env.add(path));
    const plugin = new FolderPinPlugin(env.app as any, {} as any);
    (plugin as any).saved = { pinnedFolders: ['A', 'B', 'C'], activeFolderPath: 'A', ...options };
    await plugin.onload(); await plugin.activateView();
    const view = plugin.views()[0]; const el = view.contentEl;
    return { ...env, dom, plugin, view, el,
        row: (path: string) => [...el.querySelectorAll<HTMLElement>('.fpv-row')].find(row => row.dataset.path === path)!,
        pin: (path: string) => [...el.querySelectorAll<HTMLButtonElement>('.fpv-pin')].find(button => button.dataset.path === path)!,
        tool: (index: number) => el.querySelectorAll<HTMLButtonElement>('.fpv-tool')[index],
        key: (target: Element, key: string, extra = {}) => target.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...extra })),
        async close() { await view.onClose(); plugin.onunload(); (view as any).cleanup.forEach((fn: any) => fn()); (plugin as any).events.forEach((ref: any) => ref.off()); dom.window.close(); },
    };
}
const settle = () => new Promise(resolve => setTimeout(resolve, 0));
const subtab = (h: Awaited<ReturnType<typeof harness>>, path: string): HTMLButtonElement =>
    [...h.el.querySelectorAll<HTMLButtonElement>('.fpv-subfolder')].find(button => button.dataset.path === path)!;
const childOrder = (h: Awaited<ReturnType<typeof harness>>) =>
    [...h.el.querySelectorAll<HTMLButtonElement>('.fpv-subfolder')].map(button => button.dataset.path);
function selectPair(h: Awaited<ReturnType<typeof harness>>) {
    h.view.toggleSelectionMode(true);
    for (const path of ['A/one.md', 'A/two.md']) h.row(path).click();
}
function batchPicker(h: Awaited<ReturnType<typeof harness>>): MoveFolderModal {
    h.row('A/two.md').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
    Menu.last!.items.find(item => item.title.startsWith('移动所选项目'))!.action();
    return FuzzySuggestModal.last as MoveFolderModal;
}

test('second row defaults on, has only direct subfolders, filters the tree and parent click always resets it', async () => {
    const h = await harness();
    try {
        h.add('A/Sub/Deep', true); h.add('A/Sub/Deep/note.md'); h.view.renderTree();
        assert.equal(h.plugin.data.showSubfolderBar, true);
        assert.deepEqual(childOrder(h), ['A/Sub']);
        assert.ok(h.row('A/one.md')); assert.ok(h.row('A/Sub'));
        subtab(h, 'A/Sub').click();
        assert.equal(h.plugin.data.activeFolderPath, 'A'); assert.equal(h.plugin.data.activeSubfolderPath, 'A/Sub');
        assert.equal(h.pin('A').getAttribute('aria-selected'), 'true');
        assert.equal(subtab(h, 'A/Sub').getAttribute('aria-selected'), 'true');
        assert.equal(h.row('A/one.md'), undefined); assert.equal(h.row('A/Sub'), undefined);
        assert.ok(h.row('A/Sub/deep.md')); h.row('A/Sub/Deep').click(); assert.ok(h.row('A/Sub/Deep/note.md'));
        h.pin('A').click();
        assert.equal(h.plugin.data.activeSubfolderPath, null); assert.ok(h.row('A/one.md')); assert.ok(h.row('A/Sub'));
        assert.equal(subtab(h, 'A/Sub').getAttribute('aria-selected'), 'false');
        h.pin('C').click(); assert.equal(h.el.querySelector<HTMLElement>('.fpv-subfolder-bar')!.hidden, true);
    } finally { await h.close(); }
});

test('settings hide subfolder row, return to parent, and retain manual ordering when enabled again', async () => {
    const h = await harness({ subfolderOrders: { '@A': ['A/Sub'] } });
    try {
        subtab(h, 'A/Sub').click();
        const settings = h.plugin.settings[0] as any;
        settings.setControlValue('showSubfolderBar', false);
        assert.equal(h.plugin.data.activeSubfolderPath, null); assert.ok(h.row('A/one.md'));
        assert.equal(h.el.querySelector<HTMLElement>('.fpv-subfolder-bar')!.hidden, true);
        settings.setControlValue('showSubfolderBar', true);
        assert.deepEqual(childOrder(h), ['A/Sub']); assert.equal(settings.getControlValue('showSubfolderBar'), true);
    } finally { await h.close(); }
});

test('child tab sorting persists per parent, appends new folders, and cannot reorder first-row tabs', async () => {
    const h = await harness();
    try {
        h.add('A/Alpha', true); h.add('A/Zeta', true); h.view.renderTree();
        drag(h, subtab(h, 'A/Zeta'), subtab(h, 'A/Alpha'));
        assert.deepEqual(childOrder(h), ['A/Zeta', 'A/Alpha', 'A/Sub']);
        assert.deepEqual(h.app.fileManager.renamed, []);
        h.pin('B').click(); assert.deepEqual(childOrder(h), ['B/Deep']); h.pin('A').click();
        assert.deepEqual(childOrder(h), ['A/Zeta', 'A/Alpha', 'A/Sub']);
        h.add('A/Added', true); h.view.renderTree();
        assert.deepEqual(childOrder(h), ['A/Zeta', 'A/Alpha', 'A/Sub', 'A/Added']);
        drag(h, h.pin('B'), subtab(h, 'A/Sub'));
        assert.deepEqual(childOrder(h), ['A/Zeta', 'A/Alpha', 'A/Sub', 'A/Added']);
        const restored = normalizeData(JSON.parse(JSON.stringify(h.plugin.data)));
        assert.deepEqual(restored.subfolderOrders['@A'], ['A/Zeta', 'A/Alpha', 'A/Sub']);
    } finally { await h.close(); }
});

test('parent and child retain separate scroll and expansion across restarts', async () => {
    const h = await harness({ activeSubfolderPath: 'A/Sub', zones: {
        '@A': { expanded: ['A/Sub'], scrollTop: 55 }, '@A/Sub': { expanded: [], scrollTop: 90 },
    } });
    try {
        const tree = h.el.querySelector<HTMLElement>('.fpv-tree')!;
        assert.equal(tree.scrollTop, 90); assert.ok(h.row('A/Sub/deep.md'));
        h.pin('A').click(); assert.equal(tree.scrollTop, 55); assert.ok(h.row('A/Sub/deep.md'));
        subtab(h, 'A/Sub').click(); assert.equal(tree.scrollTop, 90);
        tree.scrollTop = 120; h.view.captureScroll();
        assert.equal(getZone(normalizeData(JSON.parse(JSON.stringify(h.plugin.data)))).scrollTop, 120);
    } finally { await h.close(); }
});

test('renames preserve selected child and ordering; moves outside parent and deletion fall back cleanly', async () => {
    const h = await harness({ subfolderOrders: { '@A': ['A/Sub'] } });
    try {
        subtab(h, 'A/Sub').click();
        await h.app.fileManager.renameFile(h.files.get('A/Sub')!, 'A/Renamed');
        assert.equal(h.plugin.data.activeSubfolderPath, 'A/Renamed'); assert.ok(h.row('A/Renamed/deep.md'));
        assert.deepEqual(childOrder(h), ['A/Renamed']);
        assert.deepEqual(h.plugin.data.subfolderOrders['@A'], ['A/Renamed']);
        await h.app.fileManager.renameFile(h.files.get('A')!, 'Parent');
        assert.equal(h.plugin.data.activeFolderPath, 'Parent'); assert.equal(h.plugin.data.activeSubfolderPath, 'Parent/Renamed');
        assert.deepEqual(h.plugin.data.subfolderOrders['@Parent'], ['Parent/Renamed']);
        await h.app.fileManager.renameFile(h.files.get('Parent/Renamed')!, 'B/Renamed');
        assert.equal(h.plugin.data.activeSubfolderPath, null); assert.ok(h.row('Parent/one.md'));
        assert.deepEqual(childOrder(h), []);
        h.pin('B').click(); subtab(h, 'B/Renamed').click();
        await h.app.fileManager.trashFile(h.files.get('B/Renamed')!);
        assert.equal(h.plugin.data.activeSubfolderPath, null); assert.ok(h.row('B/other.md'));
    } finally { await h.close(); }
});

test('child toolbar creates in selected child and delayed creation does not steal parent focus', async () => {
    const h = await harness();
    try {
        subtab(h, 'A/Sub').click(); h.tool(0).click(); await settle();
        assert.ok(h.files.has('A/Sub/未命名.md')); assert.ok(h.row('A/Sub/未命名.md'));
        assert.equal(h.files.has('A/未命名.md'), false);
        const pending = deferred(); const original = h.app.vault.create;
        h.app.vault.create = async (path, content) => { await pending.promise; return original(path, content); };
        const count = h.app.workspace.opened.length;
        h.tool(0).click(); h.pin('A').click(); pending.resolve(); await settle();
        assert.equal(h.plugin.data.activeSubfolderPath, null); assert.equal(h.app.workspace.opened.length, count);
        assert.ok(h.files.has('A/Sub/未命名 1.md'));
    } finally { await h.close(); }
});

test('reveal retains child for its notes and returns to parent for sibling notes; keyboard returns with Escape', async () => {
    const h = await harness({ autoReveal: true });
    try {
        subtab(h, 'A/Sub').click(); h.row('A/Sub/deep.md').click(); await settle();
        assert.equal(h.plugin.data.activeSubfolderPath, 'A/Sub');
        await h.app.workspace.getLeaf(false).openFile(h.files.get('A/one.md') as TFile);
        assert.equal(h.plugin.data.activeSubfolderPath, null); assert.ok(h.row('A/one.md'));
        h.key(subtab(h, 'A/Sub'), 'Home'); assert.equal(h.plugin.data.activeSubfolderPath, 'A/Sub');
        h.key(subtab(h, 'A/Sub'), 'Escape'); assert.equal(h.plugin.data.activeSubfolderPath, null);
        assert.equal(h.dom.window.document.activeElement, h.pin('A'));
    } finally { await h.close(); }
});

test('right-click move passes the whole selection to integrations and moves the snapshot using one picker', async () => {
    const h = await harness();
    try {
        const single: string[] = [], batch: string[][] = [];
        h.app.workspace.on('file-menu', (_menu, file) => single.push(file.path));
        h.app.workspace.on('files-menu', (_menu, files) => batch.push(files.map((file: any) => file.path)));
        selectPair(h); const picker = batchPicker(h);
        assert.deepEqual(single, []); assert.deepEqual(batch, [['A/one.md', 'A/two.md']]);
        assert.ok(picker.getItems().some(folder => folder.path === '/'));
        assert.equal(picker.getItems().some(folder => folder.path === 'A'), false);
        h.row('A/Sub').click(); // A later click must not change the captured operation.
        picker.onChooseItem(h.files.get('B') as any); await settle();
        assert.deepEqual(h.app.fileManager.renamed, ['B/one.md', 'B/two.md']);
        assert.ok(h.files.has('A/Sub/deep.md')); assert.ok(h.row('B/one.md').classList.contains('is-selected'));
    } finally { await h.close(); }
});

test('batch move checks all conflicts before writing and reports partial failure accurately', async () => {
    const h = await harness();
    try {
        selectPair(h); const picker = batchPicker(h); h.add('B/two.md');
        assert.equal(picker.getItems().some(folder => folder.path === 'B'), false);
        picker.onChooseItem(h.files.get('B') as any); await settle();
        assert.deepEqual(h.app.fileManager.renamed, []); assert.ok(Notice.messages.at(-1)!.includes('同名'));
        const original = h.app.fileManager.renameFile;
        h.app.fileManager.renameFile = async (file, path) => { if (file.path === 'A/two.md') throw new Error('Disk failure'); return original(file, path); };
        picker.onChooseItem(h.files.get('C') as any); await settle();
        assert.ok(h.files.has('C/one.md')); assert.ok(h.files.has('A/two.md'));
        assert.match(Notice.messages.at(-1)!, /1\/2.*Disk failure/);
    } finally { await h.close(); }
});

test('batch picker cancellation and right-clicking unselected items leave the group untouched', async () => {
    const h = await harness();
    try {
        selectPair(h); batchPicker(h).close(); assert.deepEqual(h.app.fileManager.renamed, []);
        h.row('A/Sub').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        assert.equal(Menu.last!.items.some(item => item.title.startsWith('移动所选项目')), false);
        assert.equal(h.el.querySelectorAll('.fpv-row.is-selected').length, 1);
    } finally { await h.close(); }
});

test('file drag into second row moves files, while folder and descendant batch move only once', async () => {
    const h = await harness();
    try {
        selectPair(h); drag(h, h.row('A/one.md'), subtab(h, 'A/Sub')); await settle();
        assert.ok(h.row('A/Sub/one.md')); assert.ok(h.row('A/Sub/two.md'));
        assert.equal(h.plugin.data.activeSubfolderPath, 'A/Sub');
        h.pin('A').click(); h.row('A/Sub').click();
        h.view.toggleSelectionMode(true); h.row('A/Sub').click();
        h.row('A/Sub/deep.md').dispatchEvent(new h.dom.window.MouseEvent('click', { bubbles: true, ctrlKey: true }));
        h.row('A/Sub').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        Menu.last!.items.find(item => item.title.startsWith('移动所选项目'))!.action();
        const picker = FuzzySuggestModal.last as MoveFolderModal;
        assert.equal(picker.getItems().some(folder => folder.path === 'A/Sub'), false);
        picker.onChooseItem(h.files.get('B') as any); await settle();
        assert.deepEqual(h.app.fileManager.renamed.slice(-1), ['B/Sub']); assert.ok(h.files.has('B/Sub/deep.md'));
    } finally { await h.close(); }
});

test('normalization rejects malformed child paths, preserves default-on upgrade and supports special folder names', () => {
    const data = normalizeData({ pinnedFolders: ['__proto__'], activeSubfolderPath: '__proto__/Sub', subfolderOrders: {
        '@__proto__': ['__proto__/Sub', '__proto__/Sub', '__proto__/Deep/More', '../bad'],
    }, zones: { '@__proto__/Sub': { scrollTop: 60, expanded: ['__proto__/Sub/Deep'] } } });
    assert.equal(data.showSubfolderBar, true); assert.deepEqual(data.subfolderOrders['@__proto__'], ['__proto__/Sub']);
    assert.equal(getZone(data).scrollTop, 60);
    assert.equal(normalizeData({ ...data, showSubfolderBar: false }).activeSubfolderPath, null);
    assert.equal(normalizeData({ ...data, activeSubfolderPath: '__proto__/Sub/Deep' }).activeSubfolderPath, null);
});

test('two views synchronize child filter and its disabled setting without retaining old file selection', async () => {
    const h = await harness();
    const leaf = h.app.workspace.getLeftLeaf(true); await leaf.setViewState({ type: 'folder-pin-view' });
    try {
        selectPair(h); subtab(h, 'A/Sub').click();
        assert.ok(leaf.view.contentEl.querySelector('[data-path="A/Sub/deep.md"]'));
        assert.equal(leaf.view.contentEl.querySelector('.fpv-row[data-path="A/one.md"]'), null);
        assert.equal(h.el.querySelectorAll('.fpv-row.is-selected').length, 0);
        (h.plugin.settings[0] as any).setControlValue('showSubfolderBar', false);
        assert.ok(leaf.view.contentEl.querySelector('.fpv-row[data-path="A/one.md"]'));
        assert.equal(leaf.view.contentEl.querySelector('.fpv-subfolder-bar').hidden, true);
    } finally { await leaf.view.onClose(); await h.close(); }
});

test('a pending batch move cannot steal navigation or be submitted twice', async () => {
    const h = await harness();
    try {
        selectPair(h); const picker = batchPicker(h); const pending = deferred();
        const original = h.app.fileManager.renameFile;
        h.app.fileManager.renameFile = async (file, path) => { await pending.promise; return original(file, path); };
        picker.onChooseItem(h.files.get('B') as any);
        picker.onChooseItem(h.files.get('C') as any);
        h.pin('C').click(); pending.resolve(); await settle();
        assert.deepEqual(h.app.fileManager.renamed, ['B/one.md', 'B/two.md']);
        assert.equal(h.plugin.data.activeFolderPath, 'C'); assert.equal(h.plugin.data.activeSubfolderPath, null);
    } finally { await h.close(); }
});

test('a missing restored child falls back to its parent and invalid saved order entries are ignored', async () => {
    const h = await harness({ activeSubfolderPath: 'A/Gone', subfolderOrders: { '@A': ['A/Gone', 'A/Sub'] } });
    try {
        assert.equal(h.plugin.data.activeSubfolderPath, null); assert.ok(h.row('A/one.md'));
        assert.deepEqual(childOrder(h), ['A/Sub']);
        const button = subtab(h, 'A/Sub'); button.focus();
        h.add('A/New', true); h.view.renderTree();
        assert.equal(h.dom.window.document.activeElement, subtab(h, 'A/Sub'));
        assert.equal(Notice.messages.length, 0);
    } finally { await h.close(); }
});
function drag(h: Awaited<ReturnType<typeof harness>>, source: Element, target: Element): void {
    const dataTransfer = { setData() {}, effectAllowed: 'none', dropEffect: 'none' };
    if (source.classList.contains('fpv-subfolder') && target.classList.contains('fpv-subfolder')) {
        target.getBoundingClientRect = () => ({ top: 100, left: 100, width: 100, height: 30, right: 200, bottom: 130 } as DOMRect);
    }
    for (const [element, type] of [[source, 'dragstart'], [target, 'dragover'], [target, 'drop'], [source, 'dragend']] as const) {
        const event = new h.dom.window.Event(type, { bubbles: true, cancelable: true });
        Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
        Object.defineProperties(event, { clientX: { value: 101 }, clientY: { value: 101 } });
        element.dispatchEvent(event);
    }
}
test('dragging a selected group onto a pinned tab moves both files and reveals them', async () => {
    const h = await harness();
    try {
        selectPair(h);
        drag(h, h.row('A/one.md'), h.pin('B'));
        await settle();
        assert.ok(h.files.has('B/one.md')); assert.ok(h.files.has('B/two.md'));
        assert.equal(h.plugin.data.activeFolderPath, 'B');
        assert.ok(h.row('B/one.md').classList.contains('is-selected'));
        assert.deepEqual(h.app.fileManager.renamed.slice(-2), ['B/one.md', 'B/two.md']);
    } finally { await h.close(); }
});
test('dragging a folder moves descendants once and rejects cycles or collisions', async () => {
    const h = await harness();
    try {
        h.row('A/Sub').dispatchEvent(new h.dom.window.MouseEvent('click', { bubbles: true }));
        h.view.toggleSelectionMode(true);
        h.row('A/Sub').dispatchEvent(new h.dom.window.MouseEvent('click', { bubbles: true, ctrlKey: true }));
        h.row('A/Sub/deep.md').dispatchEvent(new h.dom.window.MouseEvent('click', { bubbles: true, ctrlKey: true }));
        drag(h, h.row('A/Sub'), h.pin('B'));
        await settle();
        assert.ok(h.files.has('B/Sub/deep.md'));
        assert.deepEqual(h.app.fileManager.renamed.slice(-1), ['B/Sub']);
        drag(h, h.row('B/Sub'), h.row('B/Deep'));
        await settle();
        assert.ok(h.files.has('B/Deep/Sub/deep.md'));
    } finally { await h.close(); }
});
test('invalid drag leaves the vault unchanged and reports the reason', async () => {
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
    } finally { await h.close(); }
});
test('dragging an unselected row moves only that row; pin dragging still reorders tabs', async () => {
    const h = await harness();
    try {
        h.row('A/one.md').dispatchEvent(new h.dom.window.MouseEvent('click', { bubbles: true, ctrlKey: true }));
        drag(h, h.row('A/two.md'), h.pin('B'));
        await settle();
        assert.ok(h.files.has('A/one.md'));
        assert.ok(h.files.has('B/two.md'));
        drag(h, h.pin('C'), h.pin('A'));
        assert.deepEqual(h.plugin.data.pinnedFolders, ['C', 'A', 'B']);
    } finally { await h.close(); }
});
function deferred() {
    let resolve!: () => void;
    const promise = new Promise<void>(done => { resolve = done; });
    return { promise, resolve };
}

test('context creation expands a collapsed parent and reveals the note with auto-reveal off', async () => {
    const h = await harness();
    try {
        h.row('A/Sub').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        Menu.last!.items[0].action(); await settle();
        assert.ok(h.files.has('A/Sub/未命名.md')); assert.ok(h.row('A/Sub/未命名.md'));
        assert.ok(getZone(h.plugin.data).expanded.includes('A/Sub'));
        assert.equal(h.app.workspace.opened[0].file.path, 'A/Sub/未命名.md');
        assert.equal(h.plugin.data.autoReveal, false);
    } finally { await h.close(); }
});

test('overlapping writes reserve distinct names and only the latest request takes focus', async () => {
    const h = await harness();
    try {
        const gate = deferred(), create = h.app.vault.create;
        h.add('A/未命名.md');
        h.app.vault.create = async (path, content) => { await gate.promise; return create(path, content); };
        h.tool(0).click(); h.tool(0).click();
        assert.equal(h.files.has('A/未命名 1.md'), false);
        gate.resolve(); await settle();
        assert.ok(h.files.has('A/未命名 1.md')); assert.ok(h.files.has('A/未命名 2.md'));
        assert.equal(h.app.workspace.opened.length, 1);
        assert.equal(h.app.workspace.opened[0].file.path, 'A/未命名 2.md');
        assert.deepEqual(Notice.messages, []);
    } finally { await h.close(); }
});

test('name reservations are shared across views of the same vault', async () => {
    const h = await harness();
    const leaf = h.app.workspace.getLeftLeaf(true); await leaf.setViewState({ type: 'folder-pin-view' });
    try {
        const gate = deferred(), create = h.app.vault.create;
        h.app.vault.create = async (path, content) => { await gate.promise; return create(path, content); };
        h.tool(0).click(); leaf.view.contentEl.querySelector('.fpv-tool').click();
        gate.resolve(); await settle();
        assert.ok(h.files.has('A/未命名.md')); assert.ok(h.files.has('A/未命名 1.md'));
        assert.deepEqual(Notice.messages, []);
    } finally { await leaf.view.onClose(); await h.close(); }
});

test('a concurrent external creation is retried without overwriting that file', async () => {
    const h = await harness();
    try {
        const create = h.app.vault.create;
        let first = true;
        h.app.vault.create = async (path, content) => {
            if (first) { first = false; h.add(path); }
            return create(path, content);
        };
        h.tool(0).click(); await settle();
        assert.ok(h.files.has('A/未命名.md')); assert.ok(h.files.has('A/未命名 1.md'));
        assert.equal(h.app.workspace.opened[0].file.path, 'A/未命名 1.md');
        assert.deepEqual(Notice.messages, []);
    } finally { await h.close(); }
});

test('switching regions during a delayed write does not reopen the original region or steal focus', async () => {
    const h = await harness({ autoReveal: true });
    try {
        const gate = deferred(), create = h.app.vault.create;
        h.app.vault.create = async (path, content) => { await gate.promise; return create(path, content); };
        h.tool(0).click(); h.pin('B').click();
        gate.resolve(); await settle();
        assert.ok(h.files.has('A/未命名.md')); assert.equal(h.plugin.data.activeFolderPath, 'B');
        assert.equal(h.app.workspace.opened.length, 0);
        h.pin('A').click(); assert.ok(h.row('A/未命名.md'));
    } finally { await h.close(); }
});

test('opening another note during a delayed creation keeps the newly chosen note active', async () => {
    const h = await harness();
    try {
        const gate = deferred(), create = h.app.vault.create;
        h.app.vault.create = async (path, content) => { await gate.promise; return create(path, content); };
        h.tool(0).click(); h.row('A/one.md').click(); await settle();
        gate.resolve(); await settle();
        assert.ok(h.files.has('A/未命名.md')); assert.equal(h.app.workspace.getActiveFile()?.path, 'A/one.md');
    } finally { await h.close(); }
});

test('closing a view during creation retains the file without opening it', async () => {
    const h = await harness();
    try {
        const gate = deferred(), create = h.app.vault.create;
        h.app.vault.create = async (path, content) => { await gate.promise; return create(path, content); };
        h.tool(0).click(); await h.view.onClose(); gate.resolve(); await settle();
        assert.ok(h.files.has('A/未命名.md')); assert.equal(h.app.workspace.opened.length, 0);
    } finally { await h.close(); }
});

test('opening failure retains the created note and reports the error', async () => {
    const h = await harness();
    try {
        h.app.workspace.getLeaf = () => ({ openFile: async () => { throw new Error('Cannot open'); } });
        h.tool(0).click(); await settle();
        assert.ok(h.files.has('A/未命名.md')); assert.ok(h.row('A/未命名.md'));
        assert.match(Notice.messages[0], /Cannot open/);
    } finally { await h.close(); }
});

test('creation refuses a deleted parent instead of recreating it elsewhere', async () => {
    const h = await harness();
    try {
        const parent = h.files.get('A/Sub')!;
        await h.app.fileManager.trashFile(parent);
        await assert.rejects(createUntitled(h.app.vault as any, parent as any, false, 'Untitled'), /Parent folder/);
        assert.equal(h.files.has('A/Sub/Untitled.md'), false);
    } finally { await h.close(); }
});

test('creation leaves no container tooltip target while preserving button tooltips and accessible names', async () => {
    const h = await harness();
    try {
        h.tool(0).click(); await settle();
        assert.ok(h.files.has('A/未命名.md'));
        for (const [selector, label] of [['.fpv-tree', '文件列表'], ['.fpv-bar', '文件区切换'], ['.fpv-toolbar', '文件区']]) {
            const container = h.el.querySelector(selector)!;
            assert.equal(container.closest('[aria-label]'), null);
            assert.equal(container.hasAttribute('title'), false);
            const name = h.dom.window.document.getElementById(container.getAttribute('aria-labelledby')!);
            assert.equal(name?.textContent, label); assert.equal(name?.hidden, true);
        }
        assert.equal(h.tool(0).getAttribute('aria-label'), '新建笔记');
        h.plugin.data.language = 'en'; h.plugin.refreshLanguage();
        const tree = h.el.querySelector('.fpv-tree')!;
        assert.equal(h.dom.window.document.getElementById(tree.getAttribute('aria-labelledby')!)?.textContent, 'Files');
        assert.equal(tree.hasAttribute('aria-label'), false);
    } finally { await h.close(); }
});

test('accessible container labels remain unique with multiple open views', async () => {
    const h = await harness();
    const leaf = h.app.workspace.getLeftLeaf(true); await leaf.setViewState({ type: 'folder-pin-view' });
    try {
        const containers = [...h.dom.window.document.querySelectorAll('[aria-labelledby]')];
        const ids = containers.map(el => el.getAttribute('aria-labelledby'));
        assert.equal(ids.length, 8); assert.equal(new Set(ids).size, 8);
        for (const id of ids) assert.ok(h.dom.window.document.getElementById(id!)?.textContent);
    } finally { await leaf.view.onClose(); await h.close(); }
});

test('switching pins displays selected contents and keeps pin/toolbar DOM nodes', async () => {
    const h = await harness();
    try {
        const first = h.pin('A'), toolbar = h.tool(0); h.pin('B').click();
        assert.ok(h.row('B/other.md')); assert.equal(h.row('A/one.md'), undefined);
        assert.equal(h.pin('B').getAttribute('aria-selected'), 'true'); assert.equal(h.pin('A'), first); assert.equal(h.tool(0), toolbar);
    } finally { await h.close(); }
});
test('ordinary file-open updates highlight without rebuilding tree or resetting scroll', async () => {
    const h = await harness();
    try {
        const row = h.row('A/one.md'); const tree = h.el.querySelector<HTMLElement>('.fpv-tree')!;
        tree.scrollTop = 180; h.el.querySelector<HTMLElement>('.fpv-bar')!.scrollLeft = 80;
        await h.app.workspace.getLeaf(false).openFile(h.files.get('A/one.md') as TFile);
        assert.equal(h.row('A/one.md'), row); assert.ok(row.classList.contains('is-active'));
        assert.equal(tree.scrollTop, 180); assert.equal(h.el.querySelector<HTMLElement>('.fpv-bar')!.scrollLeft, 80);
    } finally { await h.close(); }
});
test('each region restores its own scroll and collapse does not affect another region', async () => {
    const h = await harness();
    try {
        h.row('A/Sub').click(); const tree = h.el.querySelector<HTMLElement>('.fpv-tree')!; tree.scrollTop = 120;
        h.pin('B').click(); h.row('B/Deep').click(); tree.scrollTop = 75;
        h.pin('A').click(); assert.equal(tree.scrollTop, 120); h.tool(4).click();
        assert.deepEqual(getZone(h.plugin.data, 'A').expanded, []); assert.deepEqual(getZone(h.plugin.data, 'B').expanded, ['B/Deep']);
        h.pin('B').click(); assert.equal(tree.scrollTop, 75);
    } finally { await h.close(); }
});
test('six-option native menu records selection and Chinese context menus are translated', async () => {
    const h = await harness();
    try {
        h.tool(2).click(); assert.equal(Menu.last!.items.length, 6); assert.equal(Menu.last!.separators, 2);
        assert.equal(Menu.last!.items[0].checked, true); Menu.last!.items[2].action(); assert.equal(h.plugin.data.sortOrder, 'mtime-desc');
        h.row('A/Sub').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        const titles = Menu.last!.items.map(item => item.title);
        for (const title of ['新建笔记', '新建文件夹', '固定文件夹', '新建白板', '新建数据库', '重命名', '删除', '多选模式'])
            assert.equal(titles.filter(value => value === title).length, 1, title);
        h.plugin.data.language = 'en'; h.plugin.refreshLanguage(); assert.equal(h.tool(0).getAttribute('aria-label'), 'New note');
    } finally { await h.close(); }
});
test('auto reveal switches only to existing pinned regions and expands the target ancestors', async () => {
    const h = await harness({ autoReveal: true });
    try {
        await h.app.workspace.getLeaf(false).openFile(h.files.get('B/Deep/deeper.md') as TFile);
        assert.equal(h.plugin.data.activeFolderPath, 'B'); assert.ok(h.row('B/Deep/deeper.md').classList.contains('is-active'));
        const external = h.add('Outside/note.md') as TFile; await h.app.workspace.getLeaf(false).openFile(external);
        assert.equal(h.plugin.data.activeFolderPath, 'B'); assert.equal(h.plugin.data.pinnedFolders.length, 3);
    } finally { await h.close(); }
});
test('turning off auto reveal preserves manually selected region', async () => {
    const h = await harness({ autoReveal: true });
    try {
        h.tool(3).click(); await h.app.workspace.getLeaf(false).openFile(h.files.get('B/other.md') as TFile);
        assert.equal(h.plugin.data.activeFolderPath, 'A'); assert.equal(h.tool(3).getAttribute('aria-pressed'), 'false');
    } finally { await h.close(); }
});
test('new notes open immediately with native title rename state and retain editor focus after refresh', async () => {
    const h = await harness();
    try {
        h.tool(0).click(); await settle();
        assert.ok(h.files.has('A/未命名.md'));
        assert.equal(h.app.workspace.opened.length, 1); assert.equal(h.el.querySelector('.fpv-input'), null);
        assert.deepEqual(h.app.workspace.opened[0].options, { active: true, state: { mode: 'source' }, eState: { rename: 'all' } });
        assert.deepEqual(h.app.workspace.titleFocus, [{ rename: 'all' }]);
        assert.equal(h.dom.window.document.activeElement?.className, 'mock-note-title');
        assert.ok(h.row('A/未命名.md').classList.contains('is-active'));
        const focus = h.dom.window.document.activeElement;
        h.view.renderTree(); assert.equal(h.dom.window.document.activeElement, focus);
        assert.equal(h.el.contains(focus), false);
    } finally { await h.close(); }
});

test('new folders exist before naming; Escape and region switch retain the folder', async () => {
    const h = await harness();
    try {
        h.tool(1).click(); await settle();
        assert.ok(h.files.has('A/未命名文件夹')); assert.equal(h.app.workspace.opened.length, 0);
        h.key(h.el.querySelector('.fpv-input')!, 'Escape'); assert.ok(h.row('A/未命名文件夹'));
        h.tool(1).click(); await settle(); h.pin('B').click();
        assert.equal(h.el.querySelector('.fpv-input'), null); assert.ok(h.files.has('A/未命名文件夹 1'));
    } finally { await h.close(); }
});

test('folder naming supports Chinese IME, rejects duplicates and does not double-submit', async () => {
    const h = await harness();
    try {
        h.tool(1).click(); await settle(); const input = h.el.querySelector<HTMLInputElement>('.fpv-input')!;
        input.value = '新文件夹'; h.key(input, 'Enter', { isComposing: true }); await settle();
        assert.equal(h.files.has('A/新文件夹'), false);
        input.value = 'Sub'; h.key(input, 'Enter'); await settle(); assert.equal(input.getAttribute('aria-invalid'), 'true');
        input.value = '新文件夹'; h.key(input, 'Enter'); h.key(input, 'Enter'); await settle();
        assert.ok(h.files.has('A/新文件夹')); assert.equal(h.files.has('A/未命名文件夹'), false);
        assert.deepEqual(h.app.fileManager.renamed, ['A/新文件夹']); assert.equal(h.el.querySelector('.fpv-input'), null);
    } finally { await h.close(); }
});

test('rename goes through FileManager and preserves links API contract and extension', async () => {
    const h = await harness();
    try {
        h.row('A/one.md').focus(); h.key(h.row('A/one.md'), 'F2');
        const input = h.el.querySelector<HTMLInputElement>('.fpv-input')!; input.value = 'renamed.md'; h.key(input, 'Enter'); await settle();
        assert.deepEqual(h.app.fileManager.renamed, ['A/renamed.md']); assert.ok(h.row('A/renamed.md'));
        assert.equal(h.dom.window.document.activeElement, h.row('A/renamed.md'));
    } finally { await h.close(); }
});
test('delete respects native confirmation cancellation and native trash API', async () => {
    const h = await harness();
    try {
        const openMenu = () => h.row('A/one.md').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        h.app.fileManager.allowDelete = false; openMenu(); Menu.last!.items.find(item => item.title === '删除')!.action(); await settle();
        assert.ok(h.files.has('A/one.md')); assert.equal(h.app.fileManager.trashed.length, 0);
        h.app.fileManager.allowDelete = true; openMenu(); Menu.last!.items.find(item => item.title === '删除')!.action(); await settle();
        assert.deepEqual(h.app.fileManager.trashed, ['A/one.md']); assert.equal(h.row('A/one.md'), undefined);
    } finally { await h.close(); }
});

test('Shift selects the visible range without opening notes; plain click resets selection', async () => {
    const h = await harness();
    try {
        h.row('A/one.md').click(); await settle();
        const opened = h.app.workspace.opened.length;
        h.row('A/two.md').dispatchEvent(new h.dom.window.MouseEvent('click', { bubbles: true, shiftKey: true }));
        assert.equal(h.app.workspace.opened.length, opened);
        assert.ok(h.row('A/one.md').classList.contains('is-selected'));
        assert.ok(h.row('A/two.md').classList.contains('is-selected'));
        h.row('A/Sub').click();
        assert.equal(h.row('A/one.md').getAttribute('aria-selected'), 'false');
    } finally { await h.close(); }
});

test('selection mode toggles items without opening and deletes selected files once each', async () => {
    const h = await harness();
    try {
        selectPair(h);
        assert.equal(h.app.workspace.opened.length, 0);
        h.row('A/two.md').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        const deletion = Menu.last!.items.find(item => /删除所选项目 \(2\)/.test(item.title))!;
        deletion.action(); await settle();
        assert.deepEqual(h.app.fileManager.trashed, ['A/one.md', 'A/two.md']);
        assert.equal(Notice.messages.length, 0);
    } finally { await h.close(); }
});

test('selected folder and descendant are deleted once; cancel keeps both', async () => {
    const h = await harness();
    try {
        h.row('A/Sub').click();
        h.view.toggleSelectionMode(true); h.row('A/Sub').click();
        h.row('A/Sub/deep.md').dispatchEvent(new h.dom.window.MouseEvent('click', { bubbles: true, ctrlKey: true }));
        h.app.fileManager.allowDelete = false;
        h.row('A/Sub').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        Menu.last!.items.find(item => item.title.startsWith('删除所选项目'))!.action(); await settle();
        assert.ok(h.files.has('A/Sub/deep.md')); assert.equal(h.app.fileManager.trashed.length, 0);
        h.app.fileManager.allowDelete = true;
        h.row('A/Sub').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        Menu.last!.items.find(item => item.title.startsWith('删除所选项目'))!.action(); await settle();
        assert.deepEqual(h.app.fileManager.trashed, ['A/Sub']);
        assert.equal(Notice.messages.length, 0);
    } finally { await h.close(); }
});

test('settings definitions search both options and preserve their side effects', async () => {
    const h = await harness();
    try {
        const settings = h.plugin.settings[0] as any;
        assert.deepEqual(settings.getSettingDefinitions().map((item: any) => item.name), ['界面语言', '自动显示当前文件', '点击笔记路径时在文件区中定位', '显示子文件夹快捷栏', '在一级内容区显示子文件夹', '文件夹布局']);
        settings.setControlValue('language', 'en');
        assert.equal(settings.getControlValue('language'), 'en');
        assert.equal(settings.updates, 1);
        assert.equal(h.tool(0).getAttribute('aria-label'), 'New note');
        settings.setControlValue('autoReveal', true);
        assert.equal(settings.getControlValue('autoReveal'), true);
        assert.equal(h.tool(3).getAttribute('aria-pressed'), 'true');
    } finally { await h.close(); }
});

test('folder rename ignores composition Enter and commits on the next deliberate Enter', async () => {
    const h = await harness();
    try {
        h.tool(1).click(); await settle();
        const input = h.el.querySelector<HTMLInputElement>('.fpv-input')!;
        input.value = '中文';
        input.dispatchEvent(new h.dom.window.CompositionEvent('compositionstart', { bubbles: true }));
        h.key(input, 'Enter'); await settle();
        assert.ok(h.files.has('A/未命名文件夹'));
        input.dispatchEvent(new h.dom.window.CompositionEvent('compositionend', { bubbles: true }));
        h.key(input, 'Enter'); await settle();
        assert.ok(h.files.has('A/中文'));
    } finally { await h.close(); }
});

test('Shift plus arrow keys extends selection and changing regions clears it', async () => {
    const h = await harness();
    try {
        h.row('A/one.md').click(); await settle();
        h.key(h.row('A/one.md'), 'ArrowDown', { shiftKey: true });
        assert.equal(h.el.querySelectorAll('.fpv-row.is-selected').length, 2);
        h.pin('B').click(); h.pin('A').click();
        assert.equal(h.el.querySelectorAll('.fpv-row.is-selected').length, 0);
    } finally { await h.close(); }
});
test('keyboard navigation opens folders, moves focus and opens files in a new tab', async () => {
    const h = await harness();
    try {
        h.row('A/Sub').focus(); h.key(h.row('A/Sub'), 'ArrowRight'); assert.ok(h.row('A/Sub/deep.md'));
        h.key(h.row('A/Sub'), 'ArrowRight'); assert.equal(h.dom.window.document.activeElement, h.row('A/Sub/deep.md'));
        h.key(h.row('A/Sub/deep.md'), 'Enter', { ctrlKey: true }); await settle(); assert.equal(h.app.workspace.opened[0].mode, 'tab');
    } finally { await h.close(); }
});
test('external parent rename remaps selected region and deletion falls back to a real region', async () => {
    const h = await harness();
    try {
        h.row('A/Sub').click(); h.el.querySelector<HTMLElement>('.fpv-tree')!.scrollTop = 100;
        await h.app.fileManager.renameFile(h.files.get('A')!, 'Renamed');
        assert.equal(h.plugin.data.activeFolderPath, 'Renamed'); assert.ok(h.row('Renamed/Sub/deep.md'));
        assert.equal(getZone(h.plugin.data).scrollTop, 100);
        await h.app.fileManager.trashFile(h.files.get('Renamed')!); assert.equal(h.plugin.data.activeFolderPath, 'B'); assert.ok(h.row('B/other.md'));
    } finally { await h.close(); }
});
test('root view can create notes before any region is pinned', async () => {
    const h = await harness({ pinnedFolders: [], activeFolderPath: null });
    try {
        h.tool(0).click(); await settle(); assert.ok(h.files.has('未命名.md'));
    } finally { await h.close(); }
});

test('restart restores selected region and its per-region state', async () => {
    const h = await harness({ pinnedFolders: ['A', 'B'], activeFolderPath: 'B', zones: {
        '@A': { expanded: ['A/Sub'], scrollTop: 60 }, '@B': { expanded: ['B/Deep'], scrollTop: 120 },
    } });
    try {
        assert.equal(h.pin('B').getAttribute('aria-selected'), 'true'); assert.ok(h.row('B/Deep/deeper.md'));
        assert.equal(h.el.querySelector<HTMLElement>('.fpv-tree')!.scrollTop, 120);
        h.pin('A').click(); assert.equal(h.el.querySelector<HTMLElement>('.fpv-tree')!.scrollTop, 60);
    } finally { await h.close(); }
});
test('auto-reveal keeps two open views in sync', async () => {
    const h = await harness({ autoReveal: true });
    const leaf = h.app.workspace.getLeftLeaf(true); await leaf.setViewState({ type: 'folder-pin-view' });
    try {
        await h.app.workspace.getLeaf(false).openFile(h.files.get('B/Deep/deeper.md') as TFile);
        for (const view of h.plugin.views()) {
            assert.equal(view.contentEl.querySelector<HTMLElement>('.fpv-pin.is-active')!.dataset.path, 'B');
            assert.ok([...view.contentEl.querySelectorAll<HTMLElement>('.fpv-row')].some(row => row.dataset.path === 'B/Deep/deeper.md'));
        }
    } finally { await leaf.view.onClose(); await h.close(); }
});
test('failed creation reports an error and releases the name for a retry', async () => {
    const h = await harness();
    try {
        const create = h.app.vault.create;
        h.app.vault.create = async () => { throw new Error('Disk full'); };
        h.tool(0).click(); await settle();
        assert.match(Notice.messages[0], /Disk full/); assert.equal(h.files.has('A/未命名.md'), false);
        assert.equal(h.app.workspace.opened.length, 0); assert.equal(h.el.querySelector('.fpv-input'), null);
        h.app.vault.create = create; h.tool(0).click(); await settle();
        assert.ok(h.files.has('A/未命名.md')); assert.equal(h.app.workspace.opened.length, 1);
    } finally { await h.close(); }
});

test('slow settings saves are serialized and the newest snapshot wins', async () => {
    const h = await harness();
    try {
        const writes: string[] = []; let release!: () => void;
        (h.plugin as any).saveData = async (data: any) => {
            if (writes.length === 0) await new Promise<void>(resolve => { release = resolve; });
            writes.push(data.language);
        };
        h.plugin.data.language = 'zh'; h.plugin.flushSave(); await settle();
        h.plugin.data.language = 'en'; h.plugin.flushSave(); await settle();
        assert.equal(writes.length, 0); release(); await settle();
        assert.deepEqual(writes, ['zh', 'en']);
    } finally { await h.close(); }
});

test('Ctrl and Cmd clicks open separate new tabs; middle-click and ordinary click retain their meanings', async () => {
    const h = await harness();
    try {
        h.row('A/one.md').dispatchEvent(new h.dom.window.MouseEvent('click', { bubbles: true, ctrlKey: true }));
        h.row('A/two.md').dispatchEvent(new h.dom.window.MouseEvent('click', { bubbles: true, metaKey: true }));
        h.row('A/one.md').dispatchEvent(new h.dom.window.MouseEvent('auxclick', { bubbles: true, button: 1 }));
        h.row('A/two.md').click(); await settle();
        assert.deepEqual(h.app.workspace.opened.map(entry => [entry.file.path, entry.mode]),
            [['A/one.md', 'tab'], ['A/two.md', 'tab'], ['A/one.md', 'tab'], ['A/two.md', false]]);
        assert.equal(h.row('A/one.md').getAttribute('aria-selected'), 'false');
        assert.equal(h.row('A/two.md').getAttribute('aria-selected'), 'true');
    } finally { await h.close(); }
});

test('right-click selection mode supports non-contiguous clicks, arrow navigation, folder expansion and Escape', async () => {
    const h = await harness();
    try {
        h.el.querySelector('.fpv-tree')!.dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        Menu.last!.items.find(item => item.title === '多选模式')!.action();
        h.row('A/one.md').click(); h.row('A/two.md').click(); h.row('A/one.md').click();
        assert.equal(h.row('A/one.md').getAttribute('aria-selected'), 'false');
        assert.equal(h.row('A/two.md').getAttribute('aria-selected'), 'true');
        h.key(h.row('A/two.md'), 'ArrowUp');
        assert.equal(h.row('A/two.md').getAttribute('aria-selected'), 'true');
        h.row('A/Sub').querySelector<HTMLElement>('.fpv-arrow')!.click();
        assert.ok(h.row('A/Sub/deep.md'));
        assert.equal(h.app.workspace.opened.length, 0);
        h.key(h.el.querySelector('.fpv-tree')!, 'Escape');
        assert.equal(h.el.querySelector<HTMLElement>('.fpv-selection-bar')!.hidden, true);
        h.row('A/two.md').click(); await settle();
        assert.equal(h.app.workspace.opened.length, 1);
    } finally { await h.close(); }
});

test('batch opening snapshots only files and skips files removed after the menu opens', async () => {
    const h = await harness();
    try {
        selectPair(h);
        h.row('A/two.md').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        const open = Menu.last!.items.find(item => item.title.startsWith('在新标签页打开所选文件'))!;
        h.view.toggleSelectionMode(false);
        await h.app.fileManager.trashFile(h.files.get('A/two.md')!);
        open.action(); await settle();
        assert.deepEqual(h.app.workspace.opened.map(entry => [entry.file.path, entry.mode]), [['A/one.md', 'tab']]);
    } finally { await h.close(); }
});

test('native creation menus use the current child folder, include root menus, and respect disabled core plugins', async () => {
    const h = await harness();
    try {
        subtab(h, 'A/Sub').click();
        const blank = () => h.el.querySelector('.fpv-tree')!.dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        blank(); Menu.last!.items.find(item => item.title === '新建白板')!.action(); await settle();
        assert.ok(h.files.has('A/Sub/未命名.canvas'));
        blank(); Menu.last!.items.find(item => item.title === '新建数据库')!.action(); await settle();
        assert.ok(h.files.has('A/Sub/未命名.base'));
        h.enabledCore.delete('canvas'); blank();
        assert.equal(Menu.last!.items.some(item => item.title === '新建白板'), false);
        assert.equal(Menu.last!.items.some(item => item.title === '新建数据库'), true);
        h.plugin.data.pinnedFolders = []; h.plugin.data.activeFolderPath = null; h.plugin.refreshViews(); blank();
        assert.equal(Menu.last!.items.some(item => item.title === '新建数据库'), true);
    } finally { await h.close(); }
});

test('sixth toolbar button opens native search scoped to parent or child and does not follow subsequently opened files', async () => {
    const h = await harness();
    try {
        assert.equal(h.el.querySelectorAll('.fpv-tool').length, 6);
        h.tool(5).click(); await settle();
        const search = h.app.workspace.getLeavesOfType('search')[0];
        assert.equal(search.state.query, folderSearchQuery('A'));
        const input = search.view.containerEl.querySelector<HTMLInputElement>('input')!;
        assert.equal(h.dom.window.document.activeElement, input);
        input.setRangeText('课堂 OR 作业', input.selectionStart!, input.selectionEnd!, 'end');
        assert.equal(input.value, folderSearchQuery('A').replace('()', '(课堂 OR 作业)'));
        subtab(h, 'A/Sub').click(); h.tool(5).click(); await settle();
        assert.equal(h.app.workspace.getLeavesOfType('search').length, 1);
        assert.equal(search.state.query, folderSearchQuery('A/Sub'));
        await h.app.workspace.getLeaf(false).openFile(h.files.get('B/other.md') as TFile);
        assert.equal(search.state.query, folderSearchQuery('A/Sub'));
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

test('search gives a useful disabled-core notice, reports open failures, and is disabled without a selected folder', async () => {
    const h = await harness();
    try {
        h.enabledCore.delete('global-search'); h.tool(5).click(); await settle();
        assert.equal(h.app.workspace.getLeavesOfType('search').length, 0);
        assert.match(Notice.messages[0], /搜索.*核心插件/);
        h.enabledCore.add('global-search');
        h.app.workspace.ensureSideLeaf = async () => { throw new Error('Search failed'); };
        h.tool(5).click(); await settle(); assert.match(Notice.messages.at(-1)!, /Search failed/);
        h.plugin.data.pinnedFolders = []; h.plugin.data.activeFolderPath = null; h.plugin.refreshViews();
        assert.equal(h.tool(5).disabled, true);
    } finally { await h.close(); }
});

function startDrag(h: Awaited<ReturnType<typeof harness>>, path: string) {
    const data = new Map<string, string>();
    const transfer = { setData: (type: string, value: string) => data.set(type, value), effectAllowed: 'none' };
    const event = new h.dom.window.Event('dragstart', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'dataTransfer', { value: transfer });
    h.row(path).dispatchEvent(event);
    return { event, transfer, data };
}

test('native dragging exposes single and multiple files to editor/canvas targets without moving source files', async () => {
    const h = await harness();
    try {
        const single = startDrag(h, 'A/one.md');
        assert.equal(single.transfer.effectAllowed, 'all');
        assert.equal(h.app.dragManager.draggable.type, 'file');
        assert.equal(h.app.dragManager.draggable.file.path, 'A/one.md');
        h.row('A/one.md').dispatchEvent(new h.dom.window.Event('dragend', { bubbles: true }));
        assert.equal(h.app.dragManager.draggable, null);
        selectPair(h); startDrag(h, 'A/one.md');
        assert.deepEqual(h.app.dragManager.draggable.files.map((file: TFile) => file.path), ['A/one.md', 'A/two.md']);
        assert.equal(h.app.fileManager.renamed.length, 0);
        assert.ok(h.files.has('A/one.md')); assert.ok(h.files.has('A/two.md'));
    } finally { await h.close(); }
});

test('drag cancellation cleans native state, and unavailable or throwing drag interfaces preserve files', async () => {
    const h = await harness();
    try {
        startDrag(h, 'A/one.md'); await h.view.onClose();
        assert.equal(h.app.dragManager.draggable, null);
        assert.equal(h.el.querySelectorAll('.is-dragging').length, 0);
    } finally { await h.close(); }
    const other = await harness();
    try {
        const manager = other.app.dragManager;
        (other.app as any).dragManager = undefined;
        assert.equal(startDrag(other, 'A/one.md').transfer.effectAllowed, 'move');
        assert.match(Notice.messages.at(-1)!, /原生文件拖放/);
        other.app.dragManager = manager;
        manager.onDragStart = function (_event: DragEvent, payload: any) { this.draggable = payload; throw new Error('Drag failed'); };
        assert.equal(startDrag(other, 'A/one.md').event.defaultPrevented, true);
        assert.equal(manager.draggable, null);
        assert.ok(other.files.has('A/one.md'));
    } finally { await other.close(); }
});

test('2.2.7 upgrades preserve legacy state and sanitize layout and height', () => {
    const old = normalizeData({ version: 4, pinnedFolders: ['A'], activeSubfolderPath: 'A/Sub', subfolderOrders: { '@A': ['A/Sub'] } });
    assert.equal(old.version, 5); assert.equal(old.layout, 'horizontal'); assert.equal(old.navigationHeight, 36);
    assert.equal(old.activeSubfolderPath, 'A/Sub'); assert.deepEqual(old.subfolderOrders['@A'], ['A/Sub']);
    for (const value of [NaN, Infinity, '40', null]) assert.equal(normalizeData({ navigationHeight: value }).navigationHeight, 36);
    assert.equal(normalizeData({ layout: 'vertical', navigationHeight: 99 }).navigationHeight, 60);
    assert.equal(normalizeData({ layout: 'vertical', navigationHeight: -5 }).navigationHeight, 20);
    assert.equal(normalizeData({ layout: 'bogus' }).layout, 'horizontal');
    assert.equal(normalizeData(JSON.parse(JSON.stringify({ ...old, layout: 'vertical', navigationHeight: 43 }))).layout, 'vertical');
});

test('layout switching preserves live tree, focus, selection, scroll, expansion and folder order', async () => {
    const h = await harness({ activeSubfolderPath: 'A/Sub', subfolderOrders: { '@A': ['A/Sub'] } });
    try {
        const row = h.row('A/Sub/deep.md'), tree = h.el.querySelector<HTMLElement>('.fpv-tree')!;
        h.view.toggleSelectionMode(true); row.click(); row.focus(); tree.scrollTop = 72;
        const settings = h.plugin.settings[0] as any;
        settings.setControlValue('layout', 'vertical');
        assert.equal(settings.getControlValue('layout'), 'vertical');
        assert.equal(h.el.classList.contains('fpv-vertical'), true);
        assert.equal(h.row('A/Sub/deep.md'), row); assert.equal(h.dom.window.document.activeElement, row);
        assert.equal(row.classList.contains('is-selected'), true); assert.equal(tree.scrollTop, 72);
        assert.equal(h.plugin.data.activeSubfolderPath, 'A/Sub'); assert.deepEqual(childOrder(h), ['A/Sub']);
        assert.equal(h.el.querySelector('.fpv-bar')!.getAttribute('aria-orientation'), 'vertical');
        settings.setControlValue('layout', 'horizontal');
        assert.equal(h.row('A/Sub/deep.md'), row); assert.equal(tree.scrollTop, 72);
        assert.equal(h.el.querySelector<HTMLElement>('.fpv-separator')!.hidden, true);
        assert.equal(h.el.querySelector('.fpv-bar')!.getAttribute('aria-orientation'), 'horizontal');
    } finally { await h.close(); }
});

test('vertical empty child column and disabled shortcut setting keep parent and root views usable', async () => {
    const h = await harness({ layout: 'vertical', activeFolderPath: 'C' });
    try {
        assert.equal(h.el.querySelector<HTMLElement>('.fpv-child-column')!.hidden, false);
        assert.equal(h.el.querySelector<HTMLElement>('.fpv-child-empty')!.hidden, false);
        assert.equal(h.el.querySelector<HTMLElement>('.fpv-subfolder-bar')!.hidden, true);
        (h.plugin.settings[0] as any).setControlValue('showSubfolderBar', false);
        assert.equal(h.el.querySelector<HTMLElement>('.fpv-child-column')!.hidden, true);
        assert.ok(h.el.querySelector('.fpv-single-column'));
        h.plugin.data.pinnedFolders = []; h.plugin.data.activeFolderPath = null; h.plugin.refreshViews();
        assert.equal(h.el.querySelector<HTMLElement>('.fpv-navigation')!.hidden, true);
        assert.equal(h.el.querySelector<HTMLElement>('.fpv-separator')!.hidden, true);
        h.tool(0).click(); await settle(); assert.ok(h.files.has('未命名.md'));
    } finally { await h.close(); }
});

test('vertical keyboard navigation follows rows and crosses columns without changing shortcut order', async () => {
    const h = await harness({ layout: 'vertical' });
    try {
        h.key(h.pin('A'), 'ArrowDown'); assert.equal(h.plugin.data.activeFolderPath, 'B');
        h.key(h.pin('B'), 'ArrowRight'); assert.equal(h.dom.window.document.activeElement, subtab(h, 'B/Deep'));
        h.key(subtab(h, 'B/Deep'), 'ArrowLeft'); assert.equal(h.dom.window.document.activeElement, h.pin('B'));
        h.key(h.pin('B'), 'ArrowUp'); assert.equal(h.plugin.data.activeFolderPath, 'A');
        h.add('A/Zeta', true); h.view.renderTree();
        h.key(subtab(h, 'A/Sub'), 'ArrowDown'); assert.equal(h.plugin.data.activeSubfolderPath, 'A/Zeta');
        h.key(subtab(h, 'A/Zeta'), 'Escape'); assert.equal(h.plugin.data.activeSubfolderPath, null);
        drag(h, h.pin('C'), h.pin('A')); assert.deepEqual(h.plugin.data.pinnedFolders, ['C', 'A', 'B']);
        drag(h, subtab(h, 'A/Zeta'), subtab(h, 'A/Sub')); assert.deepEqual(childOrder(h), ['A/Zeta', 'A/Sub']);
    } finally { await h.close(); }
});

function resizeFixture(h: Awaited<ReturnType<typeof harness>>) {
    const separator = h.el.querySelector<HTMLElement>('.fpv-separator')!;
    h.el.getBoundingClientRect = () => ({ height: 600 } as DOMRect);
    let captured: number | null = null;
    separator.setPointerCapture = id => { captured = id; };
    separator.hasPointerCapture = id => captured === id;
    separator.releasePointerCapture = () => { captured = null; separator.dispatchEvent(new h.dom.window.Event('lostpointercapture')); };
    const pointer = (type: string, y: number, id = 7) => {
        const event = new h.dom.window.MouseEvent(type, { bubbles: true, cancelable: true, clientY: y, button: 0 });
        Object.defineProperty(event, 'pointerId', { value: id }); separator.dispatchEvent(event);
    };
    return { separator, pointer };
}

test('separator pointer and keyboard adjustments clamp, persist, and reset without rebuilding notes', async () => {
    const h = await harness({ layout: 'vertical' });
    try {
        const { separator, pointer } = resizeFixture(h), row = h.row('A/one.md');
        pointer('pointerdown', 200); pointer('pointermove', 260); assert.equal(h.plugin.data.navigationHeight, 46);
        pointer('pointerup', 260); assert.equal(h.plugin.data.navigationHeight, 46);
        assert.equal(h.el.classList.contains('fpv-resizing'), false); assert.equal(h.row('A/one.md'), row);
        h.key(separator, 'End'); assert.equal(h.plugin.data.navigationHeight, 60);
        h.key(separator, 'ArrowDown'); assert.equal(h.plugin.data.navigationHeight, 60);
        h.key(separator, 'Home'); h.key(separator, 'ArrowUp'); assert.equal(h.plugin.data.navigationHeight, 20);
        h.key(separator, 'ArrowDown', { shiftKey: true }); assert.equal(h.plugin.data.navigationHeight, 25);
        separator.dispatchEvent(new h.dom.window.MouseEvent('dblclick')); assert.equal(h.plugin.data.navigationHeight, 36);
        assert.equal(separator.getAttribute('aria-valuenow'), '36');
        h.plugin.flushSave(); await settle();
        const restored = normalizeData((h.plugin as any).saved);
        assert.equal(restored.layout, 'vertical'); assert.equal(restored.navigationHeight, 36);
    } finally { await h.close(); }
});

test('resize cancellation, Escape and switching layout restore the last committed size', async () => {
    const h = await harness({ layout: 'vertical', navigationHeight: 40 });
    try {
        const { separator, pointer } = resizeFixture(h);
        pointer('pointerdown', 200); pointer('pointermove', 260); pointer('pointercancel', 260);
        assert.equal(h.plugin.data.navigationHeight, 40);
        pointer('pointerdown', 200); pointer('pointermove', 500); h.key(separator, 'Escape');
        assert.equal(h.plugin.data.navigationHeight, 40); assert.equal(h.el.classList.contains('fpv-resizing'), false);
        pointer('pointerdown', 200); pointer('pointermove', 260); h.plugin.setLayout('horizontal');
        assert.equal(h.plugin.data.navigationHeight, 40); assert.equal(separator.hidden, true);
    } finally { await h.close(); }
});

test('layout and height changes synchronize open views without replacing either source tree', async () => {
    const h = await harness();
    const leaf = h.app.workspace.getLeftLeaf(true); await leaf.setViewState({ type: 'folder-pin-view' });
    try {
        const first = h.row('A/one.md'), second = leaf.view.contentEl.querySelector('.fpv-file');
        h.plugin.setLayout('vertical');
        for (const view of h.plugin.views()) assert.ok(view.contentEl.classList.contains('fpv-vertical'));
        h.key(h.el.querySelector('.fpv-separator')!, 'End');
        assert.equal(leaf.view.contentEl.style.getPropertyValue('--fpv-navigation-height'), '60%');
        assert.equal(h.row('A/one.md'), first); assert.equal(leaf.view.contentEl.querySelector('.fpv-file'), second);
    } finally { await leaf.view.onClose(); (leaf.view as any).cleanup.forEach((fn: any) => fn()); await h.close(); }
});

function dragEvent(h: Awaited<ReturnType<typeof harness>>, target: Element, type: string, extra: Record<string, unknown> = {}) {
    const transfer = { dropEffect: 'none' };
    const event = new h.dom.window.Event(type, { bubbles: true, cancelable: true });
    Object.defineProperties(event, Object.fromEntries(Object.entries({ dataTransfer: transfer, ...extra }).map(([key, value]) => [key, { value }])));
    target.dispatchEvent(event); return { event, transfer };
}
function hoverClock(h: Awaited<ReturnType<typeof harness>>) {
    const timer = h.dom.window.setTimeout.bind(h.dom.window);
    const clear = h.dom.window.clearTimeout.bind(h.dom.window);
    const callbacks = new Map<number, () => void>(); let id = 100000;
    h.dom.window.setTimeout = ((fn: () => void, delay: number, ...args: any[]) => {
        if (delay === 550) { callbacks.set(++id, fn); return id; }
        return timer(fn, delay, ...args);
    }) as any;
    h.dom.window.clearTimeout = (value: number | undefined) => { if (value) callbacks.delete(value); clear(value); };
    return () => { for (const [key, fn] of [...callbacks]) { callbacks.delete(key); fn(); } };
}

test('hover previews another parent without detaching source or changing navigation, and child drop reveals the destination', async () => {
    const h = await harness({ layout: 'vertical' });
    try {
        const advance = hoverClock(h), source = h.row('A/one.md');
        selectPair(h); startDrag(h, 'A/one.md');
        dragEvent(h, h.pin('B'), 'dragover'); advance();
        assert.deepEqual(childOrder(h), ['B/Deep']); assert.equal(h.plugin.data.activeFolderPath, 'A');
        assert.equal(h.row('A/one.md'), source); assert.equal(source.isConnected, true);
        assert.equal(h.app.dragManager.draggable.type, 'files');
        assert.equal(h.pin('B').classList.contains('is-drag-preview'), true);
        assert.equal(dragEvent(h, subtab(h, 'B/Deep'), 'dragover').transfer.dropEffect, 'move');
        dragEvent(h, subtab(h, 'B/Deep'), 'drop'); await settle();
        assert.ok(h.files.has('B/Deep/one.md')); assert.ok(h.files.has('B/Deep/two.md'));
        assert.equal(h.plugin.data.activeFolderPath, 'B'); assert.equal(h.plugin.data.activeSubfolderPath, 'B/Deep');
        assert.ok(h.row('B/Deep/one.md')); assert.equal(h.el.querySelector('.is-drag-preview'), null);
    } finally { await h.close(); }
});

test('leaving before hover delay cancels the preview and Escape restores shortcuts without moving files', async () => {
    const h = await harness();
    try {
        const advance = hoverClock(h), source = h.row('A/one.md'); startDrag(h, 'A/one.md');
        dragEvent(h, h.pin('B'), 'dragover'); dragEvent(h, h.pin('B'), 'dragleave'); advance();
        assert.deepEqual(childOrder(h), ['A/Sub']);
        dragEvent(h, h.pin('B'), 'dragover'); advance(); assert.deepEqual(childOrder(h), ['B/Deep']);
        h.key(source, 'Escape');
        assert.deepEqual(childOrder(h), ['A/Sub']); assert.equal(h.row('A/one.md'), source);
        assert.equal(h.app.dragManager.draggable, null); assert.equal(h.app.fileManager.renamed.length, 0);
        assert.equal(h.el.querySelector('.is-drag-preview'), null);
    } finally { await h.close(); }
});

test('external drop and view closure cancel pending hover timers without moving files', async () => {
    const h = await harness();
    try {
        const advance = hoverClock(h); startDrag(h, 'A/one.md');
        dragEvent(h, h.pin('B'), 'dragover'); dragEvent(h, h.dom.window.document.body, 'drop'); advance();
        assert.deepEqual(childOrder(h), ['A/Sub']); assert.equal(h.app.dragManager.draggable, null);
        startDrag(h, 'A/one.md'); dragEvent(h, h.pin('B'), 'dragover'); await h.view.onClose(); advance();
        assert.equal(h.app.fileManager.renamed.length, 0); assert.ok(h.files.has('A/one.md'));
    } finally { await h.close(); }
});

test('native drag extraction rejects text, root, missing and foreign objects and accepts live vault files', async () => {
    const h = await harness();
    try {
        const file = h.files.get('A/one.md');
        for (const payload of [{ type: 'text', text: 'A/one.md' }, { type: 'file', file: { path: 'A/one.md' } },
            { type: 'folder', file: h.app.vault.getRoot() }, { type: 'files', files: [file, new TFile('Gone.md')] },
            { type: 'files', files: [] }, { type: 'file', file: new TFile('A/one.md') }]) {
            h.app.dragManager.draggable = payload; assert.equal(nativeDragPaths(h.app as any), null);
        }
        h.app.dragManager.draggable = { type: 'files', files: [file, file, h.files.get('A/two.md')] };
        assert.deepEqual(nativeDragPaths(h.app as any), ['A/one.md', 'A/two.md']);
        h.app.dragManager.draggable = null;
        const unsupported = dragEvent(h, h.pin('B'), 'dragover'); assert.equal(unsupported.event.defaultPrevented, false);
    } finally { await h.close(); }
});

test('native explorer drops move notes in both layouts and reject whole batches on collision', async () => {
    for (const layout of ['horizontal', 'vertical']) {
        const h = await harness({ layout });
        try {
            h.app.dragManager.draggable = { type: 'file', file: h.files.get('A/one.md') };
            assert.equal(dragEvent(h, h.pin('B'), 'dragover').transfer.dropEffect, 'move');
            dragEvent(h, h.pin('B'), 'drop'); await settle(); assert.ok(h.files.has('B/one.md'));
            h.add('A/one.md');
            h.app.dragManager.draggable = { type: 'files', files: [h.files.get('A/one.md'), h.files.get('A/two.md')] };
            assert.equal(dragEvent(h, h.pin('B'), 'dragover').transfer.dropEffect, 'none');
            dragEvent(h, h.pin('B'), 'drop'); await settle();
            assert.ok(h.files.has('A/one.md')); assert.ok(h.files.has('A/two.md')); assert.ok(!h.files.has('B/two.md'));
            assert.match(Notice.messages.at(-1)!, /同名/);
        } finally { await h.close(); }
    }
});

test('a drag from a second FPV pane is accepted without converting pin sorting to folder movement', async () => {
    const h = await harness({ layout: 'vertical' });
    const leaf = h.app.workspace.getLeftLeaf(true); await leaf.setViewState({ type: 'folder-pin-view' });
    try {
        const source = leaf.view.contentEl.querySelector('[data-path="A/one.md"].fpv-row');
        dragEvent(h, source, 'dragstart', { dataTransfer: { setData() {}, effectAllowed: 'none' } });
        dragEvent(h, h.pin('B'), 'drop'); await settle();
        assert.ok(h.files.has('B/one.md')); assert.equal(h.app.dragManager.draggable, null);
        drag(h, h.pin('C'), h.pin('B'));
        assert.deepEqual(h.plugin.data.pinnedFolders, ['A', 'C', 'B']); assert.ok(h.files.has('C'));
    } finally { await leaf.view.onClose(); (leaf.view as any).cleanup.forEach((fn: any) => fn()); await h.close(); }
});

test('drag cursor distinguishes same-folder no-op from a valid move and cancellation removes highlights', async () => {
    const h = await harness({ layout: 'vertical' });
    try {
        startDrag(h, 'A/one.md');
        assert.equal(dragEvent(h, h.pin('A'), 'dragover').transfer.dropEffect, 'none');
        assert.equal(dragEvent(h, h.pin('B'), 'dragover').transfer.dropEffect, 'move');
        assert.ok(h.pin('B').classList.contains('fpv-drop-target'));
        h.dom.window.dispatchEvent(new h.dom.window.Event('blur'));
        assert.equal(h.el.querySelector('.fpv-drop-target'), null); assert.equal(h.app.dragManager.draggable, null);
        assert.ok(h.files.has('A/one.md'));
    } finally { await h.close(); }
});

function startShortcutDrag(h: Awaited<ReturnType<typeof harness>>, path: string) {
    const source = subtab(h, path);
    const result = dragEvent(h, source, 'dragstart', { dataTransfer: { setData() {}, effectAllowed: 'none' } });
    assert.equal(result.event.defaultPrevented, false);
    return source;
}
function shortcutPoint(h: Awaited<ReturnType<typeof harness>>, button: HTMLElement, position: 'before' | 'after' | 'center') {
    button.getBoundingClientRect = () => ({ top: 100, left: 100, width: 120, height: 32, right: 220, bottom: 132 } as DOMRect);
    const vertical = h.plugin.data.layout === 'vertical';
    return { clientX: vertical ? 160 : position === 'before' ? 101 : position === 'after' ? 219 : 160,
        clientY: !vertical ? 116 : position === 'before' ? 101 : position === 'after' ? 131 : 116 };
}

test('2.2.8 guides follow actual ancestors and survive nested inline renaming without becoming tree items', async () => {
    const h = await harness();
    try {
        h.add('A/Sub/Nested/leaf.md'); h.view.renderTree(); h.row('A/Sub').click(); h.row('A/Sub/Nested').click();
        assert.equal(h.row('A/Sub').querySelectorAll('.fpv-guide').length, 0);
        assert.equal(h.row('A/Sub/deep.md').querySelectorAll('.fpv-guide').length, 1);
        assert.equal(h.row('A/Sub/Nested/leaf.md').querySelectorAll('.fpv-guide').length, 2);
        assert.equal(h.row('A/one.md').querySelectorAll('.fpv-guide').length, 0);
        assert.equal(h.row('A/Sub/Nested/leaf.md').getAttribute('aria-level'), '3');
        h.row('A/Sub/Nested/leaf.md').focus(); h.key(h.row('A/Sub/Nested/leaf.md'), 'F2');
        assert.equal(h.el.querySelectorAll('.fpv-editor-row .fpv-guide').length, 2);
        h.key(h.el.querySelector('.fpv-input')!, 'Escape');
        h.row('A/Sub').click(); assert.equal(h.el.querySelectorAll('.fpv-guide').length, 0);
    } finally { await h.close(); }
});

test('creation actions lead folder and child menus; third-party callbacks keep the clicked folder and run once', async () => {
    const h = await harness();
    try {
        const calls: string[] = [], targets: string[] = [];
        h.app.workspace.on('file-menu', (menu, folder, source) => {
            calls.push(folder.path); assert.equal(source, 'file-explorer-context-menu');
            menu.addItem((item: any) => item.setTitle('新建绘图文件').setSection('action').onClick(() => targets.push(folder.path)));
        });
        for (const target of [h.row('A/Sub'), subtab(h, 'A/Sub')]) {
            target.dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
            assert.deepEqual(Menu.last!.items.slice(0, 5).map(item => item.title), ['新建笔记', '新建文件夹', '新建白板', '新建数据库', '新建绘图文件']);
            Menu.last!.items.find(item => item.title === '新建绘图文件')!.action();
        }
        assert.deepEqual(calls, ['A/Sub', 'A/Sub']); assert.deepEqual(targets, ['A/Sub', 'A/Sub']);
        h.enabledCore.delete('canvas'); h.enabledCore.delete('bases');
        subtab(h, 'A/Sub').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        assert.deepEqual(Menu.last!.items.slice(0, 3).map(item => item.title), ['新建笔记', '新建文件夹', '新建绘图文件']);
    } finally { await h.close(); }
});

test('child shortcut menus target one folder despite unrelated selection, create in a sibling, and rename the current child', async () => {
    const h = await harness();
    try {
        h.add('A/Other', true); h.view.renderTree(); selectPair(h);
        subtab(h, 'A/Sub').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        assert.equal(Menu.last!.items.some(item => item.title.startsWith('删除所选')), false);
        Menu.last!.items.find(item => item.title === '移动到…')!.action();
        const picker = FuzzySuggestModal.last as MoveFolderModal;
        assert.equal(picker.getItems().some(folder => folder.path === 'A/Sub'), false); picker.close();
        subtab(h, 'A/Other').click();
        subtab(h, 'A/Sub').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        Menu.last!.items.find(item => item.title === '新建笔记')!.action(); await settle();
        assert.ok(h.files.has('A/Sub/未命名.md')); assert.equal(h.plugin.data.activeSubfolderPath, 'A/Sub');
        subtab(h, 'A/Sub').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        Menu.last!.items.find(item => item.title === '重命名')!.action();
        const input = h.el.querySelector<HTMLInputElement>('.fpv-input')!;
        assert.ok(input); input.value = 'Renamed'; h.key(input, 'Enter'); await settle();
        assert.ok(h.files.has('A/Renamed/deep.md')); assert.ok(subtab(h, 'A/Renamed'));
    } finally { await h.close(); }
});

test('child shortcut edges reorder before and after, while the center moves the real folder in both layouts', async () => {
    for (const layout of ['horizontal', 'vertical']) {
        const h = await harness({ layout });
        try {
            h.add('A/Zeta', true); h.view.renderTree();
            let source = startShortcutDrag(h, 'A/Zeta'), target = subtab(h, 'A/Sub');
            let point = shortcutPoint(h, target, 'before');
            dragEvent(h, target, 'dragover', point); assert.ok(target.classList.contains('fpv-insert-before'));
            assert.match(h.el.querySelector('.fpv-drag-hint')!.textContent!, /调整/);
            dragEvent(h, target, 'drop', point); await settle();
            assert.deepEqual(childOrder(h), ['A/Zeta', 'A/Sub']); assert.deepEqual(h.app.fileManager.renamed, []);
            source = startShortcutDrag(h, 'A/Zeta'); target = subtab(h, 'A/Sub'); point = shortcutPoint(h, target, 'after');
            dragEvent(h, target, 'dragover', point); assert.ok(target.classList.contains('fpv-insert-after'));
            dragEvent(h, target, 'drop', point); await settle();
            assert.deepEqual(childOrder(h), ['A/Sub', 'A/Zeta']);
            source = startShortcutDrag(h, 'A/Zeta'); target = subtab(h, 'A/Sub'); point = shortcutPoint(h, target, 'center');
            dragEvent(h, target, 'dragover', point); assert.ok(target.classList.contains('fpv-drop-target'));
            dragEvent(h, target, 'drop', point); await settle();
            assert.ok(h.files.has('A/Sub/Zeta')); assert.deepEqual(h.app.fileManager.renamed, ['A/Sub/Zeta']);
            assert.deepEqual(h.plugin.data.pinnedFolders, ['A', 'B', 'C']); assert.equal(h.app.dragManager.draggable, null);
        } finally { await h.close(); }
    }
});

test('moving an active child shortcut carries descendants, remaps nested pins, and clears old child state', async () => {
    const h = await harness({ activeSubfolderPath: 'A/Sub', pinnedFolders: ['A', 'B', 'A/Sub'] });
    try {
        const file = h.files.get('A/Sub/deep.md');
        startShortcutDrag(h, 'A/Sub'); assert.equal(h.app.dragManager.draggable.type, 'folder');
        dragEvent(h, h.pin('B'), 'drop'); await settle();
        assert.equal(h.files.get('B/Sub/deep.md'), file); assert.equal(h.files.has('A/Sub'), false);
        assert.deepEqual(h.plugin.data.pinnedFolders, ['A', 'B', 'B/Sub']);
        assert.equal(h.plugin.data.activeFolderPath, 'B'); assert.equal(h.plugin.data.activeSubfolderPath, null);
        assert.equal(h.row('B/Sub').getAttribute('aria-selected'), 'true');
        assert.deepEqual(h.app.fileManager.renamed, ['B/Sub']); assert.equal(h.app.dragManager.draggable, null);
        assert.equal(normalizeData(JSON.parse(JSON.stringify(h.plugin.data))).pinnedFolders[2], 'B/Sub');
    } finally { await h.close(); }
});

test('child shortcut moves reject cycles and collisions and report same-parent no-ops without writes', async () => {
    const h = await harness({ zones: { '@A': { expanded: ['A/Sub'], scrollTop: 0 } } });
    try {
        h.add('A/Sub/Nested', true); h.add('B/Sub', true); h.view.renderTree();
        for (const target of [subtab(h, 'A/Sub'), h.row('A/Sub/Nested'), h.pin('B')]) {
            startShortcutDrag(h, 'A/Sub');
            assert.equal(dragEvent(h, target, 'dragover').transfer.dropEffect, 'none');
            dragEvent(h, target, 'drop'); await settle();
            assert.ok(h.files.has('A/Sub/deep.md')); assert.equal(h.app.dragManager.draggable, null);
        }
        startShortcutDrag(h, 'A/Sub');
        assert.equal(dragEvent(h, h.pin('A'), 'dragover').transfer.dropEffect, 'none');
        dragEvent(h, h.pin('A'), 'drop'); await settle();
        assert.deepEqual(h.app.fileManager.renamed, []);
    } finally { await h.close(); }
});

test('child shortcut hover previews retain the source node and Escape removes all native and visual state', async () => {
    const h = await harness({ layout: 'vertical' }); const advance = hoverClock(h);
    try {
        const source = startShortcutDrag(h, 'A/Sub');
        dragEvent(h, h.pin('B'), 'dragover'); advance();
        assert.ok(source.isConnected); assert.ok(source.classList.contains('fpv-drag-source'));
        assert.ok(subtab(h, 'B/Deep')); assert.equal(h.plugin.data.activeFolderPath, 'A');
        h.key(h.dom.window.document.body, 'Escape');
        assert.equal(h.app.dragManager.draggable, null); assert.ok(subtab(h, 'A/Sub'));
        assert.equal(h.el.querySelector('.fpv-drag-source, .is-dragging, .fpv-drop-target'), null);
        assert.equal(h.el.querySelector<HTMLElement>('.fpv-drag-hint')!.hidden, true);
        assert.deepEqual(h.app.fileManager.renamed, []);
    } finally { await h.close(); }
});

test('child shortcuts can move through a parent preview into another child and across FPV panes', async () => {
    for (const secondPane of [false, true]) {
        const h = await harness({ layout: 'vertical' }); const advance = hoverClock(h);
        const leaf = secondPane ? h.app.workspace.getLeftLeaf(true) : null;
        if (leaf) await leaf.setViewState({ type: 'folder-pin-view' });
        try {
            const source = leaf ? leaf.view.contentEl.querySelector('.fpv-subfolder[data-path="A/Sub"]') : subtab(h, 'A/Sub');
            dragEvent(h, source, 'dragstart', { dataTransfer: { setData() {}, effectAllowed: 'none' } });
            dragEvent(h, h.pin('B'), 'dragover'); advance();
            assert.ok(source.isConnected); dragEvent(h, subtab(h, 'B/Deep'), 'drop'); await settle();
            assert.ok(h.files.has('B/Deep/Sub/deep.md')); assert.equal(h.app.dragManager.draggable, null);
            assert.equal(h.el.querySelector('.fpv-drag-source'), null);
            if (leaf) assert.equal(leaf.view.contentEl.querySelector('.is-dragging'), null);
        } finally {
            if (leaf) { await leaf.view.onClose(); leaf.view.cleanup.forEach((fn: any) => fn()); }
            await h.close();
        }
    }
});

test('folder hover expansion inserts descendants without replacing the source, preserves selection and tree keyboard order', async () => {
    const h = await harness(); const advance = hoverClock(h);
    try {
        const source = h.row('A/one.md'); source.click(); await settle(); startDrag(h, 'A/one.md');
        dragEvent(h, h.row('A/Sub'), 'dragover'); advance();
        assert.equal(h.row('A/one.md'), source); assert.ok(source.isConnected);
        assert.ok(h.row('A/Sub/deep.md')); assert.equal(source.getAttribute('aria-selected'), 'true');
        assert.equal(h.row('A/Sub').getAttribute('aria-expanded'), 'true');
        h.key(h.dom.window.document.body, 'Escape');
        h.row('A/Sub').focus(); h.key(h.row('A/Sub'), 'ArrowDown');
        assert.equal(h.dom.window.document.activeElement, h.row('A/Sub/deep.md'));
        assert.deepEqual(h.app.fileManager.renamed, []);
    } finally { await h.close(); }
});

test('leaving a hovered folder or cancelling a shortcut drag cancels expansion and blocks later stale drops', async () => {
    const h = await harness(); const advance = hoverClock(h);
    try {
        startDrag(h, 'A/one.md'); dragEvent(h, h.row('A/Sub'), 'dragover');
        dragEvent(h, h.row('A/Sub'), 'dragleave'); advance();
        assert.equal(h.row('A/Sub/deep.md'), undefined);
        h.key(h.dom.window.document.body, 'Escape');
        startShortcutDrag(h, 'A/Sub'); h.dom.window.dispatchEvent(new h.dom.window.Event('blur'));
        const drop = dragEvent(h, h.pin('B'), 'drop'); await settle();
        assert.equal(drop.event.defaultPrevented, false); assert.equal(h.app.dragManager.draggable, null);
        assert.ok(h.files.has('A/Sub/deep.md')); assert.deepEqual(h.app.fileManager.renamed, []);
    } finally { await h.close(); }
});

function noteHeader(h: Awaited<ReturnType<typeof harness>>, path: string, doc: Document = h.dom.window.document) {
    const leaf: any = { app: h.app, type: 'markdown', view: null };
    const view = new FileView(leaf); leaf.view = view; view.file = h.files.get(path) as TFile;
    h.app.workspace.leaves.push(leaf);
    const header = doc.createElement('div'); header.className = 'view-header';
    const parent = doc.createElement('div'); parent.className = 'view-header-title-parent'; header.append(parent);
    const native: string[] = [];
    for (const [index, part] of view.file.parent!.path.split('/').entries()) {
        const crumb = doc.createElement('span'); crumb.className = 'view-header-breadcrumb';
        const text = doc.createElement('span'); text.textContent = part; crumb.append(text);
        crumb.addEventListener('click', () => native.push(view.file!.parent!.path.split('/').slice(0, index + 1).join('/')));
        parent.append(crumb); const separator = doc.createElement('span'); separator.className = 'view-header-breadcrumb-separator'; separator.textContent = '/'; parent.append(separator);
    }
    view.containerEl.prepend(header); doc.body.append(view.containerEl);
    return { leaf, view, header, parent, native, crumbs: Array.from(parent.querySelectorAll<HTMLElement>('.view-header-breadcrumb')) };
}

test('header routing defaults on, persists its switch, and restores valid temporary browsing without adding pins', async () => {
    assert.equal(normalizeData(null).redirectBreadcrumbs, true);
    const data = normalizeData({ pinnedFolders: ['A'], activeFolderPath: null, browseFolderPath: 'Other/Sub', redirectBreadcrumbs: false,
        zones: { '@Other/Sub': { expanded: ['Other/Sub/Deep'], scrollTop: 47 } } });
    assert.equal(data.redirectBreadcrumbs, false); assert.equal(data.activeFolderPath, null);
    assert.equal(browsingPath(data), 'Other/Sub'); assert.equal(getZone(data).scrollTop, 47);
    assert.deepEqual(normalizeData({ browseFolderPath: '../invalid' }).browseFolderPath, null);
    remapData(data, 'Other', 'Renamed'); assert.equal(browsingPath(data), 'Renamed/Sub');
    removePath(data, 'Renamed'); assert.equal(data.browseFolderPath, null);
    const h = await harness();
    try {
        const settings = h.plugin.settings[0] as any;
        assert.equal(settings.getControlValue('redirectBreadcrumbs'), true);
        settings.setControlValue('redirectBreadcrumbs', false); h.plugin.flushSave(); await settle();
        assert.equal(normalizeData((h.plugin as any).saved).redirectBreadcrumbs, false);
        settings.setControlValue('redirectBreadcrumbs', true);
        assert.equal(settings.getControlValue('redirectBreadcrumbs'), true);
    } finally { await h.close(); }
});

test('header clicks locate the clicked ancestor in FPV, reveal the panel, and preserve the open note', async () => {
    const h = await harness();
    try {
        h.add('A/Sub/Deep/note.md'); const note = h.files.get('A/Sub/Deep/note.md') as TFile;
        h.app.workspace.active = note; const header = noteHeader(h, note.path);
        const revealed: unknown[] = []; h.app.workspace.revealLeaf = async leaf => { revealed.push(leaf); };
        header.crumbs[1].firstElementChild!.dispatchEvent(new h.dom.window.MouseEvent('click', { bubbles: true, cancelable: true }));
        await settle();
        assert.deepEqual(header.native, []); assert.equal(browsingPath(h.plugin.data), 'A/Sub');
        assert.equal(h.plugin.data.activeFolderPath, 'A'); assert.equal(h.plugin.data.activeSubfolderPath, 'A/Sub');
        assert.ok(h.row(note.path)); assert.equal(h.app.workspace.active, note); assert.equal(h.app.workspace.opened.length, 0);
        assert.equal(revealed.length, 1);
        header.crumbs[0].click(); await settle(); assert.equal(browsingPath(h.plugin.data), 'A');
        assert.equal(h.plugin.data.browseFolderPath, null); assert.deepEqual(h.plugin.data.pinnedFolders, ['A', 'B', 'C']);
    } finally { await h.close(); }
});

test('deep and unpinned header folders browse temporarily, with correct creation, search, rename state and return to pins', async () => {
    const h = await harness();
    try {
        h.add('A/Sub/Deep/note.md'); h.add('Outside/Sub/note.md');
        for (const path of ['A/Sub/Deep/note.md', 'Outside/Sub/note.md']) {
            const header = noteHeader(h, path); h.app.workspace.active = header.view.file;
            header.crumbs.at(-1)!.click(); await settle();
            assert.equal(browsingPath(h.plugin.data), header.view.file!.parent!.path);
            assert.ok(h.row(path)); assert.deepEqual(header.native, []);
        }
        assert.equal(h.plugin.data.activeFolderPath, null); assert.equal(h.plugin.data.browseFolderPath, 'Outside/Sub');
        await h.plugin.setPinned('AlreadyGone', false); assert.equal(h.plugin.data.browseFolderPath, 'Outside/Sub');
        assert.equal(h.el.querySelector('.fpv-pin.is-active'), null);
        assert.match(h.tool(5).getAttribute('aria-label')!, /Outside\/Sub/);
        h.tool(0).click(); await settle(); assert.ok(h.files.has('Outside/Sub/未命名.md'));
        assert.deepEqual(h.plugin.data.pinnedFolders, ['A', 'B', 'C']);
        await h.app.fileManager.renameFile(h.files.get('Outside')!, 'Renamed');
        assert.equal(browsingPath(h.plugin.data), 'Renamed/Sub'); assert.ok(h.row('Renamed/Sub/note.md'));
        h.pin('B').click(); assert.equal(h.plugin.data.browseFolderPath, null); assert.ok(h.row('B/other.md'));
    } finally { await h.close(); }
});

test('header routing disabled or unloaded leaves native clicks untouched; re-enabling uses existing dynamic headers', async () => {
    const h = await harness();
    try {
        const header = noteHeader(h, 'A/Sub/deep.md'); const settings = h.plugin.settings[0] as any;
        settings.setControlValue('redirectBreadcrumbs', false); header.crumbs[1].click();
        assert.deepEqual(header.native, ['A/Sub']); assert.equal(browsingPath(h.plugin.data), 'A');
        settings.setControlValue('redirectBreadcrumbs', true); header.crumbs[1].click(); await settle();
        assert.deepEqual(header.native, ['A/Sub']); assert.equal(browsingPath(h.plugin.data), 'A/Sub');
        h.plugin.onunload(); header.crumbs[1].click(); assert.deepEqual(header.native, ['A/Sub', 'A/Sub']);
    } finally { await h.close(); }
});

test('header routing uses the owning inactive note instead of the active file, including duplicate folder names', async () => {
    const h = await harness();
    try {
        h.add('Other/Sub/note.md'); const header = noteHeader(h, 'Other/Sub/note.md');
        h.app.workspace.active = h.files.get('A/Sub/deep.md') as TFile;
        header.crumbs[1].click(); await settle();
        assert.equal(browsingPath(h.plugin.data), 'Other/Sub'); assert.ok(h.row('Other/Sub/note.md'));
        assert.equal(h.app.workspace.active.path, 'A/Sub/deep.md'); assert.deepEqual(header.native, []);
    } finally { await h.close(); }
});

test('modified clicks, separators, note titles, foreign and stale headers keep native behavior', async () => {
    const h = await harness();
    try {
        const header = noteHeader(h, 'A/Sub/deep.md');
        for (const extra of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }])
            header.crumbs[1].dispatchEvent(new h.dom.window.MouseEvent('click', { bubbles: true, cancelable: true, ...extra }));
        assert.equal(header.native.length, 5); assert.equal(browsingPath(h.plugin.data), 'A');
        const stale = header.crumbs[1]; stale.textContent = 'stale'; stale.click();
        assert.equal(header.native.length, 6); assert.equal(browsingPath(h.plugin.data), 'A');
        header.parent.querySelector('.view-header-breadcrumb-separator')!.dispatchEvent(new h.dom.window.MouseEvent('click', { bubbles: true }));
        const fake = header.header.cloneNode(true) as HTMLElement; h.el.append(fake); fake.querySelector<HTMLElement>('.view-header-breadcrumb')!.click();
        assert.equal(browsingPath(h.plugin.data), 'A');
    } finally { await h.close(); }
});

test('pop-out header documents are attached once, work across realms, and detach when their window closes', async () => {
    const h = await harness(); const popout = new JSDOM('<body></body>');
    try {
        const header = noteHeader(h, 'A/Sub/deep.md', popout.window.document);
        h.app.workspace.trigger('window-open', {}, popout.window); h.app.workspace.trigger('window-open', {}, popout.window);
        header.crumbs[1].click(); await settle(); assert.deepEqual(header.native, []); assert.equal(browsingPath(h.plugin.data), 'A/Sub');
        h.app.workspace.trigger('window-close', {}, popout.window); header.crumbs[1].click(); assert.deepEqual(header.native, ['A/Sub']);
    } finally { popout.window.close(); await h.close(); }
});

test('header navigation can create a missing FPV pane and only the newest pending request changes location', async () => {
    const h = await harness();
    try {
        await h.view.onClose(); (h.view as any).cleanup.forEach((fn: any) => fn());
        h.app.workspace.leaves = h.app.workspace.leaves.filter(leaf => leaf.view !== h.view);
        const header = noteHeader(h, 'A/Sub/deep.md'); const gate = deferred();
        const getLeft = h.app.workspace.getLeftLeaf;
        h.app.workspace.getLeftLeaf = (split: boolean) => {
            const leaf = getLeft(split); const setState = leaf.setViewState;
            leaf.setViewState = async (state: any) => { await gate.promise; await setState(state); }; return leaf;
        };
        header.crumbs[0].click(); header.crumbs[1].click(); gate.resolve(); await settle(); await settle();
        assert.equal(browsingPath(h.plugin.data), 'A/Sub'); assert.equal(h.app.workspace.opened.length, 0);
        assert.equal(h.plugin.views().length, 1);
        for (const view of h.plugin.views()) { await view.onClose(); (view as any).cleanup.forEach((fn: any) => fn()); }
    } finally { await h.close(); }
});

test('failed plugin navigation falls back to the native folder action and reports failure', async () => {
    const h = await harness();
    try {
        const native: string[] = [];
        h.app.internalPlugins.getEnabledPluginById = (id: string) => id === 'file-explorer' ? { revealInFolder: (folder: any) => native.push(folder.path) } : null;
        h.view.browseFolder = () => false;
        const header = noteHeader(h, 'A/Sub/deep.md'); header.crumbs[1].click(); await settle();
        assert.deepEqual(native, ['A/Sub']); assert.match(Notice.messages.at(-1)!, /操作失败/);
        assert.equal(browsingPath(h.plugin.data), 'A');
    } finally { await h.close(); }
});

test('temporary folders survive restart and disabled subfolder shortcuts, and deletion falls back to a usable region', async () => {
    const h = await harness({ showSubfolderBar: false });
    try {
        assert.equal(h.view.browseFolder(h.files.get('A/Sub') as any), true);
        assert.equal(h.plugin.data.browseFolderPath, 'A/Sub'); assert.ok(h.row('A/Sub/deep.md'));
        const saved = normalizeData(JSON.parse(JSON.stringify(h.plugin.data)));
        assert.equal(browsingPath(saved), 'A/Sub'); assert.equal(saved.showSubfolderBar, false);
        await h.app.fileManager.trashFile(h.files.get('A/Sub')!);
        assert.equal(h.plugin.data.browseFolderPath, null); assert.ok(h.row('A/one.md'));
    } finally { await h.close(); }
});

test('a restored deferred FPV leaf is loaded before header navigation without creating a second pane', async () => {
    const h = await harness();
    try {
        const leaf = h.view.leaf as any; const original = h.view;
        await original.onClose(); (original as any).cleanup.forEach((fn: any) => fn());
        leaf.view = { containerEl: original.containerEl }; let loads = 0;
        leaf.loadIfDeferred = async () => { loads++; leaf.view = original; await original.onOpen(); };
        const header = noteHeader(h, 'A/Sub/deep.md'); header.crumbs[1].click(); await settle(); await settle();
        assert.equal(loads, 1); assert.equal(h.plugin.views().length, 1);
        assert.equal(browsingPath(h.plugin.data), 'A/Sub'); assert.deepEqual(header.native, []);
    } finally { await h.close(); }
});

test('switching routing off while a pane is loading preserves the existing location and uses the native fallback', async () => {
    const h = await harness();
    try {
        await h.view.onClose(); (h.view as any).cleanup.forEach((fn: any) => fn());
        h.app.workspace.leaves = h.app.workspace.leaves.filter(leaf => leaf.view !== h.view);
        const native: string[] = [], gate = deferred(); const getLeft = h.app.workspace.getLeftLeaf;
        h.app.internalPlugins.getEnabledPluginById = (id: string) => id === 'file-explorer' ? { revealInFolder: (folder: any) => native.push(folder.path) } : null;
        h.app.workspace.getLeftLeaf = split => {
            const leaf = getLeft(split), setState = leaf.setViewState;
            leaf.setViewState = async (state: any) => { await gate.promise; await setState(state); }; return leaf;
        };
        const header = noteHeader(h, 'A/Sub/deep.md'); header.crumbs[1].click();
        (h.plugin.settings[0] as any).setControlValue('redirectBreadcrumbs', false);
        gate.resolve(); await settle(); await settle();
        assert.equal(browsingPath(h.plugin.data), 'A'); assert.deepEqual(native, ['A/Sub']);
        for (const view of h.plugin.views()) { await view.onClose(); (view as any).cleanup.forEach((fn: any) => fn()); }
    } finally { await h.close(); }
});

test('breadcrumb-shaped HTML inside note content never intercepts a body click', async () => {
    const h = await harness();
    try {
        const header = noteHeader(h, 'A/Sub/deep.md');
        const fake = header.header.cloneNode(true) as HTMLElement; header.view.contentEl.append(fake);
        let bodyClicks = 0; fake.addEventListener('click', () => bodyClicks++);
        fake.querySelector<HTMLElement>('.view-header-breadcrumb')!.click();
        assert.equal(bodyClicks, 1); assert.equal(browsingPath(h.plugin.data), 'A');
    } finally { await h.close(); }
});

test('note rows and list background move notes into their respective folders', async () => {
    const h = await harness();
    try {
        h.row('A/Sub').click();
        startDrag(h, 'A/one.md');
        assert.equal(dragEvent(h, h.row('A/Sub/deep.md'), 'dragover').transfer.dropEffect, 'move');
        assert.ok(h.row('A/Sub').classList.contains('fpv-drop-first'));
        assert.ok(h.row('A/Sub/deep.md').classList.contains('fpv-drop-group'));
        assert.ok(!h.row('A/Sub/deep.md').classList.contains('fpv-drop-target'));
        dragEvent(h, h.row('A/Sub/deep.md'), 'drop'); await settle();
        assert.equal(h.el.querySelector('.fpv-drop-group'), null);
        assert.ok(h.files.has('A/Sub/one.md'));
        h.pin('A').click();
        startDrag(h, 'A/Sub/one.md');
        dragEvent(h, h.el.querySelector('[role="tree"]')!, 'drop'); await settle();
        assert.ok(h.files.has('A/one.md'));
    } finally { await h.close(); }
});

test('hidden parent folders remain accessible through shortcuts and support inline rename', async () => {
    const h = await harness({ showParentFolders: false });
    try {
        assert.equal(h.plugin.data.showParentFolders, false);
        assert.ok(h.row('A/one.md'));
        assert.ok(!h.row('A/Sub'));
        subtab(h, 'A/Sub').dispatchEvent(new h.dom.window.MouseEvent('contextmenu', { bubbles: true }));
        Menu.last!.items.find(item => item.title === '重命名')!.action();
        const input = h.el.querySelector<HTMLInputElement>('.fpv-input')!;
        assert.ok(input); input.value = 'Renamed'; h.key(input, 'Enter'); await settle();
        assert.ok(!h.row('A/Renamed'));
        subtab(h, 'A/Renamed').click();
        assert.ok(h.row('A/Renamed/deep.md'));
    } finally { await h.close(); }
});
