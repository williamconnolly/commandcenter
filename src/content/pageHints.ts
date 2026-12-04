import { sendMessage } from '../comms/messages';
import { hintLabels } from './hintLabels';

const focusable = [
    'a[href]', 'button', 'input:not([type="hidden" i])', 'select', 'textarea', 'summary',
    '[contenteditable]:not([contenteditable="false"])', '[tabindex]',
].join(', ');

export function canFocus(element: HTMLElement): boolean {
    return !element.matches(':disabled') &&
        !element.closest('[inert], [aria-disabled="true"], [aria-hidden="true"]') &&
        element.checkVisibility({ visibilityProperty: true, opacityProperty: true });
}

export function showHints(
    elements: HTMLElement[],
    activate: (element: HTMLElement) => void,
    dialog?: HTMLElement,
): void {
    const targets = elements.flatMap(element => {
        const rect = [...element.getClientRects()].find(rect =>
            rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0 &&
            rect.top < innerHeight && rect.left < innerWidth);
        return rect ? [{ element, rect }] : [];
    });
    if (!targets.length) {
        return;
    }

    const host = document.createElement('div');
    host.popover = 'manual';
    host.setAttribute('data-commandcenter-hints', '');
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'all: initial; position: fixed; inset: 0; pointer-events: none;';
    const shadow = host.attachShadow({ mode: 'closed' });
    const labels = hintLabels(targets.length);
    const hints = targets.map(({ element, rect }, index) => {
        const label = labels[index];
        const badge = document.createElement('span');
        badge.textContent = label;
        badge.style.cssText =
            'position: fixed; padding: 1px 4px; border: 1px solid #352700; border-radius: 3px; ' +
            'background: #ffe066; color: #171200; font: bold 13px/1.3 monospace;';
        badge.style.top = `${Math.max(0, rect.top)}px`;
        badge.style.left = `${Math.max(0, rect.left)}px`;
        shadow.append(badge);
        return { element, label, badge };
    });

    const listeners = new AbortController();
    const options = { capture: true, signal: listeners.signal };
    let prefix = '';

    function close() {
        listeners.abort();
        host.remove();
    }

    window.addEventListener('keydown', event => {
        if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.key === 'Tab') {
            close();
            return;
        }
        if (event.key === 'Shift') {
            return;
        }
        event.preventDefault();
        event.stopImmediatePropagation();
        if (event.key === 'Escape') {
            close();
            return;
        }
        if (event.repeat) {
            return;
        }

        prefix += event.key.toLowerCase();
        const match = hints.find(hint => hint.label === prefix);
        if (match) {
            close();
            if (match.element.isConnected && canFocus(match.element)) {
                activate(match.element);
            }
            return;
        }
        for (const hint of hints) {
            hint.badge.hidden = !hint.label.startsWith(prefix);
        }
        if (hints.every(hint => hint.badge.hidden)) {
            close();
        }
    }, options);

    (dialog ?? document.body).append(host);
    host.showPopover();
    for (const event of ['pointerdown', 'scroll', 'resize', 'blur', 'focusin', 'pagehide']) {
        window.addEventListener(event, close, options);
    }
}

export function hintPage(action: 'focus' | 'follow' | 'background', dialog?: HTMLElement): void {
    const selector = action === 'focus' ? focusable : 'a[href]';
    const elements = [...(dialog ?? document).querySelectorAll<HTMLElement>(selector)]
        .filter(element => canFocus(element) && (action !== 'background' ||
            (element instanceof HTMLAnchorElement && ['http:', 'https:'].includes(element.protocol))));
    showHints(elements, element => {
        if (action === 'focus') {
            element.focus();
        } else if (action === 'background' && element instanceof HTMLAnchorElement) {
            sendMessage({ openBackgroundTabUrl: element.href });
        } else {
            element.click();
        }
    }, dialog);
}
