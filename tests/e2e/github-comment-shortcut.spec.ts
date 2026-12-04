import { expect } from '@playwright/test';
import { test } from './fixtures';

const prUrl = 'https://github.com/example/repo/pull/1';

test('C copies the focused GitHub PR comment link', async ({ context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'https://github.com' });
    await context.route(prUrl, route => route.fulfill({
        contentType: 'text/html',
        body: `
            <input aria-label="Draft comment">
            <div role="menu" aria-label="First comment" hidden>
                <button role="menuitem">Quote reply<kbd>R</kbd></button>
                <button role="menuitem" data-link="#issuecomment-1">Copy link</button>
            </div>
            <div role="menu" aria-label="Second comment">
                <button role="menuitem">Quote reply<kbd>R</kbd></button>
                <button role="menuitem" data-link="#issuecomment-2">Copy link</button>
            </div>
            <div role="menu" aria-label="Unrelated menu">
                <button role="menuitem" data-link="#unrelated">Copy link</button>
            </div>
            <details open>
                <summary>Third comment options</summary>
                <details-menu role="menu">
                    <clipboard-copy role="menuitem" aria-label="Copy link"
                        data-dd-action-name="comment.copy_link" data-link="#issuecomment-3">Copy link</clipboard-copy>
                </details-menu>
            </details>
            <script>
                document.addEventListener('click', event => {
                    if (event.target.dataset.link) {
                        navigator.clipboard.writeText(new URL(event.target.dataset.link, location.href).href);
                    }
                });
            </script>
        `,
    }));

    const page = await context.newPage();
    await page.goto(prUrl);
    const clipboardText = () => page.evaluate(() => navigator.clipboard.readText());
    const draft = page.getByRole('textbox', { name: 'Draft comment' });
    await draft.press('c');
    await expect(draft).toHaveValue('c');

    const quote = page.getByRole('menu', { name: 'Second comment' }).getByRole('menuitem', { name: /^Quote reply/ });
    await quote.press('c');
    await expect.poll(clipboardText).toBe(`${prUrl}#issuecomment-2`);

    const unrelated = page.getByRole('menu', { name: 'Unrelated menu' }).getByRole('menuitem', { name: 'Copy link' });
    await unrelated.press('c');
    await expect.poll(clipboardText).toBe(`${prUrl}#issuecomment-2`);

    const legacyTrigger = page.getByText('Third comment options');
    await legacyTrigger.press('Shift+C');
    await expect.poll(clipboardText).toBe(`${prUrl}#issuecomment-3`);
});
