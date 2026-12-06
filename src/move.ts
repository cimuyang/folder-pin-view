import { TAbstractFile, TFolder, Vault } from 'obsidian';
import { containsPath, entryPath, normalizeNameKey } from './model';

export type MoveError = 'missing' | 'exists' | 'invalidMove';
export interface Move { file: TAbstractFile; from: string; path: string }

/** Deduplicate and keep only top-level move roots, returning null if any source is missing. */
export function resolveMoveRoots(vault: Vault, paths: string[]): TAbstractFile[] | null {
    const selected = [...new Set(paths)];
    const rootPaths = selected.filter(path => !selected.some(other => other !== path && containsPath(other, path)));
    const roots: TAbstractFile[] = [];
    for (const path of rootPaths) {
        const file = vault.getAbstractFileByPath(path);
        if (!file) return null;
        roots.push(file);
    }
    return roots;
}

/** Fast pre-check for picker filtering without building destination path arrays per folder. */
export function canMoveRootsTo(roots: readonly TAbstractFile[], target: TFolder): boolean {
    let hasMovable = false;
    const incomingNames = new Set<string>();
    for (const file of roots) {
        if (file instanceof TFolder && containsPath(file.path, target.path)) return false;
        if (file.parent === target) continue;
        const nameKey = normalizeNameKey(file.name);
        if (incomingNames.has(nameKey)) return false;
        incomingNames.add(nameKey);
        hasMovable = true;
    }
    if (!hasMovable) return false;
    return !target.children.some(child => incomingNames.has(normalizeNameKey(child.name)));
}

/** Check the whole batch before changing any path. Selected descendants move with their parent. */
export function planMove(vault: Vault, paths: string[], target: TFolder): { moves: Move[]; error?: MoveError } {
    if (vault.getAbstractFileByPath(target.path) !== target) return { moves: [], error: 'missing' };
    const roots = resolveMoveRoots(vault, paths);
    if (!roots) return { moves: [], error: 'missing' };
    const moves: Move[] = [];
    const destinations = new Set<string>();
    const targetNames = new Set(target.children.map(child => normalizeNameKey(child.name)));
    for (const file of roots) {
        if (file instanceof TFolder && containsPath(file.path, target.path)) return { moves: [], error: 'invalidMove' };
        if (file.parent === target) continue;
        const destination = entryPath(target.path, file.name);
        const key = normalizeNameKey(destination);
        const nameKey = normalizeNameKey(file.name);
        if (destinations.has(key) || targetNames.has(nameKey)) {
            return { moves: [], error: 'exists' };
        }
        destinations.add(key);
        moves.push({ file, from: file.path, path: destination });
    }
    return { moves };
}
