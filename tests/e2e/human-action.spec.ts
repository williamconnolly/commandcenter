import { expect } from '@playwright/test';
import { test } from './fixtures';

test('human clicks the Amazon controls in order and ignores unrelated hosts', async ({ context }) => {
    await context.route('**/human-action-test', route => route.fulfill({
        contentType: 'text/html',
        body: `
            <input type="checkbox" id="continueCheck">
            <div id="continueButton"><button type="submit">Continue</button></div>
            <button data-testid="fastDownloadBtn" onclick="this.dataset.clicked = 'true'">Ready</button>
            <script>
                const checkbox = document.querySelector('#continueCheck');
                const submit = document.querySelector('#continueButton button');
                checkbox.addEventListener('click', () => {
                    document.body.dataset.step = 'checked';
                });
                submit.addEventListener('click', () => {
                    document.body.dataset.step = checkbox.checked ? 'submitted' : 'submitted too early';
                });
            </script>
        `,
    }));

    const page = await context.newPage();
    for (const hostname of ['amazon.com', 'www.amazon.com', 'amazon.com.example']) {
        await page.goto(`https://${hostname}/human-action-test`);
        // Wait for the extension's action listeners to finish loading.
        await expect.poll(() => page.evaluate(() => {
            window.dispatchEvent(new CustomEvent('commandcenter:action:submit'));
            return document.querySelector('[data-testid="fastDownloadBtn"]')?.getAttribute('data-clicked');
        })).toBe('true');

        const firstStep = await page.evaluate(() => {
            window.dispatchEvent(new CustomEvent('commandcenter:action:human'));
            return document.body.dataset.step;
        });

        if (hostname === 'amazon.com.example') {
            expect(firstStep).toBeUndefined();
        } else {
            expect(firstStep).toBe('checked');
            await expect(page.locator('body')).toHaveAttribute('data-step', 'submitted');
        }
    }
});
