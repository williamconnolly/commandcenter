import { expect } from '@playwright/test';
import { test } from './fixtures';

test('opens Linear issue links with the native protocol instead of navigating to Linear', async ({ context }) => {
    await context.route('https://deeplink-test.example/**', async route => {
        await route.fulfill({
            contentType: 'text/html',
            body: `
                <script>
                    document.addEventListener('click', event => {
                        setTimeout(() => window.linearClickWasPrevented = event.defaultPrevented);
                    }, true);
                </script>
                <a id="linear-link" href="https://linear.app/sema4ai/issue/APEX-137/test#agent-session">Open issue</a>
            `,
        });
    });

    const page = await context.newPage();
    await page.goto('https://deeplink-test.example/');
    await page.locator('#linear-link').click();

    await expect.poll(() => page.evaluate(() => (window as Window & { linearClickWasPrevented?: boolean }).linearClickWasPrevented)).toBe(true);
    await expect(page).toHaveURL('https://deeplink-test.example/');
});
