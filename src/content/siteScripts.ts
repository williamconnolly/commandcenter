import { LOCAL_SITE_SCRIPTS } from './local';
import { storage, type VideoSeekRule } from '../storage';
import { Msg, sendMessage } from '../comms/messages';
import { type ContentUrls, CSS_VAR_REDDIT_THUMBNAIL, queryEach, queryEachAnchor, retryAction, triggerRedditThumbnailSize, urlIncludes } from './utils';
import pre = $effect.pre;

import { siteScript, type SiteScript } from './customization';
export { siteScript, type SiteScript } from './customization';

export const SITE_SCRIPTS: SiteScript[] = [];

function addSiteScript(urls: ContentUrls, description: string, setup: () => void) {
    SITE_SCRIPTS.push(siteScript(urls, description, setup));
}

function insertStyle(dedupeId: string, cssText: string) {
    if (document.getElementById(dedupeId)) {
        return;
    }
    const style = document.createElement('style');
    style.id = dedupeId;
    style.textContent = cssText;
    document.head.appendChild(style);
}

addSiteScript('k2s.cc', 'Keep2Share player width', () => {
    insertStyle('commandcenter-k2s-player-width', `
        #root #app #wrapper div:has(> div > div > [data-testid="video-player"]) {
            width: 850px !important;
        }
    `);
});

addSiteScript('instagram.com', 'Instagram URL selection', () => {
    const scriptWindow = window as Window & {
        __COMMANDCENTER_OBSERVER?: MutationObserver;
        __COMMANDCENTER_CLEANUP?: () => void;
        __COMMANDCENTER_DOWNLOADS?: unknown;
    };

    // Clean up previous versions.
    scriptWindow.__COMMANDCENTER_OBSERVER?.disconnect();
    scriptWindow.__COMMANDCENTER_CLEANUP?.();
    document.querySelectorAll('[data-commandcenter-copy]').forEach(el => el.remove());
    delete scriptWindow.__COMMANDCENTER_DOWNLOADS;
    delete scriptWindow.__COMMANDCENTER_OBSERVER;

    const selector = 'a[role=link][tabindex="0"]';
    const selected = new Set<string>();
    const copiedURLs = new Set<string>();
    const checkboxes = new Map<HTMLAnchorElement, HTMLInputElement>();
    const positions = new Map<HTMLAnchorElement, { value: string; priority: string }>();

    const copyButton = document.createElement('button');
    copyButton.type = 'button';
    copyButton.setAttribute('data-commandcenter-copy', '');
    copyButton.style.cssText = `
        position: fixed !important;
        top: 12px !important;
        right: 12px !important;
        z-index: 2147483647 !important;
        padding: 10px 14px !important;
        background: white !important;
        color: black !important;
        border: 1px solid black !important;
        border-radius: 4px !important;
        cursor: pointer !important;
    `;
    document.body.appendChild(copyButton);

    function update() {
        const label = `Copy ${selected.size} URLs.`;
        // Avoid triggering another observer scan when the label is unchanged.
        if (copyButton.textContent !== label) copyButton.textContent = label;
        copyButton.disabled = selected.size === 0;
        for (const [anchor, checkbox] of checkboxes) {
            checkbox.checked = selected.has(anchor.href);
        }
    }

    async function copyURLs() {
        try {
            const urls = [...selected];
            await navigator.clipboard.writeText(urls.join('\n'));
            urls.forEach(url => copiedURLs.add(url));
            for (const [anchor, checkbox] of checkboxes) {
                if (copiedURLs.has(anchor.href)) {
                    checkbox.remove();
                    checkboxes.delete(anchor);
                }
            }
            selected.clear();
            update();
        } catch (error) {
            copyButton.textContent = 'Copy failed. Click to retry.';
            console.error('Clipboard failed:', error);
        }
    }
    copyButton.addEventListener('click', copyURLs);

    function scan() {
        for (const [anchor, checkbox] of checkboxes) {
            if (!anchor.isConnected || !anchor.matches(selector)) {
                checkbox.remove();
                checkboxes.delete(anchor);
            }
        }

        document.querySelectorAll<HTMLAnchorElement>(selector).forEach(anchor => {
            if (checkboxes.has(anchor) || copiedURLs.has(anchor.href)) return;
            if (getComputedStyle(anchor).position === 'static') {
                positions.set(anchor, {
                    value: anchor.style.getPropertyValue('position'),
                    priority: anchor.style.getPropertyPriority('position')
                });
                anchor.style.setProperty('position', 'relative', 'important');
            }

            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.setAttribute('aria-label', 'Select URL to copy');
            checkbox.style.cssText = `
                position: absolute !important;
                right: 6px !important;
                bottom: 6px !important;
                z-index: 2147483647 !important;
                width: 20px !important;
                height: 20px !important;
                margin: 0 !important;
                opacity: 0.6 !important;
                cursor: pointer !important;
                pointer-events: auto !important;
                appearance: auto !important;
            `;
            // Stop the link from opening without preventing checkbox toggling.
            checkbox.addEventListener('click', event => event.stopImmediatePropagation());
            checkbox.addEventListener('keydown', event => event.stopPropagation());
            checkbox.addEventListener('change', () => {
                if (checkbox.checked) selected.add(anchor.href);
                else selected.delete(anchor.href);
                update();
            });
            checkboxes.set(anchor, checkbox);
            anchor.appendChild(checkbox);
        });
        update();
    }

    let frame: number | null = null;
    const observer = new MutationObserver(mutations => {
        // Copy feedback should not immediately reset the button label.
        if (mutations.every(mutation => mutation.target === copyButton)) return;
        if (frame !== null) return;
        frame = requestAnimationFrame(() => {
            frame = null;
            scan();
        });
    });

    scan();
    observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['href', 'role', 'tabindex']
    });

    // Only expose cleanup; selection stays private.
    scriptWindow.__COMMANDCENTER_CLEANUP = () => {
        observer.disconnect();
        if (frame !== null) cancelAnimationFrame(frame);
        copyButton.remove();
        for (const checkbox of checkboxes.values()) checkbox.remove();
        for (const [anchor, { value, priority }] of positions) {
            if (value) anchor.style.setProperty('position', value, priority);
            else anchor.style.removeProperty('position');
        }
        delete scriptWindow.__COMMANDCENTER_CLEANUP;
    };
});

