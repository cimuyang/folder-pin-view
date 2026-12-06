// Optional browser QA. Install Playwright or set FPV_PLAYWRIGHT_MODULE to its package directory.
import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const output = path.resolve('artifacts/browser');
await mkdir(output, { recursive: true });
await build({
    entryPoints: ['tests/preview.ts'],
    outfile: path.join(output, 'preview.js'),
    bundle: true,
    platform: 'browser',
    format: 'iife',
    alias: { obsidian: path.resolve('tests/obsidian.ts') },
});
const css = await readFile('styles.css', 'utf8');
await writeFile(path.join(output, 'index.html'), `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<style>
:root { --background-primary:#fff; --background-secondary:#f5f6f8; --text-normal:#24272d; --text-muted:#636975; --text-faint:#858b96;
--background-modifier-hover:#eceef1; --background-modifier-active-hover:#e4e6eb; --background-modifier-border:#e2e5e9; --interactive-accent:#7462c7;
--text-error:#ce4141; --icon-color:#68707c; --font-ui-small:13px; --font-ui-smaller:12px;
--font-ui-medium:14px; --radius-s:4px; --icon-m:17px; }
:root.theme-dark { --background-primary:#1e1f24; --background-secondary:#18191d; --text-normal:#e2e3e8; --text-muted:#a5a7b2; --text-faint:#787d8b;
--background-modifier-hover:#2c2e37; --background-modifier-active-hover:#343742; --background-modifier-border:#353741; --icon-color:#a5a7b2; --interactive-accent:#aa96ef; }
* { box-sizing:border-box; } body { margin:0; font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', 'Microsoft YaHei', sans-serif;
background:var(--background-primary); color:var(--text-normal); } button,input { font:inherit; }
.workspace-leaf-content { width:100vw; height:100vh; background:var(--background-primary); }
.mock-note-editor,.mock-note-title { display:none; } ${css}</style><body><script src="preview.js"></script></body></html>`);

const { chromium } = await import(process.env.FPV_PLAYWRIGHT_MODULE
    ? pathToFileURL(path.join(process.env.FPV_PLAYWRIGHT_MODULE, 'index.mjs')).href : 'playwright');
const browser = await chromium.launch({
    headless: true,
    ...(process.env.FPV_BROWSER_EXECUTABLE ? { executablePath: process.env.FPV_BROWSER_EXECUTABLE } : {}),
});
const page = await browser.newPage({ viewport: { width: 320, height: 720 }, deviceScaleFactor: 1 });
const errors: string[] = [];
page.on('pageerror', error => { errors.push(error.message); console.error('Preview error:', error.message); });
const checks: string[] = [];

async function load(width = 320, height = 720, language = 'zh', theme = 'tonal') {
    await page.setViewportSize({ width, height });
    await page.goto(pathToFileURL(path.join(output, 'index.html')).href + `?lang=${language}&theme=${theme}`);
    await page.waitForFunction(() => (window as any).preview?.view.contentEl.querySelector('.fpv-pin'), undefined, { timeout: 5000 });
    await page.evaluate(() => window.scrollTo(0, 0));
}

const pin = (p: string) => page.locator(`.fpv-pin[data-path="${p}"]`);
const row = (p: string) => page.locator(`.fpv-row[data-path="${p}"]`);

async function geometry() {
    return page.evaluate(() => {
        const rect = (selector: string) => {
            const r = document.querySelector(selector)!.getBoundingClientRect();
            return { x: r.x, y: r.y, w: r.width, h: r.height, b: r.bottom, r: r.right };
        };
        return {
            nav: rect('.fpv-navigation'),
            parent: rect('.fpv-parent-bar'),
            child: rect('.fpv-subfolder-bar'),
            tree: rect('.fpv-tree'),
            toolbar: rect('.fpv-toolbar'),
            overflow: document.documentElement.scrollWidth > innerWidth,
            tools: [...document.querySelectorAll('.fpv-tool')].map(el => el.getBoundingClientRect().right),
        };
    });
}

