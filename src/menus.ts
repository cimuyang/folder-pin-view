import { App, Menu, TAbstractFile, TFile, TFolder } from 'obsidian';
import {
    browsingPath, effectiveSortOrder, PinMarker, PluginData, SORT_ORDERS, SortOrder, zoneKey,
} from './model';
import type { TextKey } from './i18n';
import { BatchDeleteModal, MoveFolderModal, NewFolderMoveModal, PinMarkerModal } from './modals';
import {
    canShowInSystemExplorer, copyText, FILE_MENU_SOURCE, fileExplorerEnabled, menuHasIcon,
    openPluginSettings, searchAvailable, showInSystemExplorer,
} from './native';

export type FolderMenuContext = 'pin' | 'subfolder' | 'tree';

export interface MenuHost {
    app: App;
    pluginId: string;
    data: PluginData;
    t: (key: TextKey | SortOrder) => string;
    extendFileMenu(menu: Menu, file: TAbstractFile): void;
    openFile(file: TFile, mode?: false | 'tab' | 'split' | 'window'): Promise<void>;
    openSelected(paths: string[]): Promise<void>;
    startCreate(folder: boolean, parentPath: string): Promise<void>;
    startRename(file: TAbstractFile): void;
    moveToFolder(paths: string[], target: TFolder): Promise<void>;
    moveToNewFolder(paths: string[], parent: TFolder, folderName: string): Promise<void>;
    deleteFile(file: TAbstractFile): Promise<void>;
    deleteBatch(paths: string[]): Promise<void>;
    duplicate(file: TFile): Promise<void>;
    setPinned(path: string, pinned: boolean): Promise<void>;
    setPinMarker(path: string, marker: PinMarker | null): void;
    hideSubfolder(path: string): void;
    hiddenSubfolderCount(parentPath: string): number;
    restoreHiddenSubfolders(parentPath: string): void;
    togglePinNote(folderPath: string | null, notePath: string): void;
    setSortOrder(order: SortOrder, rootPath: string | null): void;
    setLayout(layout: PluginData['layout']): void;
    setAutoReveal(enabled: boolean): void;
    revealActive(explicit?: boolean): void;
    toggleAll(): void;
    hasExpandableFolders(): boolean;
    hasExpandedFolders(): boolean;
    searchFolder(folder?: TFolder | null): Promise<void>;
    rootFolder(): TFolder | null;
}

export function buildSortMenu(host: MenuHost, rootPath: string | null): Menu {
    const menu = new Menu();
    const current = effectiveSortOrder(host.data, rootPath);
    SORT_ORDERS.forEach((order, index) => {
        if (index === 2 || index === 4) menu.addSeparator();
        menu.addItem(item => item
            .setTitle(host.t(order))
            .setChecked(current === order)
            .onClick(() => host.setSortOrder(order, rootPath)));
    });
    return menu;
}

export function buildViewOptionsMenu(host: MenuHost): Menu {
    const menu = new Menu();
    menu.addItem(item => item
        .setTitle(host.t('reveal'))
        .setIcon('crosshair')
        .onClick(() => host.revealActive(true)));
    menu.addItem(item => item
        .setTitle(host.t('autoReveal'))
        .setIcon('gallery-vertical')
        .setChecked(host.data.autoReveal)
        .onClick(() => host.setAutoReveal(!host.data.autoReveal)));
    const expanded = host.hasExpandedFolders();
    if (expanded || host.hasExpandableFolders()) {
        menu.addItem(item => item
            .setTitle(host.t(expanded ? 'collapse' : 'expand'))
            .setIcon(expanded ? 'chevrons-down-up' : 'chevrons-up-down')
            .onClick(() => host.toggleAll()));
    }
    menu.addSeparator();
    menu.addItem(item => item
        .setTitle(host.t('horizontal'))
        .setChecked(host.data.layout === 'horizontal')
        .onClick(() => host.setLayout('horizontal')));
    menu.addItem(item => item
        .setTitle(host.t('vertical'))
        .setChecked(host.data.layout === 'vertical')
        .onClick(() => host.setLayout('vertical')));
    menu.addSeparator();
    menu.addItem(item => item
        .setTitle(host.t('openSettings'))
        .setIcon('sliders-horizontal')
        .onClick(() => { openPluginSettings(host.app, host.pluginId); }));
    return menu;
}