addSiteScript('jira.dev.lithium.com', 'Jira', () => {
    // make the popup dialogs actually use all the screen real estate
    const style = document.createElement('style');
    style.id = 'commandcenter-jira';
    style.textContent = `
        section#create-issue-dialog, section#edit-issue-dialog {
            top: 10px;
            bottom: 10px;
            width: 80%;
        }
        
        .jira-dialog.popup-width-large {
            width: 80% !important;
        }

        .aui-dialog2-content.jira-dialog-core-content {
            max-height: 100%;
        }
        
        .tox .tox-edit-area__iframe[title="Rich Text Area"] {
            /*padding: 0 7px !important;*/
        }
        `;
    document.head.appendChild(style);
});


addSiteScript('ycombinator.com', 'HackerNews', () => {
    queryEachAnchor('td.subtext a:not([class]):not([onclick])', a => a.target = '_blank');
    queryEachAnchor('a.titlelink', a => a.target = '_blank');
});

addSiteScript('reddit.com', 'Reddit', () => {
    queryEachAnchor('a.author', a => {
        if (a.href.match(/\/u(ser)?\/[^\/]+$/g)) {
            a.href = a.href + '/submitted/?sort=top&t=all';
        }
    });
    queryEachAnchor('a.subreddit', a => {
        if (a.href.match(/\/r\/[^\/]+$/g)) {
            a.href = a.href + 'top/?sort=top&t=all';
        }
    });
    queryEach<HTMLImageElement>('a.thumbnail > img', img => {
        img.onclick = e => {
            e.preventDefault();
            e.stopPropagation();
            const parentDiv = img.closest<HTMLDivElement>('div.thing');

            if (parentDiv) {
                parentDiv.querySelector<HTMLAnchorElement>('a.expando-button')?.click();
            }
        };
    });
    queryEach<HTMLImageElement>('div.entry', entry => {
        const title = entry.querySelector<HTMLAnchorElement>('a.title');
        const expandoButton = entry.querySelector<HTMLAnchorElement>('a.expando-button');
        if (!title || !expandoButton) {
            return;
        }
        title.onclick = e => {
            e.preventDefault();
            expandoButton?.click();
        };
    });

    // todo: import .scss file instead of inline string?
    // todo: some keybinding to raise/lower size
    insertStyle('commandcenter-reddit', `
        :root {
            ${CSS_VAR_REDDIT_THUMBNAIL}: 100px;
        }


        .linklisting .link a.thumbnail {
            width: var(${CSS_VAR_REDDIT_THUMBNAIL});
            margin: 0 7px 0 0;
        }

        .linklisting .link a.thumbnail img {
            width: var(${CSS_VAR_REDDIT_THUMBNAIL});
            height: auto;
            max-height: calc(var(${CSS_VAR_REDDIT_THUMBNAIL}) * 1.5);
        }
        `
    );

    document.addEventListener('keydown', function (event) {
        const keyLower = event.key.toLowerCase();
        if (event.ctrlKey && event.shiftKey) {
            if (keyLower === 'b') {
                triggerRedditThumbnailSize(1);
                event.preventDefault();

            } else if (keyLower === 'v') {
                triggerRedditThumbnailSize(-1);
                event.preventDefault();

            }
        }
    });
});


