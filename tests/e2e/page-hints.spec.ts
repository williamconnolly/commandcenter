import { expect } from '@playwright/test';
import { test } from './fixtures';

const origin = 'https://page-hints.example';
const hints = '[data-commandcenter-hints]';

test('g t uses the last edited form and focuses its external submit without clicking', async ({ context }) => {
    await context.route(origin + '/**', route => route.fulfill({
        contentType: 'text/html',
        body: `
            <form><button>Subscribe</button></form>
            <form id="editor"><input aria-label="Name" tabindex="8"></form>
            <button id="save" form="editor" tabindex="-1">Save</button>
            <button form="editor">Save and close</button>
            <script>
                window.clicks = 0;
                window.submits = 0;
                document.querySelector('#save').addEventListener('click', () => window.clicks++);
                document.querySelector('#editor').addEventListener('submit', event => {
                    event.preventDefault();
                    window.submits++;
                });
            </script>`,
    }));
    const page = await context.newPage();
    await page.goto(origin);
    const name = page.getByRole('textbox', { name: 'Name' });
    await name.focus();
    await page.keyboard.type('gt');
    await expect(name).toHaveValue('gt');
    await expect(async () => {
        await name.focus();
        await name.blur();
        await page.keyboard.press('g');
        await page.keyboard.press('t');
        await expect(page.locator('#save')).toBeFocused({ timeout: 400 });
    }).toPass();
    await expect(page.locator('#save')).toHaveAttribute('tabindex', '-1');
    await expect(name).toHaveAttribute('tabindex', '8');
    expect(await page.evaluate('({ clicks: window.clicks, submits: window.submits })')).toEqual({
        clicks: 0, submits: 0,
    });

    await page.keyboard.press('Enter');
    expect(await page.evaluate('({ clicks: window.clicks, submits: window.submits })')).toEqual({
        clicks: 1, submits: 1,
    });
});

test('g t stays inside a modal and uses focus-only hints when choices remain', async ({ context }) => {
    await context.route(origin + '/**', route => route.fulfill({
        contentType: 'text/html',
        body: `
            <button id="outside">Save settings</button>
            <dialog>
                <button autofocus>Cancel</button>
                <button hidden>Save hidden</button>
                <button disabled>Save disabled</button>
                <button>Save draft</button>
                <button>Publish</button>
            </dialog>
            <script>
                document.querySelector('dialog').showModal();
                window.clicks = 0;
                document.addEventListener('click', () => window.clicks++);
            </script>`,
    }));
    const page = await context.newPage();
    await page.goto(origin);
    const cancel = page.getByRole('button', { name: 'Cancel' });
    await expect(cancel).toBeFocused();

    await expect(async () => {
        await page.keyboard.press('g');
        await page.keyboard.press('t');
        await expect(page.locator(hints)).toBeVisible({ timeout: 400 });
    }).toPass();
    await page.keyboard.press('Escape');
    await expect(page.locator(hints)).toHaveCount(0);
    await expect(cancel).toBeFocused();
    await expect(page.getByRole('dialog')).toBeVisible();

    await page.keyboard.press('g');
    await page.keyboard.press('t');
    await page.keyboard.press('s');
    await expect(page.getByRole('button', { name: 'Publish' })).toBeFocused();
    await expect(page.locator(hints)).toHaveCount(0);
    expect(await page.evaluate('window.clicks')).toBe(0);

    await page.getByRole('button', { name: 'Save draft' }).evaluate(button => button.remove());
    await page.keyboard.press('g');
    await page.keyboard.press('t');
    await expect(page.getByRole('button', { name: 'Publish' })).toBeFocused();
    await expect(page.locator(hints)).toHaveCount(0);

    await page.getByRole('button', { name: 'Publish' }).evaluate(button => button.remove());
    await cancel.focus();
    await page.keyboard.press('g');
    await page.keyboard.press('t');
    await expect(cancel).toBeFocused();
    await expect(page.locator(hints)).toHaveCount(0);
});

test('page hints focus, follow, and open background links using real keystrokes', async ({ context }) => {
    await context.route(origin + '/**', route => route.fulfill({
        contentType: 'text/html',
        body: `
            <a href="#first">First link</a>
            <a href="#second">Second link</a>
            <input aria-label="Search">
        `,
    }));
    const page = await context.newPage();
    await page.goto(origin);
    await expect(async () => {
        await page.keyboard.press(';');
        await page.keyboard.press(';');
        await expect(page.locator(hints)).toBeVisible({ timeout: 400 });
    }).toPass();
    await page.keyboard.press('s');
    await expect(page.getByRole('link', { name: 'Second link' })).toBeFocused();
    await expect(page).toHaveURL(origin + '/');

    await page.keyboard.press('f');
    await page.keyboard.press('a');
    await expect(page).toHaveURL(origin + '/#first');

    const worker = context.serviceWorkers()[0];
    await worker.evaluate(() => {
        chrome.tabs.onCreated.addListener(function capture(tab) {
            chrome.tabs.onCreated.removeListener(capture);
            void chrome.storage.session.set({ hintTestTab: { url: tab.pendingUrl || tab.url, active: tab.active } });
        });
    });
    await page.keyboard.press('Shift+F');
    await page.keyboard.press('s');
    await expect.poll(() => worker.evaluate(async () => {
        const { hintTestTab } = await chrome.storage.session.get('hintTestTab');
        return hintTestTab;
    })).toEqual({ url: origin + '/#second', active: false });
    expect(await worker.evaluate(async () => {
        const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
        return active.url;
    })).toBe(origin + '/#first');

    await page.evaluate(() => {
        for (let index = 0; index < 10; index++) {
            const button = document.createElement('button');
            button.textContent = 'Extra ' + index;
            document.body.append(button);
        }
    });
    await page.keyboard.press(';');
    await page.keyboard.press(';');
    await page.keyboard.press('a');
    await expect(page.locator(hints)).toBeVisible();
    await page.keyboard.press('s');
    await expect(page.getByRole('link', { name: 'Second link' })).toBeFocused();
    await expect(page.locator(hints)).toHaveCount(0);
});
