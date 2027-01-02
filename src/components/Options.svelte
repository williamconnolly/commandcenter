<script lang="ts">
    import { onMount, tick } from 'svelte';
    import { resetStorage, storage, type IStorage } from '../storage';
    import { KEY_MAP, G_KEY_MAP } from '../content/vimKeys';
    import AwsAccounts from './AwsAccounts.svelte';
    import icon from '../assets/icons/icon-48.png';

    const sections = ['General', 'Keyboard', 'Integrations', 'Websites', 'Advanced', 'Shortcuts'];
    const shortcuts = [
        ...Object.entries(KEY_MAP).map(([key, fn]) => ({ key, description: fn()[0] })),
        ...Object.entries(G_KEY_MAP).map(([key, fn]) => ({ key: 'g' + key, description: fn()[0] })),
    ];
    let query = $state('');
    let matches = $derived(shortcuts.filter(({key, description}) =>
        key.includes(query.trim()) || description.toLowerCase().includes(query.trim().toLowerCase())));
    let active = $state('General');
    let prefs = $state<IStorage>();
    let password = $state('');
    let debug = $state(false);
    let loadError = $state(false);
    let dialog: HTMLDialogElement = $state()!;
    let addButton: HTMLButtonElement = $state()!;
    let rules: HTMLDivElement = $state()!;
    let pending = $state(0);
    let failed = $state<string[]>([]);
    let saved = $state(false);

    function trackSection() {
        let current = sections[0];
        for (const section of sections) {
            const node = document.getElementById(section);
            if (node && node.getBoundingClientRect().top <= 105) current = section;
        }
        active = current;
    }

    onMount(async () => {
        try {
            const [settings, localPassword, debugMode] = await Promise.all([
                storage.get(), storage.getKvmPassword(), storage.getDebugMode()
            ]);
            prefs = settings;
            password = localPassword;
            debug = debugMode;
            await tick();
            document.getElementById(location.hash.slice(1))?.scrollIntoView();
            trackSection();
        } catch {
            loadError = true;
        }
    });

    async function save(key: string, write: () => Promise<void>) {
        pending++;
        try {
            await write();
            failed = failed.filter(id => id !== key);
            saved = true;
        } catch {
            if (!failed.includes(key)) failed.push(key);
        } finally {
            pending--;
        }
    }

    function update(key: keyof IStorage) {
        const value = $state.snapshot(prefs![key]);
        void save(key, () => chrome.storage.sync.set({ [key]: value }));
    }

    // Debounce typing, but commit immediately on Enter, blur or navigation.
    function autosave(input: HTMLInputElement, key: keyof IStorage | 'password') {
        let timer: number | undefined;
        function commit() {
            if (timer === undefined) return;
            window.clearTimeout(timer);
            timer = undefined;
            if (!input.checkValidity()) return;
            if (key === 'password') void save('KVM password', () => storage.setKvmPassword(password));
            else update(key);
        }
        function schedule() {
            window.clearTimeout(timer);
            saved = false;
            timer = window.setTimeout(commit, 300);
        }
        function finish() {
            commit();
            input.reportValidity();
        }
        function enter(event: KeyboardEvent) {
            if (event.key === 'Enter' && !event.isComposing) finish();
        }
        input.addEventListener('input', schedule);
        input.addEventListener('change', finish);
        input.addEventListener('keydown', enter);
        window.addEventListener('pagehide', commit);
        return {
            destroy() {
                window.clearTimeout(timer);
                window.removeEventListener('pagehide', commit);
                input.removeEventListener('input', schedule);
                input.removeEventListener('change', finish);
                input.removeEventListener('keydown', enter);
            }
        };
    }

    async function editRules(index?: number) {
        const list = prefs!.videoSeekRules;
        if (index === undefined) list.push({ urlPattern: '', videoSelector: '' });
        else list.splice(index, 1);
        update('videoSeekRules');
        await tick();
        const row = rules.children[index ?? list.length - 1];
        (row?.querySelector('input') ?? addButton).focus();
    }

    async function reset() {
        await save('reset', resetStorage);
        dialog.close();
        if (!failed.includes('reset')) location.reload();
    }
</script>

<svelte:window onscroll={trackSection} onresize={trackSection} />