addSiteScript('github.com', 'GitHub', () => {
    function retryStatusActions() {
        retryAction(100, 500, () => {
            let foundOne = false;
            queryEachAnchor('a.status-actions', a => {
                a.href = a.href.replace('/display/redirect', '')
                a.target = '_blank';
                foundOne = true;
            });
            return foundOne;
        });
    }

    retryAction(100, 500, () => {
        let foundOne = false;
        queryEachAnchor('.statuses-toggle-closed', a => {
            a.onclick = retryStatusActions;
        });
        return foundOne;
    });
    retryStatusActions();

    document.addEventListener('keydown', event => {
        if (event.key.toLowerCase() !== 'c' || event.altKey || event.ctrlKey || event.metaKey ||
            event.defaultPrevented || event.isComposing ||
            !/^\/[^/]+\/[^/]+\/pull\/\d+(?:\/|$)/.test(window.location.pathname)) {
            return;
        }

        const target = event.target;
        if (!(target instanceof HTMLElement) || target.isContentEditable ||
            target.closest('input, textarea, select, [role="textbox"], [role="combobox"]')) {
            return;
        }

        const menu = target.closest('[role="menu"]') ??
            target.closest('details[open]')?.querySelector('[role="menu"]');
        if (!menu) {
            return;
        }

        const items = Array.from(menu.querySelectorAll<HTMLElement>('[role="menuitem"]'))
            .filter(item => item.closest('[role="menu"]') === menu && item.getClientRects().length > 0);
        const copyLink = items.find(item => item.matches('[data-dd-action-name="comment.copy_link"]')) ??
            (items.some(item => (item.getAttribute('aria-label') ?? item.textContent.trim()).startsWith('Quote reply'))
                ? items.find(item => (item.getAttribute('aria-label') ?? item.textContent.trim()) === 'Copy link')
                : undefined);
        if (!copyLink || copyLink.matches(':disabled, [aria-disabled="true"]')) {
            return;
        }

        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) {
            copyLink.click();
        }
    }, true);

    // make the PR header's copy button copy a markdown link to the PR instead of the branch name
    // (hold a modifier key to keep GitHub's native copy-branch-name behavior)
    document.addEventListener('click', e => {
        if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) {
            return;
        }
        const prPath = window.location.pathname.match(/^\/[^/]+\/[^/]+\/pull\/\d+/);
        if (!prPath) {
            return;
        }
        const button = (e.target as Element).closest<HTMLButtonElement>('button[data-component="IconButton"]');
        if (!button || !button.querySelector('svg.octicon-copy')) {
            return;
        }
        const labelId = button.getAttribute('aria-labelledby');
        const label = (labelId ? document.getElementById(labelId)?.textContent : button.getAttribute('aria-label')) || '';
        if (!/copy head branch/i.test(label)) {
            return;
        }
        const title = document.title.replace(/^\(\d+\)\s*/, '').match(/^(.*) by [^·]+ · Pull Request #\d+/)?.[1];
        if (!title) {
            return;
        }
        e.preventDefault();
        e.stopPropagation();
        navigator.clipboard.writeText(`[${title}](${window.location.origin}${prPath[0]})`);
    }, true);

    // open notification links in a new tab, keeping the notifications list open
    document.addEventListener('click', e => {
        if (!window.location.pathname.startsWith('/notifications')) {
            return;
        }
        const anchor = (e.target as Element).closest<HTMLAnchorElement>('a.notification-list-item-link');
        if (anchor) {
            anchor.target = '_blank';
        }
    }, true);
});

