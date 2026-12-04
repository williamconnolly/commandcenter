import { chromium, test as base } from '@playwright/test';
import { access, mkdtemp, rm } from 'node:fs/promises';
import { constants } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const extensionPath = path.resolve('dist');

async function browserOptions() {
    if (process.env.PLAYWRIGHT_BROWSER === 'chromium') {
        return { channel: 'chromium' };
    }

    const defaultBravePath = process.platform === 'darwin'
        ? '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'
        : '/usr/bin/brave-browser';
    const executablePath = process.env.BRAVE_EXECUTABLE_PATH || defaultBravePath;

    try {
        await access(executablePath, constants.X_OK);
    } catch {
        throw new Error(`Brave is not executable at "${executablePath}". Set BRAVE_EXECUTABLE_PATH to your Brave executable.`);
    }

    return { executablePath };
}

export const test = base.extend({
    context: async ({}, use) => {
        const options = await browserOptions();
        const userDataDir = await mkdtemp(path.join(tmpdir(), 'commandcenter-'));
        try {
            const context = await chromium.launchPersistentContext(userDataDir, {
                ...options,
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
            }
        } finally {
            await rm(userDataDir, { recursive: true, force: true });
        }
    },
});
