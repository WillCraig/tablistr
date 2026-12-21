# TabListr — agent notes

TabListr is a browser extension (Safari, Chrome, Firefox) that copies a clean list of every tab in the current browser window. This file records invariants that are not obvious from any single file. User-facing documentation lives in `README.md`; keep the two in sync when behavior changes.

## Layout and sources of truth

- `extension/` is the single shared WebExtension source: `manifest.json` (Safari), `popup/` (HTML/CSS/JS), and `icons/`. Everything browser-specific is generated from it.
- `TabListr/`, `TabListr Extension/`, and `TabListr.xcodeproj/` are the Safari-only macOS container app and extension target. macOS-only APIs (`SFSafariExtensionManager`, `SFSafariApplication`) must stay there.
- `scripts/package-extensions.mjs` generates the Chrome and Firefox packages into `build/extensions/<browser>/` (plus store zips in `build/` with `--zip`). `build/` is gitignored: never edit or commit its contents; edit the generator or the base manifest and regenerate.
- The Xcode project references `extension/manifest.json`, `extension/popup/`, and `extension/icons/` explicitly. Files added elsewhere under `extension/` are not bundled into the Safari app.

## Invariants (enforced by `npm test`)

- Permission surface is exactly `["tabs"]` in every manifest: no host permissions, optional permissions, content scripts, background page/worker, or externally connectable rules. Chrome/Firefox manifests are derived from the base, so this holds by construction — tests in `tests/package.test.mjs` pin it per browser.
- No network use anywhere in the popup: no `fetch`/XHR/WebSocket/beacons, no remote assets, favicons are locally drawn badges. `tests/extension.test.mjs` greps for this.
- `extension/popup/formatters.js` is pure (no DOM, no browser globals) and unit-tested directly. Browser/DOM/clipboard code belongs in `popup.js`.
- `popup.js` must keep working through the dual promise APIs: `globalThis.browser ?? globalThis.chrome`, `await tabs.query({ currentWindow: true })` with no callback. Browser detection there (`detectBrowserKind`, UA-token order Firefox → Edge → Chrome → Safari) exists only to name the right settings screen in error copy; Safari wording must stay identical.
- Format preference uses popup `localStorage` on purpose (no `storage` permission). Migrating to `browser.storage.local` is a product decision, not a refactor to drift into.
- Version is duplicated: bump `version` in both `extension/manifest.json` and `package.json`. Zip filenames derive from the manifest version.
- Firefox placeholder ID: `FIREFOX_ADDON_ID` in `scripts/package-extensions.mjs` (`tablistr-extension@example.com`) must be replaced with an ID on a domain the maintainer controls before any AMO submission. The generated Firefox manifest also carries `strict_min_version: 109.0` and `data_collection_permissions: { required: ["none"] }` — AMO requires the latter for new extensions.

## Commands

```sh
npm test                 # 29 Node tests, zero dependencies (node --test tests/*.test.mjs)
npm run dist:chrome      # build/extensions/chrome/ for Chrome "Load unpacked"
npm run dist:firefox     # build/extensions/firefox/ for Firefox temporary add-on
npm run dist:extensions  # both + zips in build/ (needs the `zip` command on PATH)
./scripts/build-app.sh   # Safari app into build/TabListr.app (macOS, Xcode 27)
./scripts/build-app.sh --install  # installs to /Applications/TabListr.app and opens it
npm run icons            # regenerate PNG icons from assets/*.svg (macOS/AppKit)
```

`build-app.sh` defaults to development team `R956U7L6NL`; override with `DEVELOPMENT_TEAM=...`.

## Verification beyond unit tests

- `npx web-ext lint --source-dir build/extensions/firefox` should report 0 errors. (Linting the Chrome directory with web-ext will complain about the missing gecko ID — that is expected; web-ext applies Firefox rules.)
- Headless Chrome accepts `--load-extension=build/extensions/chrome` but blocks direct navigation to `chrome-extension://…/popup/popup.html` (`ERR_BLOCKED_BY_CLIENT`), so popup behavior still needs a manual click-through in real Chrome/Firefox/Safari. Clipboard fallback (`document.execCommand('copy')`) exists for browsers where `navigator.clipboard.writeText` is unavailable in the popup.

## Docs

- `README.md` is the user manual: keep Safari-specific instructions scoped to Safari sections and everything else browser-generic. Update its test count and command list when those change.