addSiteScript('meet.google.com', 'Google Meet', () => {
    retryAction(15, 100, () => {
        let didMute = false;
        const muteButtons = document.querySelectorAll<HTMLButtonElement>('[role="button"][data-is-muted="false"]');
        if (muteButtons.length === 2) {
            muteButtons.forEach((muteButton) => muteButton.click());
            didMute = true;
        }
        return didMute;
    });

    const MUTE_SELECTOR = '[role="button"][data-is-muted]'
    const toggleMute = () => document.querySelector<HTMLButtonElement>(MUTE_SELECTOR)?.click();
    const MI_ID = 'commandcenter-muteindicator';
    setInterval(() => {
        if (!document.querySelector('c-wiz')) {
            return;
        }
        let muteIndicator = document.getElementById(MI_ID) as HTMLSpanElement;
        if (!muteIndicator) {
            muteIndicator = document.createElement('span');
            muteIndicator.id = MI_ID;
            muteIndicator.style.cssText = `
                position: absolute;
                border-radius: 26px;
                font-size: 1rem;
                padding: 10px 20px;
                width: 80px;
                text-align: center;
                cursor: pointer;
                top: 90px;
                right: 32px;
                height: 20px;
                z-index: 100000000;
                `;

            muteIndicator.onclick = toggleMute;
            muteIndicator.addEventListener('mouseenter', () => {
                muteIndicator.style.filter = 'brightness(0.8)';
            });

            muteIndicator.addEventListener('mouseleave', () => {
                muteIndicator.style.filter = '';
            });
            document.querySelector('c-wiz')?.appendChild(muteIndicator);
        }
        const isMuted = document.querySelector(MUTE_SELECTOR)?.getAttribute('data-is-muted') === 'true';
        if (isMuted) {
            muteIndicator.textContent = 'Muted';
            muteIndicator.style.backgroundColor = '#dc362e';
            muteIndicator.style.border = '1px solid #dc362e';
            muteIndicator.style.color = 'white';
        } else {
            muteIndicator.textContent = 'Unmuted';
            muteIndicator.style.backgroundColor = 'initial';
            muteIndicator.style.color = 'initial';
            muteIndicator.style.border = '1px solid black';
        }
    }, 200);
});

