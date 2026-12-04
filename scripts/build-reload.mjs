import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const buildId = randomUUID();

function publishDirectory(source, destination, entries = readdirSync(source, { withFileTypes: true })) {
    mkdirSync(destination, { recursive: true });
    for (const entry of entries) {
        const from = join(source, entry.name);
        const to = join(destination, entry.name);
        if (entry.isDirectory()) {
            publishDirectory(from, to);
        } else {
            renameSync(from, to);
        }
    }
}

try {
    const output = join(root, 'dist');
    mkdirSync(output, { recursive: true });
    const dist = realpathSync(output);
    const staging = mkdtempSync(join(dist, '.reload-'));
    try {
        execFileSync('pnpm', ['run', 'build', '--outDir', staging], {
            cwd: root,
            env: { ...process.env, COMMANDCENTER_RELOAD_BUILD_ID: buildId },
            stdio: 'inherit',
        });
        const manifestPath = join(staging, 'manifest.json');
        const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
        if (!manifest.version_name?.endsWith(` [build ${buildId}]`)) {
            throw new Error('The built manifest is missing its reload verification ID.');
        }

        // Keep old chunks available for the running extension while publishing the new build.
        publishDirectory(join(staging, 'assets'), join(dist, 'assets'));
        const remaining = readdirSync(staging, { withFileTypes: true })
            .filter(entry => entry.name !== 'assets' && entry.name !== 'manifest.json');
        publishDirectory(staging, dist, remaining);
        renameSync(manifestPath, join(dist, 'manifest.json'));
    } finally {
        rmSync(staging, { recursive: true, force: true });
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
