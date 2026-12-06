// Browser-only preview of the real view against the same vault double as regression tests.
import FolderPinPlugin from '../src/main';
import type { ThemeId } from '../src/model';
import { createApp, FileView, installDom, Menu, setLanguage, TFile } from './obsidian';

async function start() {
    installDom(window);
    const params = new URLSearchParams(location.search);
    setLanguage(params.get('lang') === 'en' ? 'en' : 'zh');
    const themeParam = params.get('theme');
    const theme: ThemeId = themeParam === 'linear' || themeParam === 'editorial' || themeParam === 'native' ? themeParam : 'tonal';
    const env = createApp();
    for (const path of ['教学工作/课程准备', '教学工作/课堂记录', '教学工作/家校沟通', '阅读写作/读书笔记', '阅读写作/写作素材', '个人项目']) env.add(path, true);
    for (const path of [
        '教学工作/本周教学计划.md',
        '教学工作/教学进度表.pdf',
        '教学工作/课程结构.canvas',
        '教学工作/教室座位图.png',
        '教学工作/课程准备/第一课教学设计.md',
        '教学工作/课堂记录/课堂观察.md',
        '教学工作/家校沟通/沟通记录.md',
        '阅读写作/阅读清单.md',
        '阅读写作/读书笔记/阅读摘录.md',
    ]) env.add(path);
    env.add('教学工作/课程准备/第一单元/课堂练习.md');
    for (let i = 1; i <= 14; i++) env.add(`归档项目 ${i}`, true);
    for (let i = 1; i <= 10; i++) env.add(`教学工作/专题资料 ${i}`, true);
    for (let i = 1; i <= 16; i++) env.add(`教学工作/备课笔记 ${i}.md`);

    const plugin = new FolderPinPlugin(env.app as any, {} as any);
    (plugin as any).saved = {
        version: 6,
        layout: 'vertical',
        theme,
        showParentFolders: false,
        pinnedFolders: ['教学工作', '阅读写作', '个人项目', ...Array.from({ length: 14 }, (_, i) => `归档项目 ${i + 1}`)],
        activeFolderPath: '教学工作',
        pinnedNotes: { '@教学工作': ['教学工作/本周教学计划.md'] },
        zones: { '@教学工作': { expanded: ['教学工作/课程准备', '教学工作/课程准备/第一单元'], scrollTop: 0 } },
    };
    await plugin.onload();
    await plugin.activateView();

    const createHeader = (path: string) => {
        const leaf: any = { app: env.app, type: 'markdown', view: null };
        const view = new FileView(leaf);
        leaf.view = view;
        view.file = env.files.get(path) as TFile;
        env.app.workspace.leaves.push(leaf);
        view.containerEl.dataset.type = 'markdown';
        Object.assign(view.containerEl.style, { position: 'fixed', left: '365px', top: '8px', width: '380px', height: '50px', zIndex: '20' });
        const header = document.createElement('div');
        header.className = 'view-header';
        const parent = document.createElement('div');
        parent.className = 'view-header-title-parent';
        header.append(parent);
        const native: string[] = [];
        for (const [index, part] of view.file.parent!.path.split('/').entries()) {
            const crumb = document.createElement('span');
            crumb.className = 'view-header-breadcrumb';
            crumb.textContent = part;
            Object.assign(crumb.style, { display: 'inline-block', padding: '8px 5px', cursor: 'pointer' });
            crumb.addEventListener('click', () => native.push(view.file!.parent!.path.split('/').slice(0, index + 1).join('/')));
            parent.append(crumb);
            parent.append(document.createTextNode(' / '));
        }
        view.containerEl.prepend(header);
        return { leaf, view, header, native };
    };
    (window as any).preview = {
        ...env,
        plugin,
        view: plugin.views()[0],
        Menu,
        createHeader,
        setTheme: (next: ThemeId) => plugin.setTheme(next),
    };
}
void start();