addSiteScript('awsapps.com', 'AWS SSO', () => {
    retryAction(3, 50, () => {
        const allowButton = document.querySelector<HTMLButtonElement>('button[data-testid="allow-access-button"]');
        if (allowButton) {
            allowButton.click();
            return true;
        }
        return false;
    });

    insertStyle('commandcenter-aws-sso', `
        [data-testid="account-list"] {
            display: flex !important;
            flex-direction: column !important;
        }
        [data-testid="account-list"] > div.commandcenter-favorite-profile {
            order: -1 !important;
        }
    `);

    retryAction(5, 100, () => {
        const accountList = document.querySelector('[data-testid="account-list"]');
        if (accountList) {
            storage.get().then(({ awsProfileNamesCSV }) => {
                const profileNames = awsProfileNamesCSV
                    .split(',')
                    .map(name => name.trim())
                    .filter(name => name.length > 0);

                function markFavorites() {
                    const allButtons = document.querySelectorAll<HTMLButtonElement>(
                        'button[data-testid="account-list-cell"]'
                    );
                    allButtons.forEach(button => {
                        const accountNameSpan = button.querySelector<HTMLSpanElement>('strong span');
                        if (accountNameSpan) {
                            const accountName = accountNameSpan.textContent?.trim() || '';
                            let accountContainer = button.parentElement;
                            while (accountContainer && accountContainer.parentElement !== accountList) {
                                accountContainer = accountContainer.parentElement;
                            }
                            if (accountContainer && accountContainer.parentElement === accountList) {
                                if (profileNames.includes(accountName)) {
                                    accountContainer.classList.add('commandcenter-favorite-profile');
                                } else {
                                    accountContainer.classList.remove('commandcenter-favorite-profile');
                                }
                            }
                        }
                    });
                }

                markFavorites();

                const observer = new MutationObserver(() => {
                    markFavorites();
                });
                observer.observe(accountList, { childList: true, subtree: true });

                retryAction(3, 20, () => {
                    const collapsedButtons = document.querySelectorAll<HTMLButtonElement>(
                        'button[data-testid="account-list-cell"][aria-expanded="false"]'
                    );
                    if (collapsedButtons?.length) {
                        collapsedButtons.forEach(button => {
                            const accountNameSpan = button.querySelector<HTMLSpanElement>('strong span');
                            if (accountNameSpan) {
                                const accountName = accountNameSpan.textContent?.trim() || '';
                                if (profileNames.includes(accountName)) {
                                    button.click();
                                }
                            }
                        });
                        markFavorites();
                        return true;
                    }
                    return false;
                });
            });
            return true;
        }
        return false;
    });
});

addSiteScript('erles', 'erles', () => {
    retryAction(5, 50, () => {
        const modals = document.querySelectorAll<HTMLDivElement>('.ml-image-modal-data');
        if (modals.length) {
            let markedUp = false;
            modals.forEach((modal, i) => {
                const previewButton = modal.querySelector<HTMLSpanElement>('span.mag-icon-wrapper[data-image-view-modal-codename]');
                if (!previewButton) {
                    return;
                }

                const clickables = Array.from(modal.querySelectorAll<HTMLImageElement>('a.img-container, a.img-strip-overlay'));
                if (!clickables) {
                    return;
                }
                clickables.forEach(clickable => {
                    // add on click listener to img
                    clickable.onclick = e => {
                        if (!e.metaKey) {
                            e.preventDefault();
                            previewButton.click();
                        }
                    };
                });
                markedUp = true;
            });
            return markedUp;
        }
        return false;
    });
});

addSiteScript('imagebam', 'ImageBam', () => {
    retryAction(5, 50, () => {
        const continueLink = document.querySelector<HTMLAnchorElement>('#continue a[href]');
        if (continueLink) {
            continueLink.click();
            return true;
        }
        return false;
    });
});

addSiteScript('tineye', 'Tineye', () => {
    retryAction(5, 50, () => {
        const anchors = document.querySelectorAll<HTMLAnchorElement>('a[href][title]');
        if (anchors.length) {
            anchors.forEach(a => a.target = '_blank');
            return true;
        }
        return false;
    });
});

// siteScript('s.cc', 's.cc theatre mode', () => {
//     const startedAt = Date.now();
//     const interval = setInterval(() => {
//         if (Date.now() - startedAt >= 60_000) {
//             clearInterval(interval);
//             return;
//         }

//         const theatreButton = document.querySelector<HTMLElement>('.fluid_button_theatre');
//         if (theatreButton) {
//             theatreButton.click();
//             clearInterval(interval);
//         }
//     }, 50);
// });

