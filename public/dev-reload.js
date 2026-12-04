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

    // Check the active manifest before asking the newly loaded worker to respond.
    const versionName = chrome.runtime.getManifest().version_name;
    if (!versionName?.endsWith(` [build ${buildId}]`)) {
        return;
    }
    document.title = `CommandCenter checking ${buildId}`;
    const runningVersion = await chrome.runtime.sendMessage({ directive: 'verifyDevelopmentBuild' });
    if (runningVersion === versionName) {
        document.title = `CommandCenter ready ${buildId}`;
    } else {
        document.title = 'CommandCenter reload unavailable';
    }
}

run().catch(() => {
    document.title = 'CommandCenter reload unavailable';
});