export function buildMultiSelectionMenu(host: MenuHost, selectedPaths: string[]): Menu {
    const menu = new Menu();
    // Snapshot the selection so later UI changes cannot mutate this operation.
    const paths = [...selectedPaths];
    const filePaths = paths.filter(path => host.app.vault.getAbstractFileByPath(path) instanceof TFile);
    if (filePaths.length) {
        menu.addItem(item => item
            .setTitle(`${host.t('openSelected')} (${filePaths.length})`)
            .setSection('open')
            .setIcon('files')
            .onClick(() => { void host.openSelected(filePaths); }));
    }
    const parentFolder = host.rootFolder() ?? host.app.vault.getRoot();
    menu.addItem(item => item
        .setTitle(host.t('moveToNewFolder'))
        .setSection('action')
        .setIcon('folder-plus')
        .onClick(() => {
            new NewFolderMoveModal(
                host.app,
                parentFolder,
                {
                    title: host.t('moveToNewFolder'),
                    placeholder: host.t('newFolderNamePlaceholder'),
                    confirm: host.t('confirmMove'),
                    cancel: host.t('cancel'),
                    invalidName: host.t('invalidName'),
                    exists: host.t('exists'),
                },
                name => host.moveToNewFolder(paths, parentFolder, name),
            ).open();
        }));
    const files = paths
        .map(path => host.app.vault.getAbstractFileByPath(path))
        .filter((item): item is TAbstractFile => item !== null);
    host.app.workspace.trigger('files-menu', menu, files, FILE_MENU_SOURCE);
    // Avoid duplicating Obsidian core File Explorer's own "Move N files to..." entry.
    if (!fileExplorerEnabled(host.app) && !menuHasIcon(menu, ['folder-tree', 'folder-input'])) {
        menu.addItem(item => item
            .setTitle(`${host.t('moveSelected')} (${paths.length})…`)
            .setSection('action')
            .setIcon('folder-input')
            .onClick(() => {
                new MoveFolderModal(
                    host.app, paths, host.t('vault'), host.t('chooseFolder'),
                    target => { void host.moveToFolder(paths, target); },
                    host.data.recentMoveFolders,
                ).open();
            }));
    }
    menu.addItem(item => item
        .setTitle(`${host.t('deleteSelected')} (${paths.length})`)
        .setSection('danger')
        .setIcon('trash-2')
        .setWarning(true)
        .onClick(() => openBatchDelete(host, paths)));
    return menu;
}

export function openBatchDelete(host: MenuHost, paths: string[]): void {
    const roots = paths
        .filter(path => !paths.some(other => other !== path && (other === '' || path.startsWith(other + '/'))))
        .map(path => host.app.vault.getAbstractFileByPath(path))
        .filter((file): file is TAbstractFile => file !== null);
    if (!roots.length) return;
    if (roots.length === 1) {
        void host.deleteFile(roots[0]);
        return;
    }
    new BatchDeleteModal(
        host.app,
        roots,
        {
            title: host.t('deleteConfirmTitle'),
            confirm: host.t('delete'),
            cancel: host.t('cancel'),
            countLabel: host.t('selectedItems'),
        },
        () => host.deleteBatch(roots.map(file => file.path)),
    ).open();
}

export function buildFolderMenu(host: MenuHost, folder: TFolder, context: FolderMenuContext = 'tree'): Menu {
    const menu = new Menu();
    const isRoot = folder.isRoot();
    menu.addItem(item => item
        .setTitle(host.t('newNote'))
        .setSection('action-primary')
        .setIcon('square-pen')
        .onClick(() => { void host.startCreate(false, isRoot ? '' : folder.path); }));
    menu.addItem(item => item
        .setTitle(host.t('newFolder'))
        .setSection('action-primary')
        .setIcon('folder-plus')
        .onClick(() => { void host.startCreate(true, isRoot ? '' : folder.path); }));
    host.extendFileMenu(menu, folder);
    if (!isRoot) {
        const pinned = host.data.pinnedFolders.includes(folder.path);
        menu.addItem(item => item
            .setTitle(host.t(pinned ? 'unpin' : 'pin'))
            .setSection('fpv')
            .setIcon(pinned ? 'pin-off' : 'pin')
            .onClick(() => { void host.setPinned(folder.path, !pinned); }));
        if (context === 'pin') {
            menu.addItem(item => item
                .setTitle(host.t('setMarker'))
                .setSection('fpv')
                .setIcon('palette')
                .onClick(() => {
                    new PinMarkerModal(
                        host.app,
                        host.data.pinMarkers[folder.path],
                        {
                            title: host.t('markerTitle'),
                            color: host.t('markerColor'),
                            icon: host.t('markerIcon'),
                            reset: host.t('markerReset'),
                            done: host.t('done'),
                        },
                        marker => host.setPinMarker(folder.path, marker),
                    ).open();
                }));
            const hiddenCount = host.hiddenSubfolderCount(folder.path);
            if (hiddenCount > 0) {
                menu.addItem(item => item
                    .setTitle(`${host.t('restoreHiddenSubfolders')} (${hiddenCount})`)
                    .setSection('fpv')
                    .setIcon('eye')
                    .onClick(() => host.restoreHiddenSubfolders(folder.path)));
            }
        } else if (context === 'subfolder') {
            menu.addItem(item => item
                .setTitle(host.t('hideSubfolder'))
                .setSection('fpv')
                .setIcon('eye-off')
                .onClick(() => host.hideSubfolder(folder.path)));
        }
        if (searchAvailable(host.app) && !menuHasIcon(menu, ['search'])) {
            menu.addItem(item => item
                .setTitle(host.t('searchInGlobal'))
                .setSection('fpv')
                .setIcon('search')
                .onClick(() => { void host.searchFolder(folder); }));
        }
        if (!menuHasIcon(menu, ['folder-tree'])) {
            menu.addItem(item => item
                .setTitle(`${host.t('moveTo')}…`)
                .setSection('action')
                .setIcon('folder-input')
                .onClick(() => {
                    new MoveFolderModal(
                        host.app, [folder.path], host.t('vault'), host.t('chooseFolder'),
                        target => { void host.moveToFolder([folder.path], target); },
                        host.data.recentMoveFolders,
                    ).open();
                }));
        }
        menu.addItem(item => item
            .setTitle(host.t('rename'))
            .setSection('action')
            .setIcon('pencil')
            .onClick(() => host.startRename(folder)));
        menu.addItem(item => item
            .setTitle(host.t('copyPath'))
            .setSection('system')
            .setIcon('copy')
            .onClick(() => { void copyText(folder.path); }));
        if (canShowInSystemExplorer(host.app) && !menuHasIcon(menu, ['folder-open', 'arrow-up-right'])) {
            menu.addItem(item => item
                .setTitle(host.t('showInSystem'))
                .setSection('system')
                .setIcon('folder-open')
                .onClick(() => { showInSystemExplorer(host.app, folder.path); }));
        }
        menu.addItem(item => item
            .setTitle(host.t('delete'))
            .setSection('danger')
            .setIcon('trash-2')
            .setWarning(true)
            .onClick(() => { void host.deleteFile(folder); }));
    }
    return menu;
}