export function setupVideoSeekControls(videoSeekRules: VideoSeekRule[]) {
    if (!Array.isArray(videoSeekRules)) {
        console.warn('[CommandCenter:video-seek] ignoring an invalid video seek configuration');
        return;
    }

    const matchedRule = videoSeekRules.find(({ urlPattern }) => urlPattern && urlIncludes(urlPattern));
    if (!matchedRule) {
        return;
    }
    const rule: VideoSeekRule = matchedRule;

    const SEEK_SECONDS = 5;
    const FINE_SEEK_SECONDS = 3;
    const LARGE_SEEK_SECONDS = 10;
    const LOG_PREFIX = `[CommandCenter:video-seek:${rule.urlPattern}]`;
    const pendingSeekTargets = new WeakMap<HTMLVideoElement, number>();
    const trackedVideos = new WeakSet<HTMLVideoElement>();
    console.info(`${LOG_PREFIX} installing ${SEEK_SECONDS}-second keyboard seeking, ${FINE_SEEK_SECONDS} seconds with Shift+A/D, ${LARGE_SEEK_SECONDS} seconds with Ctrl+A/D`);

    function getVideo(): HTMLVideoElement | null {
        const selector = rule.videoSelector.trim();
        if (!selector) {
            return document.querySelector<HTMLVideoElement>('video');
        }

        try {
            return document.querySelector<HTMLVideoElement>(selector);
        } catch (error) {
            console.warn(`${LOG_PREFIX} invalid video selector "${selector}"`, error);
            return null;
        }
    }

    function trackPendingSeek(video: HTMLVideoElement) {
        if (trackedVideos.has(video)) {
            return;
        }

        trackedVideos.add(video);
        video.addEventListener('seeked', () => {
            const targetTime = pendingSeekTargets.get(video);
            if (targetTime === undefined) {
                return;
            }

            if (Math.abs(video.currentTime - targetTime) < 0.1) {
                pendingSeekTargets.delete(video);
                console.debug(`${LOG_PREFIX} reached queued seek target at ${targetTime.toFixed(2)}s`);
                return;
            }

            console.debug(`${LOG_PREFIX} player reached ${video.currentTime.toFixed(2)}s while waiting for ${targetTime.toFixed(2)}s; retrying`);
            video.currentTime = targetTime;
        });
    }

    function seekBy(video: HTMLVideoElement, seconds: number) {
        trackPendingSeek(video);

        const previousTime = pendingSeekTargets.get(video) ?? video.currentTime;
        const requestedTime = previousTime + seconds;
        const nextTime = Number.isFinite(video.duration)
            ? Math.min(Math.max(0, requestedTime), video.duration)
            : Math.max(0, requestedTime);

        pendingSeekTargets.set(video, nextTime);
        video.currentTime = nextTime;
        return { previousTime, nextTime };
    }

    document.addEventListener('keydown', event => {
        const key = event.key.toLowerCase();
        const isLargeSeek = event.ctrlKey && (key === 'a' || key === 'd');
        if (event.metaKey || event.altKey || (event.ctrlKey && !isLargeSeek)) {
            return;
        }

        const seekDirection = key === 'arrowleft' || key === 'a'
            ? -1
            : key === 'arrowright' || key === 'd'
                ? 1
                : 0;
        const isSpacebar = event.code === 'Space';
        const isCloseTab = key === 'x';
        if (!seekDirection && !isSpacebar && !isCloseTab) {
            return;
        }

        const target = event.target;
        if (target instanceof HTMLElement && target.matches('input, select, textarea, [contenteditable="true"]')) {
            console.debug(`${LOG_PREFIX} ignoring ${event.key} while editing text`);
            return;
        }

        if (isCloseTab) {
            event.preventDefault();
            event.stopImmediatePropagation();
            console.info(`${LOG_PREFIX} X: closing current tab`);
            sendMessage(Msg.closeCurrentTab);
            return;
        }

        const video = getVideo();
        if (!video) {
            console.warn(`${LOG_PREFIX} received ${event.key}, but no player video was found`);
            return;
        }

        event.preventDefault();
        event.stopPropagation();

        if (isSpacebar) {
            video.focus();
            console.info(`${LOG_PREFIX} Space: focused video player`);
            return;
        }

        const seekSeconds = isLargeSeek
            ? LARGE_SEEK_SECONDS
            : event.shiftKey && (key === 'a' || key === 'd')
                ? FINE_SEEK_SECONDS
                : SEEK_SECONDS;
        const { previousTime, nextTime } = seekBy(video, seekDirection * seekSeconds);
        console.info(`${LOG_PREFIX} ${event.key}: ${previousTime.toFixed(2)}s -> ${nextTime.toFixed(2)}s (${seekSeconds}s)`);
    }, true);
}