<div class="layout">
    <aside>
        <div class="brand"><img src={icon} alt="" width="28" height="28" />CommandCenter</div>
        <nav aria-label="Settings">
            {#each sections as section}
                <a href={'#' + section} aria-current={active === section ? 'location' : undefined}>{section}</a>
            {/each}
        </nav>
    </aside>
    <main>
        <header>
            <h1>Settings</h1>
            <small aria-live="polite">{pending ? 'Saving…' : saved && !failed.length ? 'Changes saved' : 'Changes save automatically'}</small>
        </header>
        {#if loadError}
            <p role="alert">Couldn’t load settings. Reload the page to try again.</p>
        {:else if prefs}
            {#if failed.length}
                <p class="error" role="alert">Couldn’t save {failed.join(', ')}. Try editing again.</p>
            {/if}
            <section id="General">
                <h2>General</h2>
                <label>
                    <span>Smooth scrolling<small>Animate page movement when using keyboard shortcuts.</small></span>
                    <input type="checkbox" role="switch" aria-label="Smooth scrolling" bind:checked={prefs.scrollSmooth}
                        onchange={() => update('scrollSmooth')} />
                </label>
                <label>
                    <span>New tab background</span>
                    <span class="color">{prefs.newTabBackgroundColor}
                        <input aria-label="New tab background" type="color" bind:value={prefs.newTabBackgroundColor}
                            onchange={() => update('newTabBackgroundColor')} />
                    </span>
                </label>
            </section>
            <section id="Keyboard">
                <h2>Keyboard</h2>
                <label>
                    <span>Shortcut timeout<small>Time to press the second key after <kbd>g</kbd>.</small></span>
                    <span class="unit"><input aria-label="Shortcut timeout" type="number" required min="100" max="3000"
                        bind:value={prefs.gDoubleTime} use:autosave={'gDoubleTime'} /> ms</span>
                </label>
                <label>
                    <span>Excluded sites<small>Disable Vim shortcuts on these domains. Separate them with commas.</small></span>
                    <input aria-label="Excluded sites" spellcheck="false" pattern="[.a-z0-9,_ \-]*" title="Use lowercase domains separated by commas."
                        bind:value={prefs.vimKeysBlacklistCSV} use:autosave={'vimKeysBlacklistCSV'} />
                </label>
                <a href="#Shortcuts">Browse keyboard shortcuts</a>
            </section>
            <section id="Integrations">
                <h2>Integrations</h2>
                <label>GitHub username
                    <input maxlength="40" spellcheck="false" bind:value={prefs.githubUsername} use:autosave={'githubUsername'} />
                </label>
                <label>
                    <span>KVM password<small>Stored only in this browser.</small></span>
                    <input aria-label="KVM password" autocomplete="off" type="password" bind:value={password}
                        use:autosave={'password'} />
                </label>
                <label>
                    <span>AWS profile names<small>Separate CLI profiles with commas.</small></span>
                    <input aria-label="AWS profile names" spellcheck="false" bind:value={prefs.awsProfileNamesCSV} use:autosave={'awsProfileNamesCSV'} />
                </label>
                <AwsAccounts settings />
            </section>
            <section id="Websites">
                <h2>Websites</h2>
                {#each ['currentRedditThumbnailSize', 'redditThumbnailSizeIncrement'] as key, i}
                    {@const field = key as 'currentRedditThumbnailSize' | 'redditThumbnailSizeIncrement'}
                    {@const title = i ? 'Reddit thumbnail size increment' : 'Reddit thumbnail size'}
                    <label>{title}
                        <span class="unit"><input aria-label={title} type="number" required min={i ? 1 : 30} max={i ? 50 : 250}
                            bind:value={prefs[field]} use:autosave={field} /> px</span>
                    </label>
                {/each}
                <label class="stack">
                    <span>Submit action selector<small>On any page, click the match closest to the vertical center. Leave blank to disable.</small></span>
                    <input aria-label="Submit action selector" spellcheck="false" bind:value={prefs.submitSelector} use:autosave={'submitSelector'} />
                </label>
                <h3>Video seek controls</h3>
                <small>Leave the selector blank to use the first video on the page.</small>
                <div bind:this={rules}>
                    {#each prefs.videoSeekRules as rule, index (rule)}
                        <div class="rule">
                            <input aria-label="Video seek URL pattern" placeholder="URL pattern" bind:value={rule.urlPattern} use:autosave={'videoSeekRules'} />
                            <input aria-label="Video selector" placeholder="Video selector (optional)" bind:value={rule.videoSelector} use:autosave={'videoSeekRules'} />
                            <button onclick={() => editRules(index)}>Remove</button>
                        </div>
                    {/each}
                </div>
                <button bind:this={addButton} onclick={() => editRules()}>Add video site</button>
            </section>
            <section id="Advanced">
                <h2>Advanced</h2>
                <label>
                    <span>Debug mode<small>Log extension activity in the developer console.</small></span>
                    <input role="switch" aria-label="Debug mode" type="checkbox" bind:checked={debug}
                        onchange={() => save('Debug mode', () => storage.setDebugMode(debug))} />
                </label>
                <div class="row">
                    <span>Restore defaults<small>Clears the local KVM password and keeps AWS account mappings.</small></span>
                    <button disabled={pending > 0} onclick={() => dialog.showModal()}>Reset settings</button>
                </div>
                <dialog bind:this={dialog}>
                    <h2>Reset settings?</h2>
                    <p>This restores synced defaults and removes this browser’s KVM password. AWS account labels stay as they are.</p>
                    <button onclick={() => dialog.close()}>Cancel</button>
                    <button class="danger" disabled={pending > 0} onclick={reset}>Reset settings</button>
                </dialog>
            </section>
            <section id="Shortcuts">
                <h2>Shortcuts</h2>
                <input type="search" placeholder="Find a key or action" aria-label="Search shortcuts" bind:value={query} />
                <p>Keys are case-sensitive. Press Escape to dismiss hints.</p>
                {#each matches as shortcut}
                    <div class="shortcut"><kbd>{shortcut.key}</kbd>{shortcut.description}</div>
                {:else}
                    <p>No matching shortcuts. Try another key or action.</p>
                {/each}
            </section>
        {:else}
            <p>Loading settings…</p>
        {/if}
    </main>
</div>

<style lang="scss">@use "./options";</style>
