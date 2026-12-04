import { canFocus, showHints } from './pageHints';

const dialogSelector = 'dialog:modal, [role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]';
const buttons = 'button, input[type="submit" i], input[type="image" i], [role="button"][tabindex]';
const positiveLabel = /^(?:apply|confirm|continue|done|next|ok|okay|pay|publish|save|send|sign in|sign up|submit|update)(?:$|\s)/i;
const negativeLabel = /^(?:back|cancel|close|delete|discard|dismiss|remove|reset)(?:$|\s)/i;

function formOwner(element: Element | null): HTMLFormElement | null {
    if (element instanceof HTMLInputElement || element instanceof HTMLButtonElement ||
        element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement) {
        return element.form;
    }
    return element?.closest('form') ?? null;
}

function label(button: HTMLElement): string {
    const referenceText = button.getAttribute('aria-labelledby')?.trim().split(/\s+/)
        .map(id => document.getElementById(id)?.textContent ?? '').join(' ').trim();
    return (referenceText || button.getAttribute('aria-label') ||
        (button instanceof HTMLInputElement ? button.alt || button.value : button.textContent) ||
        button.title).trim();
}

function isSubmit(button: HTMLElement): boolean {
    return (button instanceof HTMLButtonElement && button.type === 'submit' &&
            (button.getAttribute('type')?.toLowerCase() === 'submit' ||
                !button.matches('[command], [commandfor], [popovertarget]'))) ||
        (button instanceof HTMLInputElement && ['submit', 'image'].includes(button.type));
}

let lastForm: HTMLFormElement | null = null;

export function rememberForm(element: EventTarget | null): void {
    if (element instanceof Element) {
        lastForm = formOwner(element) ?? lastForm;
    }
}

export function activeDialog(): HTMLElement | undefined {
    const dialogs = [...document.querySelectorAll<HTMLElement>(dialogSelector)]
        .filter(dialog => !dialog.closest('[inert], [aria-hidden="true"]') && dialog.checkVisibility({
            visibilityProperty: true, opacityProperty: true,
        }));
    return dialogs.findLast(dialog => dialog.contains(document.activeElement)) ??
        dialogs.findLast(dialog => dialog.matches(':modal')) ?? dialogs.at(-1);
}

export function focusPrimaryAction(): void {
    const dialog = activeDialog();
    const form = formOwner(document.activeElement) ?? lastForm;
    const scopedForm = form?.isConnected && (!dialog || dialog.contains(form)) ? form : null;
    const candidates = [...document.querySelectorAll<HTMLElement>(buttons)]
        .filter(button => (!dialog || dialog.contains(button)) &&
            (!scopedForm || formOwner(button) === scopedForm));
    const available = candidates.filter(button => canFocus(button) && !negativeLabel.test(label(button)));
    const defaultSubmit = scopedForm && candidates.find(isSubmit);
    if (defaultSubmit && available.includes(defaultSubmit)) {
        defaultSubmit.focus();
        return;
    }

    const actions = available.filter(button =>
        (isSubmit(button) && formOwner(button)) || positiveLabel.test(label(button)));
    if (actions.length === 1) {
        actions[0].focus();
    } else if (actions.length > 1) {
        showHints(actions, element => element.focus(), dialog);
    }
}
