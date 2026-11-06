import { setupAwsAccountLabels } from './awsAccounts';
import { storage } from '../storage';
import { submitAction } from './actions';
import { setupSiteScripts, setupVideoSeekControls } from './siteScripts';
import { NEXT_PAGE, PREV_PAGE, triggerPageOffset } from './utils';
import { setupVimKeys } from './vimKeys';

setupSiteScripts();

window.addEventListener('commandcenter:action:submit', () => {
    void submitAction();
});

// Expose page offset functionality to external scripts via custom events
window.addEventListener('commandcenter:triggerPageOffset:next', () => {
    triggerPageOffset(NEXT_PAGE);
});

window.addEventListener('commandcenter:triggerPageOffset:prev', () => {
    triggerPageOffset(PREV_PAGE);
});

storage.get().then(({ gDoubleTime, vimKeysBlacklistCSV, scrollSmooth, videoSeekRules }) => {
    let vimKeysBlacklist: string[] = [];
    try {
        vimKeysBlacklist = vimKeysBlacklistCSV?.split(',') || [];
        vimKeysBlacklist = vimKeysBlacklist.map(bl => bl.trim()).filter(bl => bl?.length > 0);
    } finally {
        setupVideoSeekControls(videoSeekRules);
        setupVimKeys(gDoubleTime || 350, vimKeysBlacklist || [], scrollSmooth);
    }
});

setupAwsAccountLabels();
