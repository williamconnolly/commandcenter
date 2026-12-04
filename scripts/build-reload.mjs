import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const buildId = randomUUID();

execFileSync('pnpm', ['run', 'build'], {
    cwd: root,
    env: { ...process.env, COMMANDCENTER_RELOAD_BUILD_ID: buildId },
    stdio: 'inherit',
});

try {
    const dist = realpathSync(join(root, 'dist'));
    const manifest = JSON.parse(readFileSync(join(dist, 'manifest.json'), 'utf8'));
    if (!manifest.version_name?.endsWith(` [build ${buildId}]`)) {
        throw new Error('The built manifest is missing its reload verification ID.');
    }

    // Chromium derives the ID of an unpacked extension from its path.
    const extensionId = createHash('sha256').update(dist).digest('hex').slice(0, 32)
        .replace(/[0-9a-f]/g, digit => String.fromCharCode(97 + Number.parseInt(digit, 16)));
    execFileSync('osascript', [join(root, 'scripts/reload-extension.scpt'), extensionId, buildId], {
        stdio: 'inherit',
    });
} catch (error) {
    if (!error.status) {
        console.error(error.message);
    }
    console.error('Manual fallback: run pnpm run reload, click Reload on the unpacked CommandCenter card, then refresh your tab.');
    process.exitCode = 1;
}
