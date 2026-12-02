import { Action, Msg, postActionMessage, sendMessage } from '../comms/messages';
import { storage } from '../storage';

export async function submitAction(): Promise<void> {
    console.info('[CommandCenter:submit] Starting submit action');
    try {
        const { submitSelector } = await storage.get();
        console.info('[CommandCenter:submit] Loaded selector:', submitSelector);
        if (typeof submitSelector !== 'string' || !submitSelector.trim()) {
            console.info('[CommandCenter:submit] No selector configured; submit is disabled');
            return;
        }

        const matches = document.querySelectorAll(submitSelector);
        console.info('[CommandCenter:submit] Matching elements:', matches.length);
        if (!matches.length) {
            console.info('[CommandCenter:submit] No matching elements; check the saved selector in extension settings');
            return;
        }

        const viewportCenter = window.innerHeight / 2;
        let target = matches[0];
        let closestDistance = Infinity;
        console.info('[CommandCenter:submit] Viewport:', {
            height: window.innerHeight,
            centerY: viewportCenter,
            scrollY: window.scrollY,
        });
        const candidates: Record<string, unknown>[] = [];
        for (const match of matches) {
            const rect = match.getBoundingClientRect();
            const distance = Math.abs(rect.top + rect.height / 2 - viewportCenter);
            candidates.push({
                tag: match.tagName,
                id: match.id,
                text: match.textContent?.trim().slice(0, 100),
                top: rect.top,
                height: rect.height,
                centerY: rect.top + rect.height / 2,
                distance,
                disabled: match.matches(':disabled'),
            });
            if (distance < closestDistance) {
                target = match;
                closestDistance = distance;
            }
        }
        console.table(candidates);
        console.info('[CommandCenter:submit] Clicking selected target:', target, {
            distance: closestDistance,
            disabled: target.matches(':disabled'),
        });
        if (target instanceof HTMLElement) {
            target.click();
        } else {
            target.dispatchEvent(new MouseEvent('click', {
                bubbles: true,
                cancelable: true,
                composed: true,
                view: window,
            }));
        }
        console.info('[CommandCenter:submit] Click dispatched (page handlers may ignore synthetic clicks)');
    } catch (error) {
        console.warn('[CommandCenter:submit] Unable to perform submit action:', error);
    }
}

export function setupActionEvents() {
    const actions: Record<string, () => void> = {
        submit: () => { void submitAction(); },
        closeCurrentTab: () => sendMessage(Msg.closeCurrentTab),
        duplicateTab: () => sendMessage(Msg.duplicateTab),
        openExtensions: () => sendMessage(Msg.openExtensions),
    };

    for (const action of Object.values(Action)) {
        actions[action] = () => postActionMessage(action);
    }

    for (const [name, execute] of Object.entries(actions)) {
        window.addEventListener(`commandcenter:action:${name}`, () => {
            console.info('[CommandCenter:actions] Received event:', name);
            execute();
        });
    }
    console.info('[CommandCenter:actions] Listeners ready:', {
        version: chrome.runtime.getManifest().version,
        actions: Object.keys(actions),
    });
}
