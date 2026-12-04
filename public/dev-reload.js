async function run() {
    const extension = await chrome.management.getSelf();
    if (extension.installType !== 'development') {
        document.title = 'CommandCenter reload refused';
        return;
    }

    const params = new URL(location.href).searchParams;
    const buildId = params.get('reload') ?? params.get('verify');
    if (!buildId || !/^[0-9a-f-]{36}$/.test(buildId)) {
        return;
    }

    if (params.has('reload')) {
        // Consume the command before reloading so this URL cannot run it again.
        history.replaceState(null, '', `?verify=${buildId}`);
        document.title = `CommandCenter reloading ${buildId}`;
        chrome.runtime.reload();
        return;
    }

    // This is the browser's loaded manifest, even when a newer file is on disk.
    if (chrome.runtime.getManifest().version_name?.endsWith(` [build ${buildId}]`)) {
        document.title = `CommandCenter ready ${buildId}`;
    }
}

run().catch(() => {
    document.title = 'CommandCenter reload unavailable';
});
