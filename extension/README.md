# on369 browser extension

One codebase, built into a package for Chrome / Edge / Brave and other Chromium browsers and one for Firefox, from a single
Manifest V3 manifest. There are **two modes**:

| | **Online** (default) | **Bundled** (`--bundled`) |
|---|---|---|
| New tab | Your browser's own new tab, untouched | Shows on369 |
| Where your icons live | On the website (https://on369.top) | Inside the extension (separate from the website) |
| Toolbar button | "Add this page" and "Open on369" | "Add this page" form |
| Right-click menu | "Add this page / link to on369" | Same |
| Permissions | `activeTab`, `contextMenus`, `storage`, optional `tabs`, and a content script on the on369 website only | `activeTab`, `contextMenus`, `storage`, optional site access |
| Package size | about 27 KB | about 1.7 MB (the whole app is inside) |
| Works offline | Only the menu/popup; the site needs internet | Yes |

**Online mode is the one to publish.** Both modes come from the same source; the website is only changed by the small
"Browser extension" row in Settings (see "Linking to the stores from the web app").

## What online mode does
- **Toolbar button** -> popup with **Add this page** (opens on369 with its Add bookmark form filled in: you press Save there) and **Open on369**.
- **Right-click menu**: "Add this page to on369" and "Add this link to on369" do the same for the page or the link.
- **Tab groups:** the popup's **Save open tabs as a group...** lists this window's web tabs (all ticked), you name the group, and on369 opens its "New tab group" window with the sites filled in. Press Save there and the group becomes one icon (with a site count) on your webtop. Clicking that icon opens every site at once, in the current window. Without the extension, on369 shows the sites in a small window with an **Open all** button (browsers may block all but the first tab), and "New tab group..." in the webtop's right-click menu lets you type or paste the sites yourself.
- Nothing is stored by the extension, and it never changes your new tab. It uses the website's own
  `https://on369.top/?url=...&title=...` feature (built into the site), so the bookmark is saved by the website, in the website's storage.
- To use another address (for example a test copy), build with `ON369_SITE=https://your.address node extension/build.js`.

## What bundled mode does (version 1 as first built)
- **New tab** shows on369 (`chrome_url_overrides.newtab`), from files bundled in the extension.
- Toolbar popup and right-click menu put the link in a small inbox (`on369.inbox`) in extension storage; on369 files it as a bookmark right away (or on the next new tab; it waits if a private webtop is locked; a lock stops two open tabs from losing a link).
- Optional site access (nothing is asked at install): real HTTP status codes in the Link checker, and direct feed fetching for Headlines.
- Cloud backup sign-in is switched off inside the extension, with a message.
- Data is separate from the website: move it with Backup -> Export on one side and Import on the other.

## Build
Needs Node 18+ and nothing else (no `npm install`).

```
node extension/build.js                    # online mode, Chrome and Firefox packages
node extension/build.js chrome             # only Chrome / Edge / Brave / other Chromium browsers
node extension/build.js firefox            # only Firefox
node extension/build.js --bundled          # bundled mode instead (add chrome or firefox to pick one)
```
Output: `extension/dist/chrome/` and `extension/dist/firefox/` (online), `extension/dist/bundled-chrome/` and
`extension/dist/bundled-firefox/` (bundled): folders to load unpacked; and matching zips `on369-chrome.zip`, `on369-firefox.zip`,
`on369-bundled-chrome.zip`, `on369-bundled-firefox.zip` to upload to the stores. `dist/` is git-ignored.

Before submitting to Firefox, change `FIREFOX_ID` at the top of `build.js` to an id you own (an email-style id such as
`on369@yourdomain.example`). The id must never change after the first release.

## Load unpacked
- **Chrome**: `chrome://extensions` -> turn on Developer mode -> Load unpacked -> choose `extension/dist/chrome`. If an older build is installed, remove it first (or press its reload button after rebuilding).
- **Edge**: `edge://extensions` -> Developer mode -> Load unpacked -> choose `extension/dist/chrome` (same package).
- **Firefox**: `about:debugging#/runtime/this-firefox` -> Load Temporary Add-on -> choose `extension/dist/firefox/manifest.json`.
  (Temporary add-ons are removed when Firefox closes; use a signed build for everyday use.)

In bundled mode the browser may tell you an extension changed your new tab page (not observed in the test browser).

## Firefox: things to verify before you submit (not checked here)
The Firefox manifest uses `background.scripts`, `browser_specific_settings.gecko` (id, `strict_min_version` 128, `data_collection_permissions: none`) and lists the optional sites under `optional_permissions`. These follow Mozilla's documented shape as far as I know, but Firefox was not run. Run `npx web-ext lint -s extension/dist/firefox` and load it once, and adjust `strict_min_version` / the data-collection key if the linter objects.

## Permissions: online mode
| Permission | Why |
|---|---|
| `activeTab` | The popup reads the title and address of the page you are on, only after you click the button. |
| `contextMenus` | The right-click entries "Add this page / link to on369". |
| `storage` | Holds a tab group for a few seconds while on369 opens, then deletes it. Nothing else is kept. |
| optional `tabs` | **Not granted at install.** Asked only when you press "Save open tabs as a group", because the browser won't tell an extension the titles and addresses of your other tabs without it. Its install-style wording is "Read your browsing history". It is used only to build that list, and you can remove it any time in the browser's extension settings. |
| content script on the on369 website | Runs **only** on the on369 website (https://on369.top). It is how the page asks the extension to open a group, and how the extension hands a new group to the page. It listens only to messages from that page, and the extension opens tabs only when the message comes from that page. |

## Permissions: what each one is for in bundled mode
| Permission | Why |
|---|---|
| `activeTab` | The toolbar popup reads the title and address of the page you are on, only after you click the button. |
| `contextMenus` | The right-click entries "Add this page / link to on369". |
| `storage` | The small inbox between the popup/menu and on369. Your icons and settings are stored by on369 itself in the extension's own browser storage, which needs no permission. |
| optional `https://*/*`, `http://*/*` | **Not granted at install.** Requested only when you press a button, and revocable from the Link checker (or the browser's extension settings). Used for (1) Link checker: the sites your bookmarks point to can be anywhere, so reading their real status code needs access to all sites; only the status is read, and requests go straight to the bookmarked site. (2) Headlines: pressing "Allow direct access" in a headlines tile asks for **only that feed's site**. |

Deliberately **not** requested: `notifications`, `clipboardRead`, `tabs`, `<all_urls>` at install, `identity`, `downloads`.

## Known differences from the website
- **Data is separate.** The extension's storage is not the website's, so the two do not share icons. To move things:
  on the website open Backup -> Export everything (JSON), then in the extension open Backup -> Import. It works the same the other way.
  Encrypted backups work too. (A cloud/sync bridge is only a proposal, see below.)
- **Cloud backup sign-in is off.** It redirects the whole page to Google/Supabase, which cannot return to an extension page.
  The window shows "Cloud backup sign-in isn't available in the browser extension yet." Export/Import backup works.
- **Reminders and timers** use the browser Notification API, which on369 only fires while an on369 tab is open but not in view (same as the website). The extension does not add the `notifications` permission. In a test browser the permission state is "default"; the real browser prompt was not tested.
- **Clipboard auto-fill** when adding a bookmark depends on the browser allowing clipboard reading on the extension page. In the test browser it was denied, and on369 then falls back to its Paste button (and Ctrl+V), which is what it already does when permission is refused. Adding `clipboardRead` would make it automatic but adds a warning at install; left out on purpose.
- The Link checker's label changes to "Not reachable, or page not found" once site access is on, because 404/410 now count as not reachable. Any other answer (even 401/403/5xx) counts as "the site is there".
- A feed that redirects to another site needs access to that site too; if not allowed, Headlines quietly falls back to rss2json.com, as on the website.

## Proposed (not built): ways to share data between website and extension
Only for you to decide; nothing here is implemented.
1. **Cloud backup in the extension** with `identity.launchWebAuthFlow` (adds the `identity` permission and a Supabase redirect URL per browser). Then both use the same encrypted cloud copy, manually.
2. **One-click file bridge**: an "Open on369 backup" button that downloads/imports the JSON for you. Still manual, no new permissions.
3. **Website-as-new-tab**: make the new tab load the hosted site instead of bundled files. Gives one shared dataset, but needs the network, a `host_permissions` entry for the site, and loses the "works offline, nothing leaves the device" claim.

## Publish
Not done by this work; steps below are the usual ones and store rules change, so check each store's current guide.
- **Chrome Web Store**: Developer Dashboard (one-time registration fee) -> New item -> upload `on369-chrome.zip` (online mode). Fill in the listing, the Privacy practices tab (single purpose for online mode: "add the current page or link to your on369 home screen and open on369"; justify each of its two permissions from the table above; link a hosted privacy policy from `PRIVACY.md`), screenshots (1280x800 or 640x400) and a 128px icon (included). (Bundled mode overrides the new tab, which stores review closely; online mode doesn't.)
- **Edge Add-ons**: Partner Center -> Microsoft Edge program -> upload the same `on369-chrome.zip`; similar listing and privacy fields.
- **Firefox (AMO)**: addons.mozilla.org Developer Hub -> Submit a new add-on -> upload `on369-firefox.zip` (the id comes from the manifest). The code is not minified or bundled, so the store should not need a separate source upload; if a reviewer asks, give them this repository and the build command.
Store acceptance is not guaranteed and was not tested.

## Linking to the stores from the web app
Settings -> More on the website has a "Browser extension" row (`js/services/extension-promo.js`). It is **hidden until you
paste a real store address** into `EXTENSION_STORES` at the top of that file, one per store as each listing goes live:
```js
const EXTENSION_STORES = { chrome: "https://chromewebstore.google.com/detail/...", edge: "https://microsoftedge.microsoft.com/addons/detail/...", firefox: "https://addons.mozilla.org/firefox/addon/..." };
```
Only `https://` addresses are used, and only the stores that are filled in are listed. The visitor's own browser's store comes
first (Chrome store for Chrome, Brave, Opera, Vivaldi; Edge Add-ons for Edge; Firefox Add-ons for Firefox). Safari and phones are
not offered the row. It never shows inside the extension itself. These are plain links: nothing is fetched or tracked.
When you release the website with this change, bump the cache version in `sw.js` and the `?v=` numbers as you normally do.

## Safari (later, not built)
Safari uses the same web-extension code wrapped by Xcode (`xcrun safari-web-extension-converter extension/dist/chrome`). Nothing here blocks it: only standard `storage`, `tabs`, `contextMenus`, `activeTab` and `permissions` APIs are used through a `browser`/`chrome` shim, and nothing depends on the Chrome service worker beyond the menu. Things to recheck then: new-tab override behaviour, optional host permissions, and `navigator.locks` in the background.

## What is tested
**Online mode** (`tests/extension-online.spec.js`, run against this repo's own site instead of https://on369.top): the package has only its listed permissions, one content script limited to the site, and no new-tab override or bundled app; the content script marks on369's page and nothing else; clicking a tab group opens every site; other senders can't open groups; Save open tabs lists the web tabs and fills on369's window; the default site address; the Firefox manifest shape; the new tab stays the browser's own; the popup's Open on369 and its Add-off on non-web pages; Add this page opens the Add bookmark form filled in and Save puts it on the home screen; the right-click path opens the form for a link and refuses non-web addresses.

**Bundled mode** (`tests/extension.spec.js`; both specs run with `npm test` and build the extension themselves, then load it in Chromium with `--load-extension`):
new tab shows on369 with no JavaScript errors; manifest permissions and the absence of PWA files / inline scripts; popup adds a bookmark that shows on an open tab and survives a reload; the popup refuses non-web addresses; links added through the right-click menu's code path are all kept; cloud sign-in message; Export backup; add bookmark and command palette; Link checker with and without site access; Headlines direct fetch. The "site access granted" tests use a test-only build with the optional sites pre-granted (`ON369_EXT_TEST_GRANT_HOSTS=1`), because a test browser cannot click a permission prompt.

**Not tested:** loading in Firefox (only that the package builds and its manifest has the expected shape); Edge itself; the real native right-click menu click; the real permission prompts (granting/revoking); real clipboard and notification prompts; the toolbar popup as a real popup window (tested as a tab); real store review or submission.