addSiteScript(['sdxdemo.com', 'response.lithium.com', 'app.khoros.com'], 'Care', () => {
    if (urlIncludes('/account/login') && !urlIncludes('manual-c01')) {
        window.location.href = window.location.href.replace('/account/login', '/khoros/login');
        return;
    }

    function makeConversationNumberClickable() {
        const conversationNumber = document.querySelector<HTMLDivElement>('[tooltip="Conversation Number"]');
        if (conversationNumber && conversationNumber.textContent && conversationNumber.textContent.length > 1) {
            const caseId = conversationNumber.textContent.slice(1);
            conversationNumber.onclick = () => {
                window.open(`/api/v2/conversations/displayIds/${caseId}`, '_blank');
            }
        }
    }

    setInterval(() => {
        if (urlIncludes('console/agent')) {
            makeConversationNumberClickable();
        }
    }, 2000)
});

// siteScript(['eurf', 'viper'], 'Eurf/Ergi thumbnail click', () => {
//     function setupThumbnailClicks() {
//         let foundOne = false;
//         queryEach<HTMLAnchorElement>('a[id^="attachment"][target="_blank"]', anchor => {
//             const thumbnail = anchor.querySelector<HTMLImageElement>('img.thumbnail[alt]');
//             if (thumbnail && thumbnail.alt) {
//                 thumbnail.onclick = e => {
//                     e.preventDefault();
//                     e.stopPropagation();
//                     // Open in new tab without focusing (like cmd-shift-click)
//                     window.open(anchor.href, '_blank');
//                 };
//                 foundOne = true;
//             }
//         });
//         return foundOne;
//     }

//     retryAction(5, 100, setupThumbnailClicks);

//     // Also set up a MutationObserver to handle dynamically added elements
//     const observer = new MutationObserver(() => {
//         setupThumbnailClicks();
//     });

//     observer.observe(document.body, {
//         childList: true,
//         subtree: true
//     });
// });

addSiteScript('app.graphite.com', 'Graphite', () => {
    // send PR links to github instead of graphite's own PR page
    const GITHUB_PR_PATH = /^\/github\/pr\/([^/]+)\/([^/]+)\/(\d+)/;
    const toGithub = (e: Event) => {
        const anchor = (e.target as Element).closest<HTMLAnchorElement>('a[href*="/github/pr/"]');
        if (!anchor) {
            return;
        }
        const match = new URL(anchor.href).pathname.match(GITHUB_PR_PATH);
        if (match) {
            anchor.href = `https://github.com/${match[1]}/${match[2]}/pull/${match[3]}`;
            e.stopPropagation();
        }
    };
    document.addEventListener('click', toGithub, true);
    document.addEventListener('auxclick', toGithub, true);
});

addSiteScript('amazon.com', 'Amazon', () => {
    window.addEventListener('commandcenter:focusSearch', () => {
        document.querySelector<HTMLInputElement>('input[role="searchbox"]')?.focus();
    });
});

addSiteScript(['sema4ai-internal-prod.us.auth0.com/u/consent', 'sema4ai-dev.us.auth0.com/u/consent'], 'Auth0 Consent', () => {
    retryAction(10, 200, () => {
        const button = document.querySelector<HTMLButtonElement>('button[name="action"][value="accept"]');
        if (button) {
            button.click();
            return true;
        }
        return false;
    });
});

export function setupSiteScripts() {
    [...SITE_SCRIPTS, ...LOCAL_SITE_SCRIPTS].forEach(script => {
        if (urlIncludes(script.urls)) {
            script.setup();
        }
    });
}
