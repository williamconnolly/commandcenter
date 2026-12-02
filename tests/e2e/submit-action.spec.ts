import { expect, test as base, chromium, type BrowserContext } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const extensionPath = path.resolve('dist');

const test = base.extend<{ context: BrowserContext }>({
    context: async ({}, use) => {
        const userDataDir = await mkdtemp(path.join(tmpdir(), 'commandcenter-'));
        const context = await chromium.launchPersistentContext(userDataDir, {
            channel: 'chromium',
            headless: true,
            args: [
                `--disable-extensions-except=${extensionPath}`,
                `--load-extension=${extensionPath}`,
            ],
        });

        try {
            await use(context);
        } finally {
            await context.close();
            await rm(userDataDir, { recursive: true, force: true });
        }
    },
});

test('submits the match nearest the viewport center after scrolling, and a lone match', async ({ context }) => {
    await context.route('https://submit-test.example/**', route => route.fulfill({
        contentType: 'text/html',
        body: `
            <style>
                body { margin: 0; height: 7000px; }
                section { position: absolute; left: 20px; }
                a, button { display: block; height: 40px; box-sizing: border-box; }
            </style>
            <section style="top: 100px"><button data-testid="fastDownloadBtn" id="download">Download</button></section>
            <section style="top: 1800px"><div class="k2s-preview"></div><a id="first" href="#first">First</a></section>
            <section style="top: 2400px"><div class="k2s-preview"></div><a id="second" href="#second">Second</a></section>
            <section style="top: 5000px"><div class="k2s-preview"></div><a id="third" href="#third">Third</a></section>
            <script>
                document.addEventListener('click', event => {
                    event.preventDefault();
                    document.documentElement.dataset.clicked = event.target.id;
                });
            </script>
        `,
    }));

    const page = await context.newPage();
    await page.setViewportSize({ width: 1000, height: 800 });
    await page.goto('https://submit-test.example/');

    for (const [scrollY, expected] of [[0, 'download'], [1700, 'first'], [1900, 'second'], [4600, 'third']] as const) {
        await page.evaluate(y => {
            window.scrollTo(0, y);
            delete document.documentElement.dataset.clicked;
        }, scrollY);
        await expect.poll(() => page.evaluate(() => {
            window.dispatchEvent(new CustomEvent('commandcenter:action:submit'));
            return document.documentElement.dataset.clicked;
        })).toBe(expected);
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrollY);
    }

    // A single match still fires, even when it is outside the viewport.
    await page.evaluate(() => {
        document.querySelectorAll('section:not(:first-of-type)').forEach(section => section.remove());
        delete document.documentElement.dataset.clicked;
    });
    await expect.poll(() => page.evaluate(() => {
        window.dispatchEvent(new CustomEvent('commandcenter:action:submit'));
        return document.documentElement.dataset.clicked;
    })).toBe('download');
});
