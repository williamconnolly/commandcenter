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
    const debugMessages: string[] = [];
    page.on('console', message => {
        const prefix = '[CommandCenter:human] ';
        if (message.type() === 'debug' && message.text().startsWith(prefix)) {
            debugMessages.push(message.text().slice(prefix.length));
        }
    });

    for (const hostname of ['amazon.com.example', 'amazon.com', 'www.amazon.com']) {
        await page.goto(`https://${hostname}/human-action-test`);
        // Wait for the extension's action listeners to finish loading.
        await expect.poll(() => page.evaluate(() => {
            window.dispatchEvent(new CustomEvent('commandcenter:action:submit'));
            return document.querySelector('[data-testid="fastDownloadBtn"]')?.getAttribute('data-clicked');
        })).toBe('true');

        debugMessages.length = 0;
        await page.evaluate(() => {
            window.dispatchEvent(new CustomEvent('commandcenter:action:human'));
        });

        if (hostname === 'amazon.com.example') {
            await expect.poll(() => debugMessages).toEqual([
                `Triggered on ${hostname}`,
                'No matching site action',
            ]);
            await expect(page.locator('#continueCheck')).not.toBeChecked();
        } else {
            await expect(page.locator('body')).toHaveAttribute('data-step', 'submitted');
            expect(debugMessages).toEqual([
                `Triggered on ${hostname}`,
                'Matched site action for amazon.com',
                'Clicking the continue checkbox (#continueCheck)',
                expect.stringMatching(/^Waiting \d+ ms/),
                'Clicking the continue submit button',
            ]);
        }
    }

    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
    const options = await context.newPage();
    await options.goto(`chrome-extension://${new URL(worker.url()).host}/src/options/options.html`);
    const debugMode = options.getByRole('switch', { name: 'Debug mode' });
    await expect(debugMode).toBeChecked();
    await debugMode.click();
    await expect.poll(() => options.evaluate(async () => {
        const { debugMode } = await chrome.storage.sync.get('debugMode');
        return debugMode;
    })).toBe(false);
    await options.reload();
    await expect(debugMode).toHaveAttribute('aria-checked', 'false');

    debugMessages.length = 0;
    await page.evaluate(() => {
        const checkbox = document.querySelector<HTMLInputElement>('#continueCheck')!;
        checkbox.checked = false;
        delete document.body.dataset.step;
        window.dispatchEvent(new CustomEvent('commandcenter:action:human'));
    });
    await expect(page.locator('body')).toHaveAttribute('data-step', 'submitted');
    expect(debugMessages).toEqual([]);
});
