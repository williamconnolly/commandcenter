# CommandCenter

> Fuzzy search through bookmarks, commands and tabs. Accessible via New Tab or on any page with configured keybindings

## Todo
- [ ] Make `browser_action_submit` viewport- and scroll-aware: when multiple elements match the configured selector, choose the one closest to the viewport's vertical center at the current scroll position
- [ ] Load inline styles from disk checkout instead of compiled into extension
- [ ] Quick links popup with keyboard chords
- [ ] Don't allow mouseover list items until mouse has moved X pixels
  - [x] Fixed partially with mouseenter
- [ ] Favicon cache and overrides so it doesn't spam with failed network requests off VPN
- [ ] Set up opinionated auto linting
- [ ] Track frequency of the Bookmarks and weight recently used ones to the top
- [ ] Add option to Blacklist Current Domain like uBlock does
- [ ] Actually use settings.scrollSmooth
- [ ] Document code files for adding siteScripts and vimKeys
- [ ] GitHub Actions
    - [ ] Action to deploy build to Chrome Web Store
- [ ] **Low priority** — Explore editable, site-scoped JavaScript in CommandCenter settings using
  [`chrome.userScripts`](https://developer.chrome.com/docs/extensions/reference/api/userScripts).
  This could replace the edit-and-rebuild loop for personal snippets in `LOCAL_SITE_SCRIPTS`.
  It requires site access and Brave’s **Allow User Scripts** opt-in.
  Built-in scripts can keep using CommandCenter storage and messaging as bundled code.
  User scripts that need those features would need an explicit bridge.
  For runtime URL matching or toggles on bundled scripts, consider
  [`chrome.scripting.registerContentScripts()`](https://developer.chrome.com/docs/extensions/reference/api/scripting#method-registerContentScripts).
- [x] Handle hover mode better - it's hard to tell difference of selectedIndex and hover
- [x] Use Switch.svelte from other extension

## Development

```bash
# install dependencies
pnpm install --frozen-lockfile

# build files to `/dist` directory
pnpm run start
```

## Build

```bash
# build files to `/dist` directory
$ pnpm run build
```

On macOS, `pnpm run build:reload` builds `dist`, reloads that unpacked
extension in the front Brave window's profile, and refreshes the tab you were
on after verifying the new background worker responds. Rebuilds leave old assets
in place for open tabs. A regular `pnpm run build` clears those files.
The reload command uses macOS Automation permission for Brave.
If the helper isn't available yet or a build fails to load, run `pnpm run reload`
to open Brave's Extensions page and click **Reload** on the unpacked CommandCenter
card. Then refresh the page you were testing.

## End-to-end tests

Build with `pnpm run build`, then run `pnpm run test:e2e`. On your machine,
the suite launches Brave headlessly with a temporary profile. Set
`BRAVE_EXECUTABLE_PATH` if Brave is installed outside the standard macOS or
Linux location. CI selects Playwright-managed Chromium with
`PLAYWRIGHT_BROWSER=chromium`.

## Load unpacked extensions

1. Open the Extension Management page by navigating to `chrome://extensions`.
2. Enable Developer Mode by clicking the toggle switch next to `Developer mode`.
3. Click the `Load Unpacked` button and select the `/dist` directory.

<img width="1024" alt="LoadUnpackedExtension" src="https://github.com/williamconnolly/commandcenter/assets/30242826/0cdc81dc-375d-4596-9026-eca11a274de1">


## AWS account hover labels

In the extension popup or options, use **AWS account mappings** to paste AWS CLI
config text with SSO profiles, or a JSON array like:

```json
[{"id":"123456789012","name":"Example dev","profiles":["example-dev"]}]
```

Save replaces the mapping; `[]` clears it. Config import extracts only
`sso_account_id` and profile names, combining profiles that share an account.
Names initially come from the first profile and can be edited in JSON. Mapping
data stays in this browser's local storage and does not sync across devices.

On HTTPS pages, pause the pointer over a known 12-digit ID (including within an
ARN) for 300 ms. Unknown IDs stay untouched. Refresh existing tabs after updating
the extension. The feature can be disabled in its settings.

Lookup checks only the text under the pointer, with a bounded 25-character slice
and an in-memory map. There is no page scan, mutation observer, polling, network
lookup, or rewriting of page text. Dynamically loaded text works automatically.
Browser text hit-testing and tooltip positioning still perform layout work on
hover. Editable fields, frames, shadow DOM, canvas, and IDs split across text
nodes are not supported. IDs have no persistent highlight.
## Trigger actions from macOS

With CommandCenter loaded on the active HTTPS page in Ardia, run:

```bash
./scripts/trigger-action.scpt closeCurrentTab
./scripts/trigger-action.scpt submit
./scripts/trigger-action.scpt human
# Or: osascript scripts/trigger-action.scpt closeCurrentTab
```

Enable Ardia's **View > Developer > Allow JavaScript from Apple Events**.
Sites that block JavaScript evaluation through their Content Security Policy can prevent Ardia from running these scripts.
The wrapper dispatches `commandcenter:action:<actionName>` on the active tab.
Supported actions: `submit`, `human`, `closeCurrentTab`, `duplicateTab`, `openExtensions`,
`openCommandCenter`, `openTabCenter`, `openQuickLinks`, and `close` (close the overlay).
On `amazon.com` and its subdomains, `human` clicks the continue checkbox and
then clicks the submit button after a random delay of 200–376 ms.
Debug mode is on by default in extension settings. Look for `[CommandCenter:human]`
at the Info level in the webpage's developer console. Enable **Preserve log** to
keep the messages visible if the form navigates to a new page.
Reload the extension and webpage after rebuilding to register the action listeners.