export function buildFileMenu(host: MenuHost, file: TFile): Menu {
    const menu = new Menu();
    menu.addItem(item => item
        .setTitle(host.t('openTab'))
        .setSection('open')
        .setIcon('file-plus')
        .onClick(() => { void host.openFile(file, 'tab'); }));
    menu.addItem(item => item
        .setTitle(host.t('openRight'))
        .setSection('open')
        .setIcon('separator-vertical')
        .onClick(() => { void host.openFile(file, 'split'); }));
    menu.addItem(item => item
        .setTitle(host.t('openNewWindow'))
        .setSection('open')
        .setIcon('app-window')
        .onClick(() => { void host.openFile(file, 'window'); }));
    const currentRoot = browsingPath(host.data);
    const pinnedList = host.data.pinnedNotes[zoneKey(currentRoot)] ?? [];
    const isPinned = pinnedList.includes(file.path);
    menu.addItem(item => item
        .setTitle(host.t(isPinned ? 'unpinNote' : 'pinNote'))
        .setSection('fpv')
        .setIcon(isPinned ? 'pin-off' : 'pin')
        .onClick(() => host.togglePinNote(currentRoot, file.path)));
    menu.addItem(item => item
        .setTitle(host.t('duplicate'))
        .setSection('action')
        .setIcon('copy-plus')
        .onClick(() => { void host.duplicate(file); }));
    menu.addItem(item => item
        .setTitle(host.t('rename'))
        .setSection('action')
        .setIcon('pencil')
        .onClick(() => host.startRename(file)));
    menu.addItem(item => item
        .setTitle(host.t('copyPath'))
        .setSection('system')
        .setIcon('copy')
        .onClick(() => { void copyText(file.path); }));
    host.extendFileMenu(menu, file);
    if (!menuHasIcon(menu, ['folder-tree'])) {
        menu.addItem(item => item
            .setTitle(`${host.t('moveTo')}…`)
            .setSection('action')
            .setIcon('folder-input')
            .onClick(() => {
                new MoveFolderModal(
                    host.app, [file.path], host.t('vault'), host.t('chooseFolder'),
                    target => { void host.moveToFolder([file.path], target); },
                    host.data.recentMoveFolders,
                ).open();
            }));
    }
    if (canShowInSystemExplorer(host.app) && !menuHasIcon(menu, ['folder-open', 'arrow-up-right'])) {
        menu.addItem(item => item
            .setTitle(host.t('showInSystem'))
            .setSection('system')
            .setIcon('folder-open')
            .onClick(() => { showInSystemExplorer(host.app, file.path); }));
    }
    menu.addItem(item => item
        .setTitle(host.t('delete'))
        .setSection('danger')
        .setIcon('trash-2')
        .setWarning(true)
        .onClick(() => { void host.deleteFile(file); }));
    return menu;
}
