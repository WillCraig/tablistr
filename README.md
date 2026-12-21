<p align="center">
  <img src="assets/icon.svg" width="96" height="96" alt="TabListr icon">
</p>

<h1 align="center">TabListr</h1>

<p align="center">
  <strong>Copy every tab in your window, in one click.</strong>
</p>

<p align="center">
  <a href="https://github.com/WillCraig/tablistr/releases/latest"><img src="https://img.shields.io/github/v/release/WillCraig/tablistr" alt="Latest release"></a>
  <img src="https://img.shields.io/badge/browsers-Safari%20%C2%B7%20Chrome%20%C2%B7%20Firefox-0284c7" alt="Safari, Chrome, and Firefox">
  <img src="https://img.shields.io/badge/Manifest%20V3-555555" alt="Manifest V3">
  <a href="LICENSE"><img src="https://img.shields.io/github/license/WillCraig/tablistr" alt="MIT license"></a>
</p>

A browser extension for Safari, Chrome, and Firefox that copies a clean list of every tab open in your current window. Click the toolbar button, pick a format, and paste the whole list anywhere. Safari uses the small macOS app below; Chrome and Firefox load the same extension source directly.

![TabListr popup showing ten open tabs](docs/popup.png)

> **Get a prebuilt package:** Chrome and Firefox zips are attached to each [GitHub release](https://github.com/WillCraig/tablistr/releases/latest). Safari needs the macOS app built from source below.

**Contents:** [What it does](#what-it-does) · [Install](#install) · [Privacy and permissions](#privacy-and-permissions) · [Development](#development) · [Limitations](#limitations) · [Contributing](#contributing) · [License](#license)

## What it does

- Lists every tab in the current window, in tab order.
- **Copy all** as plain URLs (one per line), Titles + URLs (`Title — URL`), or Markdown (`- [Title](URL)`).
- Copies a single tab's URL from its row.
- Remembers the selected format for next time.
- Handles pinned tabs, tab groups, duplicate URLs, and internal pages such as `about:blank`.
- Supports light and dark mode, keyboard navigation, and screen readers.
- Draws local letter badges instead of fetching favicons, so no network requests are made.

## Install

### Build and install from source (Safari)

Requirements:

- macOS 14 or later
- Xcode 27.3 or later (the project uses Xcode 27's project format)
- An Apple Development signing identity in Xcode

From the repository root:

```sh
./scripts/build-app.sh --install
```

This builds the Release app, installs it as `/Applications/TabListr.app`, and opens it. To build without installing, run `./scripts/build-app.sh`; the app lands in `build/TabListr.app`.

The script defaults to the `R956U7L6NL` development team. To sign with your own team:

```sh
DEVELOPMENT_TEAM=YOURTEAMID ./scripts/build-app.sh --install
```

You can also open `TabListr.xcodeproj` in Xcode, choose your team under **Signing & Capabilities**, and run the **TabListr** scheme.

### Turn it on in Safari

1. Launch **TabListr** from `/Applications`.
2. Click **Open Safari Settings** and turn on **TabListr** under Extensions. If Safari has not indexed the newly installed app yet, the app opens Safari instead: choose **Safari › Settings… (⌘,) › Extensions** and turn on TabListr. If TabListr isn't listed there yet, quit and reopen Safari once, then check again.
3. Approve Safari's prompt to let TabListr read tabs, if one appears.
4. If the TabListr button is not visible in Safari's toolbar, right-click the toolbar, choose **Customize Toolbar…**, and add TabListr (or use Safari's Extensions menu).
5. Return to the TabListr app to confirm it says **TabListr is on in Safari**.

Safari only discovers extensions from apps in `/Applications` reliably, so keep the app there. The app's status card refreshes automatically whenever you switch back to it.

### Install in Chrome or Firefox

Build loadable packages from the shared extension source. Outputs land in `build/` (gitignored):

```sh
npm run dist:chrome      # build/extensions/chrome/
npm run dist:firefox     # build/extensions/firefox/
npm run dist:extensions  # both, plus build/tablistr-<browser>-v1.0.0.zip
```

In **Chrome**: open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked**, and select `build/extensions/chrome`. Approve the prompt to read tabs, then pin TabListr to the toolbar.

In **Firefox**: open `about:debugging`, choose **This Firefox**, then **Load Temporary Add-on…** and select `build/extensions/firefox/manifest.json`. Temporary add-ons are removed when Firefox restarts; a signed AMO build is needed for a permanent install.

For store distribution, upload the zipped package to the Chrome Web Store or Firefox AMO respectively. The Firefox add-on ID in `scripts/package-extensions.mjs` is a placeholder — replace it with an ID based on a domain you control before submitting to AMO.

### Use it

1. Open the tabs you want in one browser window.
2. Click the **TabListr** button in your browser's toolbar.
3. Pick a format:

   | Format | Copied output |
   | --- | --- |
   | **URLs** (default) | `https://github.com/WillCraig/tablistr`<br>`https://news.ycombinator.com/` |
   | **Titles + URLs** | `GitHub — https://github.com/WillCraig/tablistr` |
   | **Markdown** | `- [GitHub](https://github.com/WillCraig/tablistr)` |

4. Click **Copy 10 URLs** (or **Copy 10 tabs** for the other formats). The button briefly changes to **Copied…**.
5. Paste anywhere. The tab list is plain text, one tab per line, in the same order as the tabs in the window.

Use the copy icon on any row to copy just that tab's URL.

## Privacy and permissions

TabListr is built to work entirely locally, with no server involved:

- **One permission: `tabs`.** It is required to read each open tab's title, URL, and index in the current window.
- **No host permissions, content scripts, background page, or native messaging.** TabListr cannot read or change web pages.
- **No network access.** The popup makes no network requests, loads no remote assets, and fetches no favicons. The container app's sandbox has no outgoing-network entitlement.
- **No accounts, analytics, or telemetry.**
- **Local storage only.** The only thing saved is your chosen copy format, kept in the popup's local storage. Tab URLs stay in memory until the popup closes, apart from the list you explicitly copy to the clipboard.

The full extension permission surface is declared in [`extension/manifest.json`](extension/manifest.json) for Safari; the Chrome and Firefox manifests generated by `scripts/package-extensions.mjs` declare the same `tabs`-only surface. Tests enforce that it stays that way for every browser.

## Development

```text
TabListr.xcodeproj/      Xcode project (Xcode 27 format)
TabListr/                macOS container app (SwiftUI onboarding)
TabListr Extension/      Safari Web Extension target files
extension/               Web extension source copied into the extension target
  manifest.json
  popup/
    popup.html
    popup.css
    popup.js             UI state, clipboard, browser.tabs integration
    formatters.js        Pure ordering and formatting helpers
  icons/                 Generated PNG icons
assets/                  Source SVGs for the app and toolbar icons
scripts/                 build-app.sh, generate-icons.swift, package-extensions.mjs (Chrome/Firefox packages)
tests/                   Node tests: formatters, manifest, privacy invariants, packaging
```

Useful commands:

```sh
npm test                 # 29 Node tests (no dependencies required)
npm run dist:chrome      # Build build/extensions/chrome for Chrome unpacked loading
npm run dist:firefox     # Build build/extensions/firefox for Firefox temporary add-on
npm run dist:extensions  # Chrome + Firefox packages, plus store zips in build/
npm run icons            # Regenerate PNG icons from assets/*.svg (macOS/AppKit)
./scripts/build-app.sh   # Build build/TabListr.app
./scripts/build-app.sh --install
```

How the popup works:

1. On open, `popup.js` calls `browser.tabs.query({ currentWindow: true })`.
2. `normalizeTabs()` sorts tabs by their `index`, cleans titles, and falls back to `pendingUrl` or the title when needed.
3. `formatTabs()` builds the newline-separated output for the selected format.
4. Clicking **Copy** writes that text with `navigator.clipboard.writeText()`, falling back to `document.execCommand('copy')` if needed.
5. Row badges use a local monogram and hue derived from the hostname, so the popup never contacts a site for a favicon.

The `TabListr` macOS app is a small SwiftUI onboarding window. It uses `SFSafariExtensionManager` to show whether Safari has the extension turned on and `SFSafariApplication` to open Safari Settings. If Safari has not discovered the extension yet, it opens Safari and explains how to enable TabListr in Safari's Extensions settings.

## Limitations

- Copies tabs from the **current browser window** only; other browser windows are not included.
- Every tab in that window is included: pinned tabs, grouped tabs, internal pages such as `about:blank`, and duplicates.
- The list is a snapshot taken when the popup opens. Reopen the popup to refresh it.
- Safari is a trademark of Apple Inc. This project is not affiliated with Apple.

## Contributing

Contributions are welcome — bug reports and feature ideas via [issues](https://github.com/WillCraig/tablistr/issues), code via pull requests.

```sh
npm test                 # Node test suite (no dependencies; must stay green)
npm run dist:chrome      # build the Chrome package into build/extensions/chrome/
./scripts/build-app.sh   # build the Safari app into build/TabListr.app (macOS)
```

A few ground rules keep TabListr tiny and private: the permission surface stays `tabs`-only, the popup makes no network requests, and Chrome/Firefox packages are generated from the shared `extension/` source rather than forked. For larger changes, please open an issue first so we can agree on the approach. Contributors working with an agent should read [`AGENTS.md`](AGENTS.md).

## License

MIT — see [`LICENSE`](LICENSE). Use it, fork it, embed it; no warranty, as usual.
