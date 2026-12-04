import { LOCAL_G_KEY_MAP, LOCAL_KEY_MAP } from './local';
import { Action, Msg, postActionMessage, sendMessage } from '../comms/messages';
import {
    type ContentUrls,
    isFocusedOnInput,
    NEXT_PAGE,
    openVideoSourceUrl,
    PREV_PAGE,
    reloadPage,
    scrollTo,
    triggerPageOffset,
    urlIncludes
} from './utils';

import { makeKeyFunction, type KeyMap, type KeyFunction } from './customization';
import { activeDialog, focusPrimaryAction, rememberForm } from './primaryAction';
import { hintPage } from './pageHints';
export { makeKeyFunction, type KeyMap, type KeyFunction } from './customization';

export const G_KEY_MAP: KeyMap = {
    ...makeKeyFunction('g', 'Scroll to top of page', () => {
        scrollTo('top', 'smooth');
    }),
    ...makeKeyFunction('e', 'Open chrome://extensions page', () => {
        sendMessage(Msg.openExtensions);
    }),
    ...makeKeyFunction('n', 'Go to "Next Page" by incrementing last number in URL', () => {
        triggerPageOffset(NEXT_PAGE);
    }),
    ...makeKeyFunction('h', 'Alias for Go to "Next Page"', () => {
        triggerPageOffset(NEXT_PAGE);
    }),
    ...makeKeyFunction('d', 'Go to "Previous Page" by decrementing last number in URL', () => {
        triggerPageOffset(PREV_PAGE);
    }),
    ...makeKeyFunction('b', 'Alias for Go to "Prev Page"', () => {
        triggerPageOffset(PREV_PAGE);
    }),
    ...makeKeyFunction('v', 'Go to video source url', () => {
        openVideoSourceUrl();
    }),
    ...makeKeyFunction('D', 'Duplicate current tab', () => {
        sendMessage(Msg.duplicateTab);
    }),
    ...makeKeyFunction('r', 'Open CommandCenter overlay on current page', () => {
        postActionMessage(Action.openCommandCenter);
    }),
    ...makeKeyFunction('t', 'Focus the primary action or show action hints', focusPrimaryAction),
    ...makeKeyFunction('0', 'Move current tab all the way to the left', () => {
        sendMessage({ moveTabOffset: '0' });
    }),
    ...makeKeyFunction('$', 'Move current tab all the way to the right', () => {
        sendMessage({ moveTabOffset: '$' });
    }),
    ...LOCAL_G_KEY_MAP,
};

export const KEY_MAP: KeyMap = {
    ...makeKeyFunction(';;', 'Show hints for focusing page controls', () => hintPage('focus', activeDialog())),
    ...makeKeyFunction('f', 'Show hints for following links', () => hintPage('follow', activeDialog())),
    ...makeKeyFunction('F', 'Show hints for opening links in a background tab', () => hintPage('background', activeDialog())),
    ...makeKeyFunction('G', 'Scroll to bottom of page', () => {
        scrollTo('bottom', 'smooth');
    }),
    ...makeKeyFunction('r', 'Reload page', () => {
        reloadPage();
    }),
    ...makeKeyFunction('x', 'Close current tab', () => {
        sendMessage(Msg.closeCurrentTab);
    }),
    ...makeKeyFunction('<', 'Move current tab to left', () => {
        sendMessage({ moveTabOffset: -1 });
    }),
    ...makeKeyFunction('>', 'Move current tab to right', () => {
        sendMessage({ moveTabOffset: 1 });
    }),
    ...LOCAL_KEY_MAP,
};

export function setupVimKeys(gDoubleTime: number, vimKeysBlacklist: string[], scrollSmooth: boolean) {
    if (urlIncludes(vimKeysBlacklist)) {
        return;
    }

    let ANY_FOCUSED = false;
    let LAST_G_TIME = 0;
    let lastSemicolonTime = 0;

    rememberForm(document.activeElement);
    window.addEventListener('focusin', event => {
        ANY_FOCUSED = true;
        LAST_G_TIME = 0;
        lastSemicolonTime = 0;
        rememberForm(event.composedPath()[0]);
    });
    window.addEventListener('focusout', () => ANY_FOCUSED = false);
    window.addEventListener('keypress', event => {
        const target = event.composedPath()[0];
        if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey ||
            (target instanceof HTMLElement && (target.isContentEditable ||
                target.closest('input, textarea, select, [role="textbox"], [role="combobox"]')))) {
            return;
        }

        const key = event.key;
        const now = Date.now();
        const primaryAction = key === 't' && now - LAST_G_TIME <= gDoubleTime;
        const hintAction = key === 'f' || key === 'F' || (key === ';' && now - lastSemicolonTime <= gDoubleTime);
        if (primaryAction || hintAction) {
            if (!event.repeat) {
                LAST_G_TIME = 0;
                lastSemicolonTime = 0;
                const binding = primaryAction ? G_KEY_MAP.t : KEY_MAP[key === ';' ? ';;' : key];
                const [, execute, urls] = binding();
                if (urlIncludes(urls)) {
                    event.preventDefault();
                    event.stopImmediatePropagation();
                    execute();
                }
            }
            return;
        }
        lastSemicolonTime = key === ';' && !event.repeat ? now : 0;

        if (ANY_FOCUSED || isFocusedOnInput()) {
            LAST_G_TIME = key === 'g' && !event.repeat ? now : 0;
            return;
        }

        function withinDoubleTime() {
            return Number(new Date()) - LAST_G_TIME <= gDoubleTime;
        }

        let vimKey = key;
        if (event.shiftKey) {
            vimKey = vimKey.toUpperCase();
        }

        // Special case for g$ also accepting g4
        if (vimKey === '4') {
            vimKey = '$';
        }

        let keyFunction: KeyFunction | null = null;
        if (vimKey === 'g' && !withinDoubleTime()) {
            LAST_G_TIME = Date.now();
        } else if (vimKey in G_KEY_MAP) {
            if (withinDoubleTime()) {
                keyFunction = G_KEY_MAP[vimKey];
                LAST_G_TIME = 0;
            }
        } else if (vimKey in KEY_MAP) {
            keyFunction = KEY_MAP[vimKey];
        }
        if (vimKey !== 'g' || event.repeat) {
            LAST_G_TIME = 0;
        }
        if (!keyFunction) {
            return;
        }
        const [_, execute, urls] = keyFunction();
        if (urlIncludes(urls)) {
            execute();
        }
    });
}