try {
    for (const [width, height, dark, theme] of [
        [320, 720, false, 'tonal'],
        [240, 620, true, 'tonal'],
        [320, 720, false, 'linear'],
        [320, 720, true, 'editorial'],
        [320, 720, false, 'native'],
        [175, 320, false, 'tonal'],
    ] as const) {
        await load(width, height, 'zh', theme);
        if (dark) await page.evaluate(() => document.documentElement.classList.add('theme-dark'));
        const g = await geometry();
        assert.ok(g.parent.x < g.child.x && Math.abs(g.parent.y - g.child.y) < 4);
        assert.ok(g.tree.y > g.nav.y && g.tree.h > height * 0.3 && g.tree.b <= height + 1);
        assert.ok(!g.overflow && g.tools.length === 5 && g.tools.every(right => right <= width + 1));
        assert.ok(g.parent.h > 20 && g.child.h > 20);
        await page.screenshot({ path: path.join(output, `vertical-${theme}-${dark ? 'dark' : 'light'}-${width}.png`) });
        checks.push(`vertical ${theme} ${width}x${height} ${dark ? 'dark' : 'light'}: geometry, 5 tools, no overflow`);
    }

    await load(320, 720, 'zh', 'tonal');
    await page.evaluate(() => (window as any).preview.plugin.setLayout('horizontal'));
    const horizontal = await geometry();
    assert.ok(horizontal.child.y > horizontal.parent.y && horizontal.tree.y > horizontal.child.y);
    await page.screenshot({ path: path.join(output, 'horizontal-tonal-light-320.png') });
    checks.push('horizontal tonal layout');

    // Adversarial theme compatibility check (Baseline column .nav-header + unhovered collapse + harsh button reset)
    await page.evaluate(() => {
        const style = document.createElement('style');
        style.id = 'adversarial-baseline';
        style.textContent = `
            .nav-header { display: flex; flex-direction: column; align-items: center; padding: 8px 16px; }
            .nav-header:first-child:not(:hover) .nav-buttons-container { gap: 4px !important; padding: 0 !important; }
            .nav-header:first-child:not(:hover) .nav-buttons-container .nav-action-button { padding: 2px !important; }
            .nav-header:first-child:not(:hover) .nav-buttons-container svg { width: 0px; height: 0px; }
            button:not(.clickable-icon) { border: 2px solid red; box-shadow: 0 4px 0 blue; min-width: 120px; }
        `;
        document.head.append(style);
    });
    const collapsed = await page.evaluate(() => {
        const bar = document.querySelector('.fpv-toolbar')!.getBoundingClientRect();
        const pin = getComputedStyle(document.querySelector('.fpv-pin')!);
        return { h: bar.height, border: pin.borderTopWidth, shadow: pin.boxShadow };
    });
    assert.ok(collapsed.h < 14, `expected Baseline collapsed toolbar height < 14, got ${collapsed.h}`);
    assert.equal(collapsed.border, '0px');
    assert.equal(collapsed.shadow, 'none');
    await page.hover('.fpv-header');
    const expanded = await page.evaluate(() =>
        [...document.querySelectorAll('.fpv-tool')].map(el => {
            const r = el.getBoundingClientRect();
            return { x: r.x, y: r.y };
        }));
    assert.equal(expanded.length, 5);
    assert.ok(expanded.every((r, i) => (i === 0 || expanded[i - 1].x < r.x) && Math.abs(r.y - expanded[0].y) < 2));
    await page.evaluate(() => document.getElementById('adversarial-baseline')?.remove());
    checks.push('adversarial Baseline & global button theme compatibility');

    assert.deepEqual(errors, []);
    await writeFile(path.join(output, 'result.json'), JSON.stringify({ checks, errors }, null, 2));
    console.log(JSON.stringify({ checks, errors }, null, 2));
} catch (error) {
    console.error(JSON.stringify({ checks, errors }, null, 2));
    await page.screenshot({ path: path.join(output, 'failure.png') });
    throw error;
} finally {
    await browser.close();
}
