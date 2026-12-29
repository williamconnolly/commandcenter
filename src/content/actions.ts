import { Action, Msg, postActionMessage, sendMessage } from '../comms/messages';
import { storage } from '../storage';

const humanActions = [
    {
        hostname: 'amazon.com',
        run(log: (message: string) => void) {
            const checkbox = document.querySelector<HTMLElement>('#continueCheck');
            if (!checkbox) {
                log('Continue checkbox (#continueCheck) was not found');
                return;
            }

            log('Clicking the continue checkbox (#continueCheck)');
            checkbox.click();
            const delayMs = 200 + Math.floor(Math.random() * 177);
            log(`Waiting ${delayMs} ms before looking for the submit button`);
            window.setTimeout(() => {
                const submit = document.querySelector<HTMLElement>('#continueButton [type="submit"]');
                if (!submit) {
                    log('Continue submit button was not found');
                    return;
                }

                log('Clicking the continue submit button');
                submit.click();
            }, delayMs);
        },
    },
];

async function humanAction(): Promise<void> {
    const debugMode = await storage.getDebugMode().catch(() => true);
    const log = (message: string) => {
        if (debugMode) {
            console.debug(`[CommandCenter:human] ${message}`);
        }
    };
    const { hostname } = window.location;
    log(`Triggered on ${hostname}`);
    const action = humanActions.find(action =>
        hostname === action.hostname || hostname.endsWith(`.${action.hostname}`)
    );
    if (!action) {
        log('No matching site action');
        return;
    }

    log(`Matched site action for ${action.hostname}`);
    action.run(log);
}

export async function submitAction(): Promise<void> {
    try {
        const { submitSelector } = await storage.get();
        if (typeof submitSelector !== 'string' || !submitSelector.trim()) {
            return;
        }

        const matches = document.querySelectorAll(submitSelector);
        if (!matches.length) {
            return;
        }

        const viewportCenter = window.innerHeight / 2;
        let target = matches[0];
        let closestDistance = Infinity;
        for (const match of matches) {
            const rect = match.getBoundingClientRect();
            const distance = Math.abs(rect.top + rect.height / 2 - viewportCenter);
            if (distance < closestDistance) {
                target = match;
                closestDistance = distance;
            }
        }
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
    } catch (error) {
        console.warn('[CommandCenter:submit] Unable to perform submit action:', error);
    }
}

export function setupActionEvents() {
    const actions: Record<string, () => void> = {
        submit: () => { void submitAction(); },
        human: () => { void humanAction(); },
        closeCurrentTab: () => sendMessage(Msg.closeCurrentTab),
        duplicateTab: () => sendMessage(Msg.duplicateTab),
        openExtensions: () => sendMessage(Msg.openExtensions),
    };

    for (const action of Object.values(Action)) {
        actions[action] = () => postActionMessage(action);
    }

    for (const [name, execute] of Object.entries(actions)) {
        window.addEventListener(`commandcenter:action:${name}`, execute);
    }
}
